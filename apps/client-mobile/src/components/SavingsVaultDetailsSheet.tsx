import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { randomUUID } from "expo-crypto";
import type { ClientSession } from "../api/client-session";
import {
  listClientSavingsRules,
  listClientSavingsVaultParticipants,
  listClientSavingsWithdrawalRequests,
  decideClientSavingsWithdrawal,
  updateClientSavingsRuleStatus,
  updateClientSavingsVaultStatus,
  type ClientSavingsVault,
  type ClientSavingsRule,
  type ClientSavingsVaultParticipant,
  type ClientSavingsWithdrawal,
} from "../api/savings";
import { formatMinorAmount } from "../api/wallet";
import { FinanceActionSheet } from "./FinanceActionSheet";
import { ContentState } from "./ContentState";
import { ActionButton } from "./ActionButton";
import { DateField } from "./DateField";
import { createSavingsJourney, savingsFutureDate } from "../utils/savings-journey";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import { colors, spacing, typography } from "../theme/tokens";

export function SavingsVaultDetailsSheet({
  session,
  vault,
  balanceVisible,
  onClose,
  onChanged,
  canArchive = false,
  onArchived,
}: {
  session: ClientSession;
  vault: ClientSavingsVault;
  balanceVisible: boolean;
  onClose: () => void;
  onChanged?: () => void;
  canArchive?: boolean;
  onArchived?: () => void;
}) {
  const [requests] = useState(createDocumentRequestGate);
  const [action] = useState(() => createSavingsJourney(randomUUID));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [review, setReview] = useState<{
    request: ClientSavingsWithdrawal;
    approved: boolean;
  } | null>(null);
  const [reason, setReason] = useState("");
  const [resumeRule, setResumeRule] = useState<string | null>(null);
  const [resumeDate, setResumeDate] = useState("");
  const [archiveReview, setArchiveReview] = useState(false);
  const [data, setData] = useState<{
    rules: ClientSavingsRule[];
    participants: ClientSavingsVaultParticipant[];
    withdrawals: ClientSavingsWithdrawal[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    async (preserveError = false) => {
      const current = requests.begin("read");
      if (!preserveError) setError(null);
      try {
        const [rules, participants, withdrawals] = await Promise.all([
          listClientSavingsRules(session, vault.id),
          listClientSavingsVaultParticipants(session, vault.id),
          listClientSavingsWithdrawalRequests(session, vault.id),
        ]);
        if (current()) setData({ rules, participants, withdrawals });
      } catch {
        if (current() && !preserveError)
          setError("Impossible de charger les participants et programmations. Réessayez.");
      }
    },
    [session, vault.id, requests],
  );
  useEffect(() => {
    setBusy(false);
    setReview(null);
    setReason("");
    setResumeRule(null);
    setResumeDate("");
    setArchiveReview(false);
    setData(null);
    setNotice(null);
    void load();
    return () => {
      requests.invalidate();
    };
  }, [load, requests]);

  const mutate = async (task: () => Promise<unknown>, confirmation: string) => {
    if (action.isBusy()) return;
    const current = requests.begin("action");
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action.run(task);
      if (!current()) return;
      setReview(null);
      setReason("");
      setResumeRule(null);
      setResumeDate("");
      setNotice(confirmation);
      onChanged?.();
      await load();
    } catch (caught) {
      if (current()) {
        setError(
          caught instanceof Error
            ? caught.message
            : "Résultat non confirmé. Actualisez le coffre avant de réessayer.",
        );
        // Refresh the queue after uncertainty; never infer that money moved.
        await load(true);
      }
    } finally {
      if (current()) setBusy(false);
    }
  };
  return (
    <FinanceActionSheet visible title={vault.title} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.content}>
        {error !== null ? (
          <>
            <ContentState message={error} state="error" />
            <ActionButton
              accessibilityHint="Réessaie de charger les détails de ce coffre"
              disabled={busy}
              onPress={() => {
                void load();
              }}
              variant="secondary"
            >
              Réessayer
            </ActionButton>
          </>
        ) : null}
        {notice === null ? null : (
          <Text accessibilityLiveRegion="polite" style={styles.text}>
            {notice}
          </Text>
        )}
        {data === null && error === null ? (
          <ContentState message="Chargement des participants et programmations…" state="loading" />
        ) : data === null ? null : (
          <>
            <Text accessibilityRole="header" style={styles.heading}>
              Participants
            </Text>
            {data.participants.length === 0 ? (
              <Text style={styles.text}>Aucun participant ajouté.</Text>
            ) : (
              data.participants.map((p) => (
                <View key={p.id}>
                  <Text selectable style={styles.text}>
                    {p.userId}
                  </Text>
                  <Text style={styles.text}>
                    {p.role === "CONTRIBUTOR" ? "Contributeur" : "Lecteur"}
                  </Text>
                </View>
              ))
            )}
            <Text accessibilityRole="header" style={styles.heading}>
              Programmations
            </Text>
            {data.rules.length === 0 ? (
              <Text style={styles.text}>Aucune programmation.</Text>
            ) : (
              data.rules.map((rule) => (
                <View key={rule.id}>
                  <Text style={styles.text}>
                    {balanceVisible
                      ? formatMinorAmount(rule.amount, vault.wallet.currencyCode)
                      : "Montant masqué"}{" "}
                    ·{" "}
                    {rule.frequency === "WEEKLY"
                      ? "Chaque semaine"
                      : rule.frequency === "MONTHLY"
                        ? "Chaque mois"
                        : `Tous les ${String(rule.intervalDays)} jours`}
                  </Text>
                  <Text style={styles.text}>
                    {rule.status === "ACTIVE"
                      ? "Active"
                      : rule.status === "PAUSED"
                        ? "En pause"
                        : "Terminée"}{" "}
                    ·{" "}
                    {new Intl.DateTimeFormat("fr-FR", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(rule.nextExecutionAt))}
                  </Text>
                  {rule.status === "ACTIVE" ? (
                    <ActionButton
                      accessibilityHint="Met uniquement cette programmation en pause"
                      disabled={busy}
                      onPress={() => {
                        void mutate(
                          () =>
                            updateClientSavingsRuleStatus(session, vault.id, rule.id, {
                              status: "PAUSED",
                            }),
                          "Programmation mise en pause. Une échéance déjà engagée peut s’être terminée avant la pause.",
                        );
                      }}
                      variant="secondary"
                    >
                      Mettre cette programmation en pause
                    </ActionButton>
                  ) : rule.status === "PAUSED" && vault.status !== "ARCHIVED" ? (
                    <>
                      <ActionButton
                        accessibilityHint="Choisit une prochaine date avant de reprendre cette programmation"
                        disabled={busy}
                        onPress={() => {
                          setResumeRule(rule.id);
                          setResumeDate("");
                        }}
                        variant="secondary"
                      >
                        Reprendre cette programmation
                      </ActionButton>
                      {resumeRule !== rule.id ? null : (
                        <>
                          <Text style={styles.text}>
                            Choisissez la prochaine exécution. Les anciennes échéances ne sont pas
                            rattrapées. Si une première échéance est déjà enregistrée, son jour
                            reste la référence du rythme mensuel.
                          </Text>
                          <DateField
                            accessibilityLabel="Prochain versement programmé"
                            minimumDate={new Date()}
                            value={resumeDate}
                            onChange={(value) => {
                              if (!busy) setResumeDate(value);
                            }}
                          />
                          <ActionButton
                            accessibilityHint="Confirme la reprise à la prochaine date choisie"
                            disabled={busy || resumeDate === ""}
                            onPress={() => {
                              void mutate(() => {
                                const resumeAt = savingsFutureDate(resumeDate);
                                if (resumeAt === undefined)
                                  throw new Error("Choisissez une prochaine date valide.");
                                return updateClientSavingsRuleStatus(session, vault.id, rule.id, {
                                  status: "ACTIVE",
                                  resumeAt,
                                });
                              }, "Programmation reprise à la date choisie.");
                            }}
                          >
                            Confirmer la reprise
                          </ActionButton>
                        </>
                      )}
                    </>
                  ) : null}
                </View>
              ))
            )}
            <Text accessibilityRole="header" style={styles.heading}>
              Retraits à traiter
            </Text>
            <Text style={styles.text}>
              Les 100 demandes en attente les plus anciennes sont affichées en priorité.
            </Text>
            {data.withdrawals.length === 0 ? (
              <Text style={styles.text}>Aucune demande de retrait en attente.</Text>
            ) : (
              data.withdrawals.map((withdrawal) => (
                <View key={withdrawal.id} style={styles.request}>
                  <Text style={styles.text}>
                    {balanceVisible
                      ? formatMinorAmount(withdrawal.amount, vault.wallet.currencyCode)
                      : "Montant masqué"}
                  </Text>
                  <Text selectable style={styles.text}>
                    Demandeur : {withdrawal.requesterUserId}
                  </Text>
                  <ActionButton
                    accessibilityHint="Examine cette demande avant de confirmer son versement"
                    disabled={busy}
                    onPress={() => {
                      setReview({ request: withdrawal, approved: true });
                      setReason("");
                    }}
                    variant="secondary"
                  >
                    Examiner pour approbation
                  </ActionButton>
                  <ActionButton
                    accessibilityHint="Prépare le refus de cette demande, sans déplacer d’argent"
                    disabled={busy}
                    onPress={() => {
                      setReview({ request: withdrawal, approved: false });
                      setReason("");
                    }}
                    variant="secondary"
                  >
                    Refuser la demande
                  </ActionButton>
                </View>
              ))
            )}
            {review === null ||
            !data.withdrawals.some((item) => item.id === review.request.id) ? null : (
              <View style={styles.request}>
                <Text accessibilityRole="header" style={styles.heading}>
                  {review.approved ? "Confirmer le retrait" : "Confirmer le refus"}
                </Text>
                <Text style={styles.text}>
                  {formatMinorAmount(review.request.amount, vault.wallet.currencyCode)} ·{" "}
                  {review.approved
                    ? "La confirmation verse les fonds du coffre au wallet du demandeur."
                    : "Le refus ne déplace aucun fonds."}
                </Text>
                <TextInput
                  accessibilityLabel="Motif de la décision (facultatif)"
                  editable={!busy}
                  maxLength={280}
                  onChangeText={setReason}
                  value={reason}
                  style={styles.input}
                  placeholder="Motif (facultatif)"
                  placeholderTextColor={colors.textMuted}
                />
                <ActionButton
                  accessibilityHint={
                    review.approved
                      ? "Confirme explicitement le versement au demandeur"
                      : "Confirme le refus sans mouvement de fonds"
                  }
                  disabled={busy || (review.approved && vault.status !== "ACTIVE")}
                  onPress={() => {
                    void mutate(
                      () =>
                        decideClientSavingsWithdrawal(session, vault.id, review.request.id, {
                          approved: review.approved,
                          ...(reason.trim() ? { reason: reason.trim() } : {}),
                        }),
                      review.approved
                        ? "Retrait exécuté et comptabilisé par Mansa."
                        : "Demande refusée. Aucun fonds déplacé.",
                    );
                  }}
                >
                  {busy
                    ? "Traitement…"
                    : review.approved
                      ? "Confirmer le versement"
                      : "Confirmer le refus"}
                </ActionButton>
                <ActionButton
                  accessibilityHint="Abandonne cette préparation sans envoyer de décision"
                  disabled={busy}
                  onPress={() => {
                    setReview(null);
                    setReason("");
                  }}
                  variant="secondary"
                >
                  Annuler
                </ActionButton>
              </View>
            )}
          </>
        )}
        {vault.status === "ARCHIVED" ? null : (
          <View style={styles.request}>
            <Text accessibilityRole="header" style={styles.heading}>
              Archiver le coffre
            </Text>
            <Text style={styles.text}>
              Le coffre doit être entièrement vide, sans programmation active ni opération en
              attente. Son historique sera conservé ; l’archivage est définitif et ne transfère
              aucun fonds.
            </Text>
            {!archiveReview ? (
              <ActionButton
                disabled={busy || !canArchive || data === null}
                accessibilityHint="Affiche la confirmation d’archivage sans modifier le coffre"
                variant="secondary"
                onPress={() => {
                  setArchiveReview(true);
                }}
              >
                Examiner l’archivage
              </ActionButton>
            ) : (
              <>
                <ActionButton
                  disabled={
                    busy ||
                    !canArchive ||
                    data === null ||
                    data.rules.some((rule) => rule.status === "ACTIVE") ||
                    data.withdrawals.length > 0
                  }
                  accessibilityHint="Archive définitivement ce coffre uniquement si le serveur confirme qu’il est vide et sans opération en cours"
                  onPress={() => {
                    void mutate(async () => {
                      await updateClientSavingsVaultStatus(session, vault.id, "ARCHIVED");
                      onArchived?.();
                    }, "Coffre archivé. L’historique reste conservé.");
                  }}
                >
                  Confirmer l’archivage définitif
                </ActionButton>
                <ActionButton
                  disabled={busy}
                  accessibilityHint="Ferme cette confirmation sans archiver"
                  variant="secondary"
                  onPress={() => {
                    setArchiveReview(false);
                  }}
                >
                  Annuler l’archivage
                </ActionButton>
              </>
            )}
          </View>
        )}
      </ScrollView>
    </FinanceActionSheet>
  );
}
const styles = StyleSheet.create({
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  text: { color: colors.textMuted, fontSize: typography.body },
  request: { gap: spacing.sm, paddingVertical: spacing.sm },
  input: { color: colors.text, borderColor: colors.border, borderWidth: 1, padding: spacing.sm },
});
