import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, TextInput } from "react-native";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  getClientTontineReplacementReadiness,
  type ClientTontineReplacementReadiness,
} from "../api/tontines";
import { formatMinorAmount } from "../api/wallet";
import { DateField } from "../components/DateField";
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
import { tontineVoteProgress } from "../services/tontine-rotation";
import {
  loadTontineReplacement,
  prepareReplacement,
  replacementCanVote,
  replacementCreator,
  replacementExecutable,
  replacementPayload,
  submitReplacementExecution,
  submitReplacementProposal,
  submitReplacementVote,
  type TontineReplacementContext,
  type TontineReplacementProposal,
} from "../services/tontine-replacement";

type Review =
  | { kind: "proposal"; proposal: TontineReplacementProposal }
  | { kind: "vote"; decisionReference: string; choice: "APPROVE" | "REJECT" | "ABSTAIN" }
  | { kind: "execute"; decisionReference: string; readiness: ClientTontineReplacementReadiness };
const choices = [
  { value: "APPROVE", label: "Approuver" },
  { value: "REJECT", label: "Refuser" },
  { value: "ABSTAIN", label: "M’abstenir" },
] as const;
const requirements = [
  ["collectiveApprovalRecorded", "Accord collectif enregistré"],
  ["collectiveApprovalCurrent", "Accord collectif toujours valide"],
  ["exitRequestPending", "Sortie encore en attente"],
  ["participationUnchanged", "Parts et répartitions inchangées"],
  ["candidateTermsAccepted", "Conditions acceptées par le candidat"],
  ["candidateKycEligible", "Identité du candidat vérifiée et éligible"],
  ["transferPolicyApproved", "Politique de transfert approuvée"],
  ["positionEvidenceComplete", "Preuves de position complètes"],
  ["financialSettlementConfirmed", "Situation financière compatible avec le transfert"],
] as const;
const reasons: Record<string, string> = {
  BENEFIT_ALREADY_RECEIVED: "Le membre a déjà reçu son tour.",
  CREATOR_SUCCESSION_REQUIRES_REVIEW: "La succession du créateur exige une revue.",
  CONFIRMED_CONTRIBUTION_LEDGER_INVALID: "Les écritures de cotisation doivent être vérifiées.",
  REFUND_OR_FINANCIAL_REVIEW_REQUIRED: "Un remboursement ou une revue financière reste à traiter.",
  PAST_OR_OPEN_OBLIGATION_UNSETTLED: "Une échéance passée ou ouverte reste impayée.",
  FUTURE_OBLIGATION_ALREADY_STARTED: "Une obligation future est déjà engagée.",
  BENEFICIARY_TURN_ALREADY_STARTED: "Un tour bénéficiaire est déjà engagé.",
  BENEFICIARY_ALLOCATION_INVALID: "La répartition bénéficiaire doit être vérifiée.",
  NO_UNTOUCHED_FUTURE_POSITION: "Aucune position future intacte ne peut être transférée.",
};
export function TontineReplacementScreen({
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
  const action = useTontineAction(`${session.accessToken}:${reference}:replacement`, online);
  const [context, setContext] = useState<TontineReplacementContext | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [validation, setValidation] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [exitReference, setExitReference] = useState("");
  const [candidateHandle, setCandidateHandle] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [control, setControl] = useState<{
    reference: string;
    readiness: ClientTontineReplacementReadiness;
  } | null>(null);
  const [outcome, setOutcome] = useState("");
  const refresh = () => {
    setReview(null);
    setControl(null);
    setValidation("");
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
    void loadTontineReplacement(session, reference)
      .then((value) => {
        if (!cancelled) {
          setContext(value);
          setBlocked(false);
        }
      })
      .catch(() => {
        if (!cancelled) setError("Impossible de synchroniser les remplacements. Actualisez.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, reference, online, revision]);
  const safe = online && !loading && !error && !blocked && !action.busy;
  const creator = context !== null && replacementCreator(context, ownHandle);
  const prepare = () => {
    if (!context || !safe) return;
    try {
      setReview({
        kind: "proposal",
        proposal: prepareReplacement(context, ownHandle, {
          exitReference,
          candidateHandle,
          expiresAt,
        }),
      });
      setValidation("");
    } catch (cause) {
      setValidation(cause instanceof Error ? cause.message : "Vérifiez votre proposition.");
    }
  };
  const confirm = () => {
    if (!review || !safe) return;
    const input = review;
    setBlocked(true);
    setOutcome("");
    void action.run(
      async () => {
        if (input.kind === "proposal")
          return {
            context: await submitReplacementProposal(session, reference, ownHandle, input.proposal),
            outcome: "Proposition enregistrée. Le vote des membres est requis.",
          };
        if (input.kind === "vote")
          return {
            context: await submitReplacementVote(
              session,
              reference,
              ownHandle,
              input.decisionReference,
              input.choice,
            ),
            outcome: "Votre vote est enregistré. L’approbation seule ne transfère aucune position.",
          };
        const value = await submitReplacementExecution(
          session,
          reference,
          ownHandle,
          input.decisionReference,
          input.readiness,
        );
        return {
          context: value.context,
          outcome:
            value.result.status === "EXECUTED"
              ? "Remplacement exécuté et confirmé. Les écritures passées restent inchangées."
              : `Revue requise : ${value.result.reviewReference}. Aucun transfert n’est confirmé.`,
        };
      },
      (value) => {
        setContext(value.context);
        setOutcome(value.outcome);
        setReview(null);
        setControl(null);
        setBlocked(false);
      },
      "Action confirmée par le serveur.",
    );
  };
  const controls = (decisionReference: string) => {
    if (!safe) return;
    setControl(null);
    void action.run(
      () => getClientTontineReplacementReadiness(session, reference, decisionReference),
      (readiness) => {
        setControl({ reference: decisionReference, readiness });
      },
      "Contrôles synchronisés.",
    );
  };
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <TontineHeader
        title="Remplacements"
        onBack={onBack}
        onRefresh={refresh}
        disabled={action.busy}
      />
      {!online ? <Text style={styles.notice}>Reconnectez-vous avant toute action.</Text> : null}
      {loading ? <ActivityIndicator color={tontineColors.text} /> : null}
      {error || validation || action.error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error || validation || action.error}
        </Text>
      ) : null}
      {outcome ? (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {outcome}
        </Text>
      ) : null}
      {blocked && !action.busy ? (
        <Text style={styles.notice}>
          Résultat incertain : actualisez avant de renouveler l’action.
        </Text>
      ) : null}
      {review ? (
        <TontineSection title="Vérifier avant confirmation">
          <TontineFact
            label="Action"
            value={
              review.kind === "proposal"
                ? "Proposer un candidat"
                : review.kind === "vote"
                  ? (choices.find((choice) => choice.value === review.choice)?.label ?? "Vote")
                  : "Exécuter le remplacement"
            }
          />
          {review.kind === "proposal" ? (
            <>
              <TontineFact label="Candidat" value={`@${review.proposal.candidateHandle}`} />
              <TontineFact label="Demande de sortie" value={review.proposal.exitReference} />
              <TontineFact label="Fin du vote" value={tontineDate(review.proposal.expiresAt)} />
            </>
          ) : (
            <TontineFact label="Décision" value={review.decisionReference} />
          )}
          <Text style={styles.subtitle}>
            {review.kind === "execute"
              ? "Les positions futures intactes seront transférées selon les contrôles du serveur. Une session avec authentification renforcée est requise. Aucun historique financier passé n’est réattribué."
              : "Cette action ne transfère aucun montant et ne vaut pas exécution du remplacement."}
          </Text>
          <TontineButton disabled={!safe} onPress={confirm}>
            Confirmer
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
          {context && creator && ["ACTIVE", "PAUSED"].includes(context.detail.status) ? (
            <TontineSection title="Proposer un remplaçant">
              {context.exits
                .filter((exit) => exit.status === "PENDING")
                .map((exit) => (
                  <TontineButton
                    key={exit.publicReference}
                    secondary={exitReference !== exit.publicReference}
                    disabled={!safe}
                    onPress={() => {
                      setExitReference(exit.publicReference);
                    }}
                  >{`${exit.member.user.profile?.firstName ?? "Membre"} · ${exit.publicReference}`}</TontineButton>
                ))}
              {!context.exits.some((exit) => exit.status === "PENDING") ? (
                <Text style={styles.subtitle}>
                  Une demande de sortie en attente est nécessaire.
                </Text>
              ) : null}
              <TextInput
                accessibilityLabel="Identifiant Mansa du candidat"
                placeholder="@identifiant"
                placeholderTextColor={tontineColors.muted}
                value={candidateHandle}
                onChangeText={setCandidateHandle}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={31}
                editable={safe}
                style={{
                  color: tontineColors.text,
                  backgroundColor: tontineColors.surface,
                  padding: 14,
                  borderRadius: 14,
                  minHeight: 48,
                }}
              />
              <DateField
                accessibilityLabel="Fin du vote"
                value={expiresAt}
                minimumDate={new Date()}
                onChange={setExpiresAt}
              />
              <Text style={styles.subtitle}>
                Le candidat doit disposer d’une identité vérifiée. Tous les membres actifs doivent
                approuver. Il acceptera ensuite les règles depuis ses invitations Tontine.
              </Text>
              <TontineButton disabled={!safe || !exitReference} onPress={prepare}>
                Vérifier la proposition
              </TontineButton>
            </TontineSection>
          ) : null}
          <TontineSection title="Décisions du groupe">
            {context?.decisions.length === 0 ? (
              <Text style={styles.subtitle}>Aucun remplacement proposé.</Text>
            ) : null}
            {context?.decisions.map((decision) => {
              const payload = replacementPayload(decision);
              const progress = tontineVoteProgress(decision);
              const exiting = context.exits.find(
                (exit) => exit.publicReference === payload?.exitReference,
              );
              const handle = exiting?.member.user.profile?.mansaIdentifier;
              const shares = handle
                ? context.shares.filter(
                    (share) =>
                      share.status === "ACTIVE" &&
                      share.holders.some(
                        (holder) => holder.member.user.profile?.mansaIdentifier === handle,
                      ),
                  )
                : [];
              return (
                <TontineSection
                  key={decision.publicReference}
                  title={
                    payload ? `Candidat @${payload.candidateHandle}` : "Proposition à vérifier"
                  }
                >
                  <TontineFact label="Référence" value={decision.publicReference} />
                  <TontineFact label="État" value={tontineLabel(decision.status)} />
                  <TontineFact label="Fin du vote" value={tontineDate(decision.expiresAt)} />
                  {progress ? (
                    <TontineFact
                      label="Accords requis"
                      value={`${String(progress.approvals)} / ${String(progress.required)}`}
                    />
                  ) : null}
                  {decision.myVote ? (
                    <TontineFact
                      label="Mon vote"
                      value={
                        choices.find((choice) => choice.value === decision.myVote)?.label ??
                        "Enregistré"
                      }
                    />
                  ) : null}
                  {exiting ? (
                    <TontineFact
                      label="Membre sortant"
                      value={exiting.member.user.profile?.firstName ?? "Membre"}
                    />
                  ) : null}
                  {shares.map((share) => (
                    <TontineFact
                      key={share.publicReference}
                      label={`Part ${String(share.shareNumber)} · ${share.payoutMode === "SHARED" ? "partagée" : "individuelle"}`}
                      value={share.holders
                        .map(
                          (holder) =>
                            `@${holder.member.user.profile?.mansaIdentifier ?? "membre"} ${String(holder.allocationBps / 100)} %`,
                        )
                        .join(" · ")}
                    />
                  ))}
                  {replacementCanVote(context, ownHandle, decision)
                    ? choices.map((choice) => (
                        <TontineButton
                          key={choice.value}
                          secondary
                          disabled={!safe}
                          onPress={() => {
                            setReview({
                              kind: "vote",
                              decisionReference: decision.publicReference,
                              choice: choice.value,
                            });
                          }}
                        >
                          {choice.label}
                        </TontineButton>
                      ))
                    : null}
                  {decision.status === "APPROVED" ? (
                    <TontineButton
                      secondary
                      disabled={!safe}
                      onPress={() => {
                        controls(decision.publicReference);
                      }}
                    >
                      Vérifier les contrôles et engagements
                    </TontineButton>
                  ) : null}
                  {control?.reference === decision.publicReference ? (
                    <TontineSection title="Contrôles avant remplacement">
                      {requirements.map(([key, label]) => (
                        <TontineFact
                          key={key}
                          label={label}
                          value={control.readiness.requirements[key] ? "Validé" : "À vérifier"}
                        />
                      ))}
                      <TontineFact
                        label="Cotisations réglées"
                        value={formatMinorAmount(
                          control.readiness.financialAssessment.confirmedContributionAmount,
                          context.detail.currencyCode,
                        )}
                      />
                      <TontineFact
                        label="Obligations non réglées"
                        value={formatMinorAmount(
                          control.readiness.financialAssessment.unresolvedContributionAmount,
                          context.detail.currencyCode,
                        )}
                      />
                      <TontineFact
                        label="Montant en retard"
                        value={formatMinorAmount(
                          control.readiness.financialAssessment.overdueContributionAmount,
                          context.detail.currencyCode,
                        )}
                      />
                      <TontineFact
                        label="Montant des échéances futures"
                        value={formatMinorAmount(
                          control.readiness.financialAssessment.futureContributionAmount,
                          context.detail.currencyCode,
                        )}
                      />
                      <TontineFact
                        label="Cotisations futures transférables"
                        value={
                          control.readiness.transferAssessment
                            ? String(control.readiness.transferAssessment.contributionIds.length)
                            : "Non déterminé"
                        }
                      />
                      <TontineFact
                        label="Tours transférables"
                        value={
                          control.readiness.transferAssessment
                            ? String(control.readiness.transferAssessment.rounds.length)
                            : "Non déterminé"
                        }
                      />
                      {control.readiness.transferAssessment?.reasons.map((reason) => (
                        <Text key={reason} style={styles.subtitle}>
                          {reasons[reason] ?? "Un contrôle supplémentaire est requis."}
                        </Text>
                      ))}
                      {control.readiness.requirements.manualReviewRequired ? (
                        <Text style={styles.notice}>
                          Une revue manuelle est requise. Le remplacement ne sera pas exécuté depuis
                          ce récapitulatif. Vous pouvez ouvrir un litige depuis Demandes et
                          assistance en indiquant la référence de cette décision.
                        </Text>
                      ) : null}
                      {creator && replacementExecutable(control.readiness) ? (
                        <TontineButton
                          disabled={!safe}
                          onPress={() => {
                            setReview({
                              kind: "execute",
                              decisionReference: decision.publicReference,
                              readiness: control.readiness,
                            });
                          }}
                        >
                          Vérifier l’exécution du remplacement
                        </TontineButton>
                      ) : null}
                      <Text style={styles.subtitle}>
                        Ces contrôles sont une photographie à l’instant de consultation. Le serveur
                        les revérifie avant tout transfert.
                      </Text>
                    </TontineSection>
                  ) : null}
                </TontineSection>
              );
            })}
          </TontineSection>
        </>
      )}
    </ScrollView>
  );
}
