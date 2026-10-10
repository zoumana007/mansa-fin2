import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, TextInput } from "react-native";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  TontineButton,
  TontineFact,
  TontineHeader,
  TontineSection,
  tontineColors,
  tontineStyles as styles,
} from "../components/TontinePrimitives";
import { useTontineAction } from "../hooks/useTontineAction";
import { tontineDate, tontineLabel } from "../services/tontine-journey";
import {
  loadTontineSupport,
  submitTontineSupport,
  tontineDisputeTypes,
  validateTontineSupport,
  tontineExitAssessment,
  type TontineSupportContext,
  type TontineSupportInput,
} from "../services/tontine-support";
import { TontineEvidenceScreen } from "./TontineEvidenceScreen";
import { formatMinorAmount } from "../api/wallet";
import { TontineReplacementScreen } from "./TontineReplacementScreen";

export function TontineSupportScreen({
  session,
  connectionState,
  reference,
  ownHandle,
  onBack,
}: ClientRuntime & {
  session: ClientSession;
  reference: string;
  ownHandle: string | null;
  onBack: () => void;
}) {
  const online = connectionState === "online";
  const action = useTontineAction(`${session.accessToken}:${reference}:support`, online);
  const [context, setContext] = useState<TontineSupportContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [validation, setValidation] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [kind, setKind] = useState<"exit" | "dispute" | "incident" | null>(null);
  const [reason, setReason] = useState("");
  const [disputeType, setDisputeType] = useState<string>("CONTRIBUTION_CONTESTED");
  const [incidentType, setIncidentType] = useState<"DEATH" | "INCAPACITY">("DEATH");
  const [memberHandle, setMemberHandle] = useState("");
  const [subject, setSubject] = useState("");
  const [review, setReview] = useState<TontineSupportInput | null>(null);
  const [replacement, setReplacement] = useState(false);
  const [proof, setProof] = useState<{ kind: "dispute" | "incident"; reference: string } | null>(
    null,
  );
  const refresh = () => {
    setReview(null);
    setRevision((value) => value + 1);
  };
  useEffect(() => {
    let cancelled = false;
    if (!online) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    void loadTontineSupport(session, reference)
      .then((value) => {
        if (!cancelled) {
          setContext(value);
          setBlocked(false);
        }
      })
      .catch(() => {
        if (!cancelled) setError("Impossible de synchroniser les demandes. Actualisez.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, reference, online, revision]);
  const safe = online && !loading && !error && !blocked && !action.busy;
  const prepare = (input: TontineSupportInput) => {
    try {
      setReview(validateTontineSupport(input));
      setValidation("");
    } catch (cause) {
      setValidation(cause instanceof Error ? cause.message : "Vérifiez les champs.");
    }
  };
  const confirm = () => {
    if (!review || !safe) return;
    const input = review;
    setBlocked(true);
    void action.run(
      () => submitTontineSupport(session, reference, input),
      (value) => {
        setContext(value);
        setReview(null);
        setKind(null);
        setReason("");
        setBlocked(false);
      },
      "Demande enregistrée et confirmée par le serveur.",
    );
  };
  const inputStyle = {
    color: tontineColors.text,
    backgroundColor: tontineColors.surface,
    borderRadius: 14,
    padding: 14,
    minHeight: 48,
  };
  if (replacement)
    return (
      <TontineReplacementScreen
        session={session}
        connectionState={connectionState}
        reference={reference}
        ownHandle={ownHandle}
        onBack={() => {
          setReplacement(false);
          refresh();
        }}
      />
    );
  if (proof)
    return (
      <TontineEvidenceScreen
        session={session}
        connectionState={connectionState}
        reference={reference}
        recordReference={proof.reference}
        kind={proof.kind}
        onBack={() => {
          setProof(null);
          refresh();
        }}
      />
    );
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <TontineHeader
        title="Demandes et assistance"
        onBack={onBack}
        onRefresh={refresh}
        disabled={action.busy}
      />
      {!online ? <Text style={styles.notice}>Reconnectez-vous avant toute demande.</Text> : null}
      {loading ? <ActivityIndicator color={tontineColors.text} /> : null}
      {error || validation || action.error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error || validation || action.error}
        </Text>
      ) : null}
      {action.notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {action.notice}
        </Text>
      ) : null}
      {blocked && !action.busy ? (
        <Text style={styles.notice}>
          Actualisez avant de renouveler une action dont le résultat reste incertain.
        </Text>
      ) : null}
      {review ? (
        <TontineSection title="Vérifier la demande">
          <TontineFact
            label="Action"
            value={
              review.kind === "cancel"
                ? "Retirer ma demande de sortie"
                : review.kind === "exit"
                  ? "Demander ma sortie"
                  : review.kind === "incident"
                    ? "Signaler un incident"
                    : "Ouvrir un litige"
            }
          />
          {review.kind !== "cancel" ? <Text style={styles.subtitle}>{review.reason}</Text> : null}
          {review.kind === "incident" ? (
            <TontineFact label="Membre concerné" value={`@${review.memberHandle}`} />
          ) : null}
          <Text style={styles.subtitle}>
            Cette demande ne déplace aucun fonds et ne supprime aucun engagement financier.
          </Text>
          <TontineButton disabled={!safe} onPress={confirm}>
            Confirmer la demande
          </TontineButton>
          <TontineButton
            secondary
            disabled={action.busy}
            onPress={() => {
              setReview(null);
            }}
          >
            Revenir
          </TontineButton>
        </TontineSection>
      ) : (
        <>
          <TontineSection title="Une demande à faire ?">
            <TontineButton
              secondary
              disabled={!safe}
              onPress={() => {
                setReplacement(true);
              }}
            >
              Gestion des remplacements
            </TontineButton>
            <TontineButton
              secondary
              disabled={!safe}
              onPress={() => {
                setKind("dispute");
              }}
            >
              Signaler un litige
            </TontineButton>
            <TontineButton
              secondary
              disabled={!safe}
              onPress={() => {
                setKind("incident");
              }}
            >
              Signaler un décès ou une incapacité
            </TontineButton>
            <TontineButton
              secondary
              disabled={!safe || !context || !["ACTIVE", "PAUSED"].includes(context.detail.status)}
              onPress={() => {
                setKind("exit");
              }}
            >
              Demander ma sortie
            </TontineButton>
          </TontineSection>
          {kind ? (
            <TontineSection
              title={
                kind === "exit"
                  ? "Ma sortie"
                  : kind === "incident"
                    ? "Incident d’un membre"
                    : "Mon litige"
              }
            >
              {kind === "dispute" ? (
                <>
                  {tontineDisputeTypes.map(([type, label]) => (
                    <TontineButton
                      key={type}
                      secondary={disputeType !== type}
                      disabled={!safe}
                      onPress={() => {
                        setDisputeType(type);
                      }}
                    >
                      {label}
                    </TontineButton>
                  ))}
                  <TextInput
                    accessibilityLabel="Référence concernée, facultative"
                    placeholder="Référence concernée (facultative)"
                    placeholderTextColor={tontineColors.muted}
                    value={subject}
                    onChangeText={setSubject}
                    maxLength={100}
                    editable={safe}
                    style={inputStyle}
                  />
                </>
              ) : null}
              {kind === "incident" ? (
                <>
                  <TontineButton
                    secondary={incidentType !== "DEATH"}
                    disabled={!safe}
                    onPress={() => {
                      setIncidentType("DEATH");
                    }}
                  >
                    Décès
                  </TontineButton>
                  <TontineButton
                    secondary={incidentType !== "INCAPACITY"}
                    disabled={!safe}
                    onPress={() => {
                      setIncidentType("INCAPACITY");
                    }}
                  >
                    Incapacité
                  </TontineButton>
                  {context?.detail.members
                    .filter(
                      (member) =>
                        member.status !== "REMOVED" && member.user.profile?.mansaIdentifier,
                    )
                    .map((member) => {
                      const handle = member.user.profile?.mansaIdentifier ?? "";
                      return (
                        <TontineButton
                          key={handle}
                          secondary={memberHandle !== handle}
                          disabled={!safe}
                          onPress={() => {
                            setMemberHandle(handle);
                          }}
                        >{`@${handle}`}</TontineButton>
                      );
                    })}
                  <Text style={styles.subtitle}>
                    Le signalement sera examiné. Il ne vaut pas validation du décès ni autorisation
                    de verser à un proche.
                  </Text>
                </>
              ) : null}
              <TextInput
                accessibilityLabel="Motif de la demande"
                placeholder="Expliquez votre demande"
                placeholderTextColor={tontineColors.muted}
                value={reason}
                onChangeText={setReason}
                maxLength={500}
                multiline
                editable={safe}
                style={inputStyle}
              />
              <TontineButton
                disabled={!safe}
                onPress={() => {
                  prepare(
                    kind === "exit"
                      ? { kind, reason }
                      : kind === "dispute"
                        ? { kind, reason, type: disputeType, subjectReference: subject }
                        : { kind, reason, type: incidentType, memberHandle },
                  );
                }}
              >
                Vérifier la demande
              </TontineButton>
              <TontineButton
                secondary
                disabled={action.busy}
                onPress={() => {
                  setKind(null);
                }}
              >
                Fermer le formulaire
              </TontineButton>
            </TontineSection>
          ) : null}
          <TontineSection title="Demandes de sortie">
            {context?.exits.length === 0 ? (
              <Text style={styles.subtitle}>Aucune demande de sortie.</Text>
            ) : null}
            {context?.exits.map((exit) => (
              <TontineSection key={exit.publicReference} title={exit.publicReference}>
                <TontineFact label="État" value={tontineLabel(exit.status)} />
                <TontineFact label="Demandée le" value={tontineDate(exit.requestedAt)} />
                <Text style={styles.subtitle}>{exit.reason}</Text>
                {(() => {
                  const assessment = tontineExitAssessment(exit.assessmentSnapshot);
                  return assessment ? (
                    <>
                      <TontineFact
                        label="Situation au dépôt"
                        value={
                          assessment.classification === "AFTER_RECEIVED_TURN"
                            ? "Tour déjà reçu"
                            : "Avant le premier bénéfice"
                        }
                      />
                      <TontineFact
                        label="Cotisations confirmées"
                        value={String(assessment.confirmedContributionCount)}
                      />
                      <TontineFact
                        label="Obligations non réglées"
                        value={formatMinorAmount(
                          assessment.unsettledContributionAmount,
                          context.detail.currencyCode,
                        )}
                      />
                      <TontineFact
                        label="Échéances futures"
                        value={String(assessment.futureContributionCount)}
                      />
                      <Text style={styles.subtitle}>
                        Évaluation à la date de la demande, non un solde actuel. Les engagements
                        restent en vigueur jusqu’au traitement de la sortie.
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.subtitle}>
                      Évaluation des obligations indisponible. Aucun montant n’est estimé.
                    </Text>
                  );
                })()}
                {exit.status === "PENDING" &&
                ownHandle !== null &&
                exit.member.user.profile?.mansaIdentifier === ownHandle ? (
                  <TontineButton
                    secondary
                    disabled={!safe}
                    onPress={() => {
                      prepare({ kind: "cancel", requestReference: exit.publicReference });
                    }}
                  >
                    Retirer ma demande
                  </TontineButton>
                ) : null}
              </TontineSection>
            ))}
          </TontineSection>
          <TontineSection title="Litiges accessibles">
            {context?.disputes.length === 0 ? (
              <Text style={styles.subtitle}>Aucun litige.</Text>
            ) : null}
            {context?.disputes.map((dispute) => (
              <TontineSection
                key={dispute.publicReference}
                title={tontineDisputeTypes.find(([type]) => type === dispute.type)?.[1] ?? "Litige"}
              >
                <TontineFact label="Référence" value={dispute.publicReference} />
                <TontineFact label="État" value={tontineLabel(dispute.status)} />
                <TontineFact label="Ouvert le" value={tontineDate(dispute.openedAt)} />
                <Text style={styles.subtitle}>{dispute.reason}</Text>
                {ownHandle !== null && dispute.openedBy.profile?.mansaIdentifier === ownHandle ? (
                  <TontineButton
                    secondary
                    disabled={!safe}
                    onPress={() => {
                      setProof({ kind: "dispute", reference: dispute.publicReference });
                    }}
                  >
                    Voir les justificatifs
                  </TontineButton>
                ) : null}
              </TontineSection>
            ))}
          </TontineSection>
          <TontineSection title="Incidents signalés">
            {context?.incidents.length === 0 ? (
              <Text style={styles.subtitle}>Aucun incident accessible.</Text>
            ) : null}
            {context?.incidents.map((incident) => (
              <TontineSection
                key={incident.publicReference}
                title={incident.type === "DEATH" ? "Décès signalé" : "Incapacité signalée"}
              >
                <TontineFact label="Référence" value={incident.publicReference} />
                <TontineFact
                  label="Membre concerné"
                  value={
                    incident.member.user.profile?.mansaIdentifier
                      ? `@${incident.member.user.profile.mansaIdentifier}`
                      : "Profil indisponible"
                  }
                />
                <TontineFact label="État" value={tontineLabel(incident.status)} />
                <TontineFact label="Signalé le" value={tontineDate(incident.reportedAt)} />
                <Text style={styles.subtitle}>{incident.reason}</Text>
                <TontineButton
                  secondary
                  disabled={!safe}
                  onPress={() => {
                    setProof({ kind: "incident", reference: incident.publicReference });
                  }}
                >
                  Voir les justificatifs
                </TontineButton>
              </TontineSection>
            ))}
          </TontineSection>
        </>
      )}
    </ScrollView>
  );
}
