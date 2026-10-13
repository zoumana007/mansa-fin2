import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Platform, ScrollView, Text, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import { formatMinorAmount } from "../api/wallet";
import { TontineRefundConsentProposal } from "../components/TontineRefundConsentProposal";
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
import { tontineRoundReplanPayload } from "../services/tontine-round-replan";
import {
  loadTontineGovernance,
  prepareTontineGovernance,
  submitTontineGovernance,
  submitTontineGovernanceVote,
  tontineDueDateCandidates,
  tontineGovernanceCanVote,
  tontineGovernanceMembership,
  tontineGovernanceOpen,
  tontineLifecycleActions,
  tontineRefundConsentPayload,
  type TontineGovernanceContext,
  type TontineGovernanceProposal,
  type TontineLifecycleAction,
} from "../services/tontine-governance";

const names: Record<TontineLifecycleAction, string> = {
  PAUSE: "Mettre en pause",
  RESUME: "Reprendre la tontine",
  CANCEL: "Demander l’annulation",
};
const titles: Record<string, string> = {
  LIFECYCLE_PAUSE: "Pause collective",
  LIFECYCLE_RESUME: "Reprise collective",
  LIFECYCLE_CANCEL: "Demande d’annulation",
  ROUND_DUE_DATE_CHANGE: "Changement d’échéance",
  REFUND_FUND_RELEASE: "Consentement au remboursement",
  REFUND_ROUND_REPLAN: "Plan du tour après remboursement",
};
const choices = [
  { value: "APPROVE", label: "Approuver" },
  { value: "REJECT", label: "Refuser" },
  { value: "ABSTAIN", label: "M’abstenir" },
] as const;

