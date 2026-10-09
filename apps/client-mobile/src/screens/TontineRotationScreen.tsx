import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Platform, ScrollView, Text, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  proposeClientTontineInitialShareRotation,
  voteClientTontineDecision,
} from "../api/tontines";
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
  loadTontineRotation,
  moveTontineShare,
  prepareTontineRotation,
  tontineDecisionShareOrder,
  tontineRotationStageAllowsVote,
  tontineRotationVotingOpen,
  tontineVoteProgress,
  type TontineRotationContext,
} from "../services/tontine-rotation";

type VoteChoice = "APPROVE" | "REJECT" | "ABSTAIN";
const choices: { choice: VoteChoice; label: string }[] = [
  { choice: "APPROVE", label: "Approuver" },
  { choice: "REJECT", label: "Refuser" },
  { choice: "ABSTAIN", label: "M’abstenir" },
];

export function TontineRotationScreen({
  session,
  connectionState,
  reference,
  creator,
  activeMember,
  onBack,
}: ClientRuntime & {
  session: ClientSession;
  reference: string;
  creator: boolean;
  activeMember: boolean;
  onBack: () => void;
}) {
  const online = connectionState === "online";
  const action = useTontineAction(`${session.accessToken}:${reference}`, online);
  const [context, setContext] = useState<TontineRotationContext | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [expiration, setExpiration] = useState<Date | null>(null);
  const [picker, setPicker] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [validation, setValidation] = useState("");
  const [proposal, setProposal] = useState<ReturnType<typeof prepareTontineRotation> | null>(null);
  const [vote, setVote] = useState<{ reference: string; choice: VoteChoice } | null>(null);
  const [blocked, setBlocked] = useState(false);
  const refresh = () => {
    setProposal(null);
    setVote(null);
    setRevision((value) => value + 1);
  };
  useEffect(() => {
    let cancelled = false;
    setLoading(online);
    setContext(null);
    setError("");
    if (online)
      void loadTontineRotation(session, reference)
        .then((value) => {
          if (!cancelled) {
            setContext(value);
            setOrder(
              value.shares
                .filter((share) => share.status !== "CANCELLED")
                .sort((a, b) => a.shareNumber - b.shareNumber)
                .map((share) => share.publicReference),
            );
            setBlocked(false);
          }
        })
        .catch(() => {
          if (!cancelled) setError("Impossible de charger les parts et les votes.");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    return () => {
      cancelled = true;
    };
  }, [session, reference, online, revision]);
  const safe = online && !loading && error === "" && context !== null && !action.busy && !blocked;
  const label = (shareReference: string) => {
    const share = context?.shares.find((item) => item.publicReference === shareReference);
    return share === undefined
      ? "Part non disponible"
      : `Part ${String(share.shareNumber)} · ${share.holders.map((holder) => `@${holder.member.user.profile?.mansaIdentifier ?? "membre"} (${String(holder.allocationBps / 100)} %)`).join(" + ")}`;
  };
  const success = (value: TontineRotationContext) => {
    setContext(value);
    setProposal(null);
    setVote(null);
    setBlocked(false);
  };
  const datePicker = (
    <DateTimePicker
      value={expiration ?? new Date()}
      mode="date"
      display={Platform.OS === "ios" ? "spinner" : "default"}
      minimumDate={new Date()}
      themeVariant="dark"
      onDismiss={() => {
        setPicker(false);
      }}
      onValueChange={(_event, date) => {
        const selected = new Date(date);
        selected.setHours(23, 59, 59, 0);
        setExpiration(selected);
        setValidation("");
        if (Platform.OS !== "ios") setPicker(false);
      }}
    />
  );
  return (
    <View style={styles.screen}>
      <TontineHeader
        title="Ordre des tours"
        onBack={onBack}
        onRefresh={refresh}
        disabled={!online || loading || action.busy}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>
          Une part active correspond à un tour. Chaque membre actif vote une fois, même s’il détient
          plusieurs parts. L’ordre est validé uniquement avec l’accord de tous.
        </Text>
        {loading ? (
          <ActivityIndicator
            accessibilityLabel="Chargement de la rotation"
            color={tontineColors.accent}
          />
        ) : null}
        {!online ? (
          <Text style={styles.error}>Reconnectez-vous pour proposer ou voter.</Text>
        ) : null}
        {error || validation || action.error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error || validation || action.error}
          </Text>
        ) : null}
        {action.notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {action.notice}
          </Text>
        ) : null}
        {blocked && !action.busy ? (
          <Text style={styles.subtitle}>
            Une demande a été envoyée. Actualisez les décisions pour vérifier son résultat avant une
            nouvelle action.
          </Text>
        ) : null}
        {creator &&
        context !== null &&
        tontineRotationStageAllowsVote(context.detail) &&
        ["MEMBER_VOTE_BEFORE_START", "ADMIN_PROPOSED_MEMBER_APPROVED"].includes(
          context.detail.rotationMethod,
        ) ? (
          <TontineSection title="Proposer un ordre">
            {(proposal?.shareReferences ?? order).map((item, index) => (
              <View key={item} style={styles.row}>
                <Text style={styles.heading}>Tour {String(index + 1)}</Text>
                <Text style={styles.subtitle}>{label(item)}</Text>
                {proposal === null ? (
                  <View style={styles.actions}>
                    <TontineButton
                      secondary
                      disabled={!safe || index === 0}
                      onPress={() => {
                        setOrder((current) => moveTontineShare(current, item, -1));
                      }}
                    >
                      Monter
                    </TontineButton>
                    <TontineButton
                      secondary
                      disabled={!safe || index === order.length - 1}
                      onPress={() => {
                        setOrder((current) => moveTontineShare(current, item, 1));
                      }}
                    >
                      Descendre
                    </TontineButton>
                  </View>
                ) : null}
              </View>
            ))}
            {order.length === 0 ? (
              <Text style={styles.subtitle}>
                Configurez et faites accepter les parts avant de proposer l’ordre.
              </Text>
            ) : null}
            <TontineButton
              secondary
              disabled={!safe || proposal !== null}
              onPress={() => {
                setPicker(true);
              }}
            >
              {expiration === null
                ? "Choisir la fin du vote"
                : `Fin du vote : ${expiration.toLocaleDateString("fr-FR")}`}
            </TontineButton>
            {proposal === null ? (
              <TontineButton
                disabled={!safe}
                onPress={() => {
                  try {
                    if (expiration === null) throw new Error("Choisissez la fin du vote.");
                    setProposal(prepareTontineRotation(context, order, expiration));
                    setValidation("");
                  } catch (cause) {
                    setValidation(
                      cause instanceof Error ? cause.message : "Vérifiez l’ordre proposé.",
                    );
                  }
                }}
              >
                Vérifier la proposition
              </TontineButton>
            ) : (
              <>
                <Text style={styles.subtitle}>
                  Fin du vote : {tontineDate(proposal.expiresAt)}. Cette proposition ne démarre pas
                  la tontine.
                </Text>
                <TontineButton
                  disabled={!safe}
                  onPress={() => {
                    setBlocked(true);
                    void action.run(
                      async () => {
                        const current = await loadTontineRotation(session, reference);
                        prepareTontineRotation(
                          current,
                          proposal.shareReferences,
                          new Date(proposal.expiresAt),
                        );
                        const result = await proposeClientTontineInitialShareRotation(
                          session,
                          reference,
                          proposal,
                        );
                        const updated = await loadTontineRotation(session, reference);
                        if (
                          !updated.decisions.some(
                            (decision) =>
                              decision.publicReference === result.publicReference &&
                              decision.type === "INITIAL_SHARE_ROTATION",
                          )
                        )
                          throw new Error("Proposal confirmation is unavailable");
                        return updated;
                      },
                      success,
                      "Proposition enregistrée. Les membres peuvent voter.",
                    );
                  }}
                >
                  Soumettre au vote
                </TontineButton>
                <TontineButton
                  secondary
                  disabled={action.busy || blocked}
                  onPress={() => {
                    setProposal(null);
                  }}
                >
                  Modifier l’ordre
                </TontineButton>
              </>
            )}
          </TontineSection>
        ) : null}
        <TontineSection title="Propositions et votes">
          {context !== null && context.decisions.length === 0 ? (
            <Text style={styles.subtitle}>Aucune proposition d’ordre par parts.</Text>
          ) : null}
          {context?.decisions.map((decision) => {
            const ordered = tontineDecisionShareOrder(decision, context.shares);
            const progress = tontineVoteProgress(decision);
            const open = tontineRotationVotingOpen(decision);
            return (
              <View style={styles.row} key={decision.publicReference}>
                <Text style={styles.heading}>
                  {decision.status === "VOTING" && !open
                    ? "Vote expiré ou date invalide"
                    : tontineLabel(decision.status)}
                </Text>
                <Text style={styles.subtitle}>Fin : {tontineDate(decision.expiresAt)}</Text>
                {ordered === null ? (
                  <Text style={styles.error}>
                    L’ordre ne correspond plus aux parts actives. Aucun vote n’est possible depuis
                    cet écran.
                  </Text>
                ) : (
                  ordered.map((item, index) => (
                    <Text key={item} style={styles.subtitle}>
                      {String(index + 1)}. {label(item)}
                    </Text>
                  ))
                )}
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
                  {choices.find((item) => item.choice === decision.myVote)?.label ??
                    "Non enregistré"}
                </Text>
                {open &&
                ordered !== null &&
                progress !== null &&
                tontineRotationStageAllowsVote(context.detail) ? (
                  <View style={styles.actions}>
                    {choices.map((item) => (
                      <TontineButton
                        key={item.choice}
                        secondary
                        disabled={!safe || !activeMember || decision.myVote === item.choice}
                        onPress={() => {
                          setVote({ reference: decision.publicReference, choice: item.choice });
                        }}
                      >
                        {item.label}
                      </TontineButton>
                    ))}
                  </View>
                ) : null}
                {decision.status === "EXECUTED" ? (
                  <Text style={styles.notice}>
                    Ordre validé par le serveur. Le démarrage reste une action distincte.
                  </Text>
                ) : null}
              </View>
            );
          })}
        </TontineSection>
        {vote === null ? null : (
          <TontineSection title="Confirmer votre vote">
            <Text style={styles.subtitle}>
              {choices.find((item) => item.choice === vote.choice)?.label}. Un refus ou une
              abstention empêche l’accord unanime lorsque tous les membres ont voté.
            </Text>
            <TontineButton
              disabled={!safe || !activeMember}
              onPress={() => {
                setBlocked(true);
                void action.run(
                  async () => {
                    const current = await loadTontineRotation(session, reference);
                    const decision = current.decisions.find(
                      (item) => item.publicReference === vote.reference,
                    );
                    if (
                      decision === undefined ||
                      !tontineRotationVotingOpen(decision) ||
                      tontineDecisionShareOrder(decision, current.shares) === null ||
                      tontineVoteProgress(decision) === null ||
                      !tontineRotationStageAllowsVote(current.detail)
                    )
                      throw new Error("Vote prerequisites changed");
                    if (decision.myVote !== vote.choice) {
                      const result = await voteClientTontineDecision(
                        session,
                        reference,
                        vote.reference,
                        vote.choice,
                      );
                      if (result.publicReference !== vote.reference)
                        throw new Error("Invalid vote confirmation");
                    }
                    const updated = await loadTontineRotation(session, reference);
                    if (
                      updated.decisions.find((item) => item.publicReference === vote.reference)
                        ?.myVote !== vote.choice
                    )
                      throw new Error("Vote confirmation unavailable");
                    return updated;
                  },
                  success,
                  "Votre vote est enregistré.",
                );
              }}
            >
              Confirmer le vote
            </TontineButton>
            <TontineButton
              secondary
              disabled={action.busy || blocked}
              onPress={() => {
                setVote(null);
              }}
            >
              Annuler
            </TontineButton>
          </TontineSection>
        )}
      </ScrollView>
      {picker && Platform.OS !== "ios" ? datePicker : null}
      <Modal
        visible={picker && Platform.OS === "ios"}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPicker(false);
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
              Fin du vote
            </Text>
            {datePicker}
            <TontineButton
              onPress={() => {
                setPicker(false);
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