export function TontineGovernanceScreen({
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
  const action = useTontineAction(`${session.accessToken}:${reference}:governance`, online);
  const [context, setContext] = useState<TontineGovernanceContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [validation, setValidation] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [selected, setSelected] = useState<TontineLifecycleAction | "DUE_DATE" | null>(null);
  const [roundNumber, setRoundNumber] = useState<number | null>(null);
  const [newDueAt, setNewDueAt] = useState<Date | null>(null);
  const [expiresAt, setExpiresAt] = useState<Date | null>(null);
  const [picker, setPicker] = useState<"expiry" | "due" | null>(null);
  const [review, setReview] = useState<TontineGovernanceProposal | null>(null);
  const [vote, setVote] = useState<{
    reference: string;
    choice: "APPROVE" | "REJECT" | "ABSTAIN";
    refundSnapshotHash?: string;
  } | null>(null);
  const refresh = () => {
    setReview(null);
    setVote(null);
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
    void loadTontineGovernance(session, reference)
      .then((value) => {
        if (!cancelled) {
          setContext(value);
          setBlocked(false);
        }
      })
      .catch(() => {
        if (!cancelled)
          setError("Les décisions n’ont pas pu être synchronisées. Actualisez avant toute action.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, reference, online, revision]);
  const safe = online && !loading && !blocked && error === "" && !action.busy;
  const creator =
    context !== null &&
    tontineGovernanceMembership(context, ownHandle)?.role === "CREATOR" &&
    tontineGovernanceMembership(context, ownHandle)?.status === "ACTIVE";
  const candidates = context === null ? [] : tontineDueDateCandidates(context);
  const success = (updated: TontineGovernanceContext) => {
    setContext(updated);
    setBlocked(false);
    setReview(null);
    setVote(null);
    setSelected(null);
  };
  const datePicker =
    picker === null ? null : (
      <DateTimePicker
        value={(picker === "expiry" ? expiresAt : newDueAt) ?? new Date(Date.now() + 86400000)}
        mode={Platform.OS === "ios" ? "datetime" : "date"}
        minimumDate={new Date()}
        display={Platform.OS === "ios" ? "spinner" : "default"}
        themeVariant="dark"
        onValueChange={(_event, date) => {
          if (Platform.OS !== "ios") setPicker(null);
          if (picker === "expiry") setExpiresAt(date);
          else setNewDueAt(date);
        }}
        onDismiss={() => {
          setPicker(null);
        }}
      />
    );
  return (
    <View style={styles.screen}>
      <TontineHeader
        title="Décisions du groupe"
        onBack={onBack}
        onRefresh={refresh}
        disabled={!online || loading || action.busy}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>
          Le créateur propose ; les membres actifs décident. Un refus ou une abstention empêche
          l’accord unanime. Aucun solde ni historique n’est effacé.
        </Text>
        {!online ? (
          <Text style={styles.error}>Hors connexion : les actions sont désactivées.</Text>
        ) : null}
        {loading ? (
          <ActivityIndicator
            accessibilityLabel="Synchronisation des décisions"
            color={tontineColors.accent}
          />
        ) : null}
        {error || action.error || validation ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error || action.error || validation}
          </Text>
        ) : null}
        {action.notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {action.notice}
          </Text>
        ) : null}
        {blocked ? (
          <Text style={styles.subtitle}>
            Actualisez pour vérifier le résultat avant toute nouvelle tentative.
          </Text>
        ) : null}
        {context === null ? null : (
          <>
            <TontineFact label="État du groupe" value={tontineLabel(context.detail.status)} />
            {creator ? (
              <TontineRefundConsentProposal
                key={`${session.apiBaseUrl}:${session.accessToken}:${reference}:${String(revision)}`}
                session={session}
                reference={reference}
                enabled={safe}
                onSubmitted={success}
              />
            ) : null}
            {creator ? (
              <TontineSection title="Proposer au groupe">
                <View style={styles.actions}>
                  {tontineLifecycleActions(context.detail.status).map((item) => (
                    <TontineButton
                      key={item}
                      secondary
                      disabled={!safe}
                      onPress={() => {
                        setSelected(item);
                        setReview(null);
                        setValidation("");
                      }}
                    >
                      {names[item]}
                    </TontineButton>
                  ))}
                  {candidates.length > 0 ? (
                    <TontineButton
                      secondary
                      disabled={!safe}
                      onPress={() => {
                        setSelected("DUE_DATE");
                        setReview(null);
                        setValidation("");
                      }}
                    >
                      Modifier une échéance
                    </TontineButton>
                  ) : null}
                </View>
                {selected === null ? null : (
                  <>
                    <Text style={styles.heading}>
                      {selected === "DUE_DATE" ? "Nouvelle échéance" : names[selected]}
                    </Text>
                    {selected === "CANCEL" ? (
                      <Text style={styles.subtitle}>
                        Après accord unanime, le groupe passe en demande d’annulation. Les
                        obligations, fonds et preuves restent à traiter selon les règles ; aucun
                        remboursement automatique n’est lancé.
                      </Text>
                    ) : null}
                    {selected === "PAUSE" ? (
                      <Text style={styles.subtitle}>
                        La pause exige les votes du groupe. Elle ne supprime aucune cotisation ni
                        obligation.
                      </Text>
                    ) : null}
                    {selected === "DUE_DATE" && review === null ? (
                      <>
                        <Text style={styles.subtitle}>
                          Seuls les tours futurs sans cotisation engagée sont proposés. Les dates
                          doivent conserver l’ordre du calendrier.
                        </Text>
                        <Text style={styles.subtitle}>
                          Dates du récapitulatif affichées en UTC.
                        </Text>
                        {candidates.map((round) => (
                          <TontineButton
                            key={round.roundNumber}
                            secondary={roundNumber !== round.roundNumber}
                            disabled={!safe}
                            onPress={() => {
                              setRoundNumber(round.roundNumber);
                              setNewDueAt(new Date(round.dueAt));
                            }}
                          >
                            {`Tour ${String(round.roundNumber)} · ${tontineDate(round.dueAt)}`}
                          </TontineButton>
                        ))}
                        <TontineButton
                          secondary
                          disabled={!safe || roundNumber === null}
                          onPress={() => {
                            setPicker("due");
                          }}
                        >
                          {newDueAt === null
                            ? "Choisir la nouvelle date"
                            : `Nouvelle date : ${tontineDate(newDueAt.toISOString())}`}
                        </TontineButton>
                      </>
                    ) : null}
                    {review === null ? (
                      <>
                        <TontineButton
                          secondary
                          disabled={!safe}
                          onPress={() => {
                            setPicker("expiry");
                          }}
                        >
                          {expiresAt === null
                            ? "Choisir la fin du vote"
                            : `Fin du vote : ${tontineDate(expiresAt.toISOString())}`}
                        </TontineButton>
                        <TontineButton
                          disabled={!safe}
                          onPress={() => {
                            try {
                              if (expiresAt === null) throw new Error("Choisissez la fin du vote.");
                              if (
                                selected === "DUE_DATE" &&
                                (roundNumber === null || newDueAt === null)
                              )
                                throw new Error("Choisissez le tour et sa nouvelle échéance.");
                              const proposal: TontineGovernanceProposal =
                                selected === "DUE_DATE"
                                  ? {
                                      kind: "DUE_DATE",
                                      input: {
                                        roundNumber: roundNumber ?? 0,
                                        newDueAt: newDueAt?.toISOString() ?? "",
                                        expiresAt: expiresAt.toISOString(),
                                      },
                                    }
                                  : {
                                      kind: "LIFECYCLE",
                                      input: {
                                        action: selected,
                                        expiresAt: expiresAt.toISOString(),
                                      },
                                    };
                              setReview(prepareTontineGovernance(context, ownHandle, proposal));
                              setValidation("");
                            } catch (cause) {
                              setValidation(
                                cause instanceof Error ? cause.message : "Vérifiez la proposition.",
                              );
                            }
                          }}
                        >
                          Vérifier la proposition
                        </TontineButton>
                      </>
                    ) : (
                      <TontineSection title="Avant de soumettre">
                        {review.kind === "DUE_DATE" ? (
                          <>
                            <TontineFact
                              label={`Tour ${String(review.input.roundNumber)} : échéance actuelle`}
                              value={tontineDate(
                                context.rounds.find(
                                  (round) => round.roundNumber === review.input.roundNumber,
                                )?.dueAt ?? "",
                              )}
                            />
                            <TontineFact
                              label="Échéance proposée"
                              value={tontineDate(review.input.newDueAt)}
                            />
                            <Text style={styles.subtitle}>
                              Le délai de grâce est conservé. Les montants et les bénéficiaires ne
                              changent pas.
                            </Text>
                          </>
                        ) : (
                          <Text style={styles.subtitle}>{names[review.input.action]}</Text>
                        )}
                        <TontineFact
                          label="Fin du vote"
                          value={tontineDate(review.input.expiresAt)}
                        />
                        <Text style={styles.subtitle}>
                          L’accord de tous les membres actifs est requis. Soumettre ne rend pas la
                          décision effective.
                        </Text>
                        <TontineButton
                          disabled={!safe}
                          onPress={() => {
                            setBlocked(true);
                            void action.run(
                              () => submitTontineGovernance(session, reference, ownHandle, review),
                              success,
                              "Proposition enregistrée. Le groupe peut voter.",
                            );
                          }}
                        >
                          Soumettre au vote
                        </TontineButton>
                        <TontineButton
                          secondary
                          disabled={!safe}
                          onPress={() => {
                            setReview(null);
                          }}
                        >
                          Modifier
                        </TontineButton>
                      </TontineSection>
                    )}
                  </>
                )}
              </TontineSection>
            ) : null}
            <TontineSection title="Votes et historique">
              {context.decisions.length === 0 ? (
                <Text style={styles.subtitle}>Aucune proposition de gouvernance.</Text>
              ) : null}
              {context.decisions.map((decision) => {
                const refund = tontineRefundConsentPayload(decision);
                const replan = tontineRoundReplanPayload(decision);
                const progress = tontineVoteProgress(decision);
                const payload = decision.payload;
                const duePayload =
                  typeof payload === "object" &&
                  payload !== null &&
                  "newDueAt" in payload &&
                  typeof payload.newDueAt === "string"
                    ? payload.newDueAt
                    : null;
                const previous =
                  typeof payload === "object" &&
                  payload !== null &&
                  "previousDueAt" in payload &&
                  typeof payload.previousDueAt === "string"
                    ? payload.previousDueAt
                    : null;
                const number =
                  typeof payload === "object" &&
                  payload !== null &&
                  "roundNumber" in payload &&
                  typeof payload.roundNumber === "number"
                    ? payload.roundNumber
                    : null;
                return (
                  <View key={decision.publicReference} style={styles.row}>
                    <Text style={styles.heading}>{titles[decision.type]}</Text>
                    {decision.type === "REFUND_ROUND_REPLAN" ? (
                      replan === null ? (
                        <Text accessibilityRole="alert" style={styles.error}>
                          Preuves du plan invalides : vote désactivé.
                        </Text>
                      ) : (
                        <>
                          <TontineFact label="Tour" value={String(replan.roundNumber)} />
                          <TontineFact
                            label="Choix proposé"
                            value={replan.mode === "DEFER" ? "Reporter le tour" : "Montant réduit"}
                          />
                          <TontineFact
                            label="Brut initial"
                            value={formatMinorAmount(replan.originalGross, replan.currencyCode)}
                          />
                          <TontineFact
                            label="Principal remboursé"
                            value={formatMinorAmount(replan.refundedPrincipal, replan.currencyCode)}
                          />
                          <TontineFact
                            label="Brut restant, avant nouveaux frais"
                            value={formatMinorAmount(replan.remainingGross, replan.currencyCode)}
                          />
                          {replan.newDueAt === null ? null : (
                            <TontineFact
                              label="Nouvelle date proposée"
                              value={tontineDate(replan.newDueAt)}
                            />
                          )}
                          <TontineFact label="Motif" value={replan.reason} />
                          <Text style={styles.subtitle}>
                            L’accord est enregistré séparément. Aucun paiement ni changement de
                            calendrier n’est exécuté par ce vote ; de nouvelles validations
                            financières restent nécessaires.
                          </Text>
                        </>
                      )
                    ) : null}
                    {decision.type === "REFUND_FUND_RELEASE" ? (
                      refund === null ? (
                        <Text accessibilityRole="alert" style={styles.error}>
                          Preuves du remboursement invalides : le vote est désactivé.
                        </Text>
                      ) : (
                        <>
                          <TontineFact
                            label="Principal proposé"
                            value={formatMinorAmount(refund.amount, refund.currencyCode)}
                          />
                          <TontineFact
                            label="Tour d’origine"
                            value={String(refund.sourceRoundNumber)}
                          />
                          <TontineFact label="Motif" value={refund.reason} />
                          <TontineFact label="Cotisation" value={refund.contributionReference} />
                          <Text style={styles.subtitle}>
                            L’accord du groupe ne libère pas les fonds et ne déclenche aucun
                            paiement.
                          </Text>
                        </>
                      )
                    ) : null}
                    <TontineFact
                      label="Résultat"
                      value={
                        decision.status === "VOTING" && !tontineGovernanceOpen(decision)
                          ? "Vote expiré ou date invalide"
                          : decision.type === "REFUND_ROUND_REPLAN" &&
                              decision.status === "EXECUTED"
                            ? replan?.mode === "REDUCED_PAYOUT"
                              ? "Versement réduit effectué"
                              : replan?.mode === "DEFER"
                                ? "Report appliqué — aucun paiement"
                                : "Décision appliquée"
                            : decision.type === "REFUND_FUND_RELEASE" &&
                                decision.status === "APPROVED"
                              ? "Consentement enregistré — non payé"
                              : tontineLabel(decision.status)
                      }
                    />
                    {duePayload === null ? null : (
                      <>
                        <Text style={styles.subtitle}>Tour {String(number)}</Text>
                        <TontineFact label="Avant" value={tontineDate(previous ?? "")} />
                        <TontineFact label="Proposé" value={tontineDate(duePayload)} />
                      </>
                    )}
                    <TontineFact label="Fin du vote" value={tontineDate(decision.expiresAt)} />
                    {progress === null ? (
                      <Text style={styles.error}>Électorat non vérifiable.</Text>
                    ) : (
                      <TontineFact
                        label="Approbations / membres requis"
                        value={`${String(progress.approvals)} / ${String(progress.required)}`}
                      />
                    )}
                    <Text style={styles.subtitle}>
                      Votre vote :{" "}
                      {choices.find((item) => item.value === decision.myVote)?.label ??
                        "Non enregistré"}
                    </Text>
                    {tontineGovernanceCanVote(context, ownHandle, decision) ? (
                      <View style={styles.actions}>
                        {choices.map((item) => (
                          <TontineButton
                            key={item.value}
                            secondary
                            disabled={!safe || decision.myVote === item.value}
                            onPress={() => {
                              setVote({
                                reference: decision.publicReference,
                                choice: item.value,
                                ...(refund === null
                                  ? {}
                                  : { refundSnapshotHash: refund.snapshotHash }),
                                ...(replan === null
                                  ? {}
                                  : { refundSnapshotHash: replan.snapshotHash }),
                              });
                            }}
                          >
                            {item.label}
                          </TontineButton>
                        ))}
                      </View>
                    ) : null}
                    {decision.status === "EXECUTED" && decision.type !== "REFUND_FUND_RELEASE" ? (
                      <Text style={styles.notice}>
                        Décision appliquée par le serveur. L’état et le calendrier affichés sont
                        synchronisés.
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </TontineSection>
            {vote === null ? null : (
              <TontineSection title="Confirmer votre vote">
                <Text style={styles.subtitle}>
                  {titles[
                    context.decisions.find(
                      (decision) => decision.publicReference === vote.reference,
                    )?.type ?? ""
                  ] ?? "Décision"}{" "}
                  · {choices.find((item) => item.value === vote.choice)?.label}
                </Text>
                <Text style={styles.subtitle}>
                  {context.decisions.find((decision) => decision.publicReference === vote.reference)
                    ?.type === "REFUND_FUND_RELEASE"
                    ? "Vous consentez uniquement au remboursement décrit ci-dessus. L’unanimité ne libère aucun fonds et ne déclenche aucun paiement."
                    : context.decisions.find(
                          (decision) => decision.publicReference === vote.reference,
                        )?.type === "REFUND_ROUND_REPLAN"
                      ? "Vous approuvez le plan affiché, pas un paiement. Le calendrier et la distribution restent inchangés avant application contrôlée."
                      : "Un refus ou une abstention empêche l’accord unanime. Le dernier accord peut rendre la décision effective immédiatement."}
                </Text>
                <TontineButton
                  disabled={!safe}
                  onPress={() => {
                    setBlocked(true);
                    void action.run(
                      () =>
                        submitTontineGovernanceVote(
                          session,
                          reference,
                          ownHandle,
                          vote.reference,
                          vote.choice,
                          undefined,
                          vote.refundSnapshotHash,
                        ),
                      success,
                      "Votre vote est enregistré.",
                    );
                  }}
                >
                  Confirmer mon vote
                </TontineButton>
                <TontineButton
                  secondary
                  disabled={!safe}
                  onPress={() => {
                    setVote(null);
                  }}
                >
                  Annuler
                </TontineButton>
              </TontineSection>
            )}
          </>
        )}
      </ScrollView>
      {picker !== null && Platform.OS !== "ios" ? datePicker : null}
      <Modal
        visible={picker !== null && Platform.OS === "ios"}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPicker(null);
        }}
      >
        <View
          style={{ flex: 1, justifyContent: "center", padding: 24, backgroundColor: "#000000AA" }}
        >
          <View
            style={{
              backgroundColor: tontineColors.surface,
              padding: 20,
              borderRadius: 20,
              gap: 16,
            }}
          >
            <Text accessibilityRole="header" style={styles.heading}>
              {picker === "due" ? "Nouvelle échéance" : "Fin du vote"}
            </Text>
            {datePicker}
            <TontineButton
              onPress={() => {
                setPicker(null);
              }}
            >
              Terminer
            </TontineButton>
          </View>
        </View>
      </Modal>
    </View>
  );
}
