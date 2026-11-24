import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import {
  createExpenseShare,
  createExpenseGroup,
  listExpenseGroups,
  listExpenseShares,
  majorAmountToMinor,
  remindExpenseShareParticipant,
  transitionExpenseShare,
  type ExpenseShare,
  type ExpenseGroup,
} from "../api/transfers";
import { formatMinorAmount, getWalletContext } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, spacing, typography } from "../theme/tokens";
import type { WalletHistoryEntry } from "../api/wallet";
import { GlassPanel } from "@mansa/mobile-ui";
import { findMansaPhoneContacts } from "../utils/mansa-phone-contacts";
import type { MansaPhoneContact } from "../api/profile";
import { buildExpenseSharePlan, normalizeExpenseParticipant } from "../api/expense-share-plan";

interface DraftParticipant {
  reference: string;
  amount: string;
}
const shareStatus: Record<string, string> = {
  OPEN: "Ouvert",
  CLOSED: "Clôturé",
  CANCELLED: "Annulé",
};
const participantStatus: Record<string, string> = {
  PENDING: "En attente",
  PAID: "Payé",
  CANCELLED: "Annulé",
  DECLINED: "Refusé",
  EXPIRED: "Expiré",
};

export function ExpenseShareScreen({
  session,
  connectionState,
  onSourceShared,
  sourceEntry,
  initialGroupReference,
  groupRequestKey,
}: ClientRuntime & {
  onSourceShared?: () => void;
  sourceEntry: WalletHistoryEntry | null;
  initialGroupReference?: string | null;
  groupRequestKey?: number;
}) {
  const [items, setItems] = useState<ExpenseShare[]>([]);
  const [groups, setGroups] = useState<ExpenseGroup[]>([]);
  const [selectedGroupReference, setSelectedGroupReference] = useState<string | null>(null);
  const [groupName, setGroupName] = useState("");
  const [total, setTotal] = useState("");
  const [participants, setParticipants] = useState<DraftParticipant[]>([]);
  const [participantReference, setParticipantReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [walletCurrency, setWalletCurrency] = useState("XOF");
  const currency = sourceEntry?.currencyCode ?? walletCurrency;
  const [mansaContacts, setMansaContacts] = useState<MansaPhoneContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const [splitMode, setSplitMode] = useState<"CUSTOM" | "EQUAL" | "PERCENTAGE">("CUSTOM");
  const load = useCallback(async () => {
    if (!session || connectionState !== "online") return;
    try {
      const [shares, expenseGroups, wallet] = await Promise.all([
        listExpenseShares(session),
        listExpenseGroups(session),
        getWalletContext(session),
      ]);
      setItems(shares);
      setGroups(expenseGroups);
      setWalletCurrency(wallet.currencyCode);
    } catch {
      setError("Partages indisponibles.");
    }
  }, [connectionState, session]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (initialGroupReference === undefined || initialGroupReference === null) return;
    const group = groups.find((item) => item.publicReference === initialGroupReference);
    if (group === undefined) return;
    const members = group.members
      .flatMap((member) => (member.mansaIdentifier === null ? [] : [member.mansaIdentifier]))
      .map((reference) => ({ reference, amount: "" }));
    setSelectedGroupReference(group.publicReference);
    setParticipants(members);
    setError(
      members.length === 0
        ? "Ce groupe ne contient pas encore de contact Mansa exploitable."
        : null,
    );
  }, [groups, initialGroupReference, groupRequestKey]);
  if (!session || connectionState !== "online")
    return <ContentState state="empty" message="Connectez-vous pour partager une dépense." />;
  const buildPlan = () =>
    buildExpenseSharePlan(
      sourceEntry?.amount ?? majorAmountToMinor(total, currency) ?? "",
      currency,
      splitMode,
      participants,
    );
  let preview: ReturnType<typeof buildExpenseSharePlan> | null = null;
  try {
    preview = buildPlan();
  } catch {
    // Incomplete drafts are not payable; detailed validation is shown on submit.
  }
  const submit = async () => {
    if (busy.current) return;
    busy.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const plan = buildPlan();
      const totalAmount = sourceEntry?.amount ?? majorAmountToMinor(total, currency);
      if (totalAmount === null) throw new Error("Indiquez un total positif valide.");
      const wallet = await getWalletContext(session);
      if (sourceEntry === null && currency !== wallet.currencyCode) {
        setWalletCurrency(wallet.currencyCode);
        throw new Error(
          "La devise du portefeuille a changé. Vérifiez les montants avant de confirmer.",
        );
      }
      await createExpenseShare(session, {
        totalAmount,
        currencyCode: currency,
        countryCode: wallet.countryCode,
        environment: wallet.environment,
        ...(sourceEntry === null ? {} : { sourceTransactionId: sourceEntry.transaction.id }),
        ...(selectedGroupReference === null
          ? {}
          : { expenseGroupReference: selectedGroupReference }),
        participants: plan.participants,
      });
      setTotal("");
      setParticipants([]);
      setSelectedGroupReference(null);
      if (sourceEntry !== null) onSourceShared?.();
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Création impossible.");
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };
  const changeMode = (mode: "CUSTOM" | "EQUAL" | "PERCENTAGE") => {
    if (mode === splitMode) return;
    setSplitMode(mode);
    setParticipants((previous) => previous.map((item) => ({ ...item, amount: "" })));
    setError(null);
  };
  const manageShare = async (operation: () => Promise<unknown>, confirmation?: string) => {
    if (busy.current) return;
    busy.current = true;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await operation();
      setNotice(confirmation ?? null);
      await load();
    } catch {
      setError("Mansa n’a pas confirmé cette action. Actualisez le partage avant de réessayer.");
      await load();
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };
  const selectGroup = (group: ExpenseGroup) => {
    const members = group.members
      .flatMap((member) => (member.mansaIdentifier === null ? [] : [member.mansaIdentifier]))
      .map((reference) => ({ reference, amount: "" }));
    setSelectedGroupReference(group.publicReference);
    setParticipants(members);
    setError(
      members.length === 0
        ? "Ce groupe ne contient pas encore de contact Mansa exploitable."
        : null,
    );
  };
  const saveCurrentGroup = async () => {
    const name = groupName.trim();
    const handles = participants.map((participant) => participant.reference.trim()).filter(Boolean);
    if (name === "" || handles.length === 0) {
      setError("Nommez le groupe et ajoutez au moins un contact Mansa.");
      return;
    }
    try {
      const wallet = await getWalletContext(session);
      const group = await createExpenseGroup(session, {
        name,
        countryCode: wallet.countryCode,
        environment: wallet.environment,
        memberHandles: handles,
      });
      setGroups((current) => [group, ...current]);
      setSelectedGroupReference(group.publicReference);
      setGroupName("");
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création du groupe impossible.");
    }
  };
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Partager une dépense</Text>
      <GlassPanel>
        <View style={styles.sourceSummary}>
          <Text style={styles.sourceLabel}>Groupes Mansa</Text>
          <Text style={styles.body}>
            Réutilisez un cercle de dépenses pour un voyage, une famille ou une colocation.
          </Text>
          <View style={styles.modeRow}>
            {groups.map((group) => (
              <ActionButton
                key={group.publicReference}
                accessibilityHint={`Utilise le groupe ${group.name}`}
                onPress={() => {
                  selectGroup(group);
                }}
                variant="secondary"
              >
                {selectedGroupReference === group.publicReference ? `✓ ${group.name}` : group.name}
              </ActionButton>
            ))}
          </View>
          <TextInput
            accessibilityLabel="Nom du groupe de dépense"
            onChangeText={setGroupName}
            placeholder="Nommer ce groupe"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={groupName}
          />
          <ActionButton
            accessibilityHint="Enregistre les participants actuels comme groupe Mansa"
            onPress={() => void saveCurrentGroup()}
            variant="secondary"
          >
            Enregistrer le groupe actuel
          </ActionButton>
        </View>
      </GlassPanel>
      {sourceEntry === null ? (
        <Text style={styles.body}>Exemple : ali:2000, awa:3000</Text>
      ) : (
        <GlassPanel>
          <View style={styles.sourceSummary}>
            <Text style={styles.sourceLabel}>Dépense sélectionnée</Text>
            <Text style={styles.sourceTitle}>
              {sourceEntry.transaction.description || sourceEntry.label}
            </Text>
            <Text style={styles.sourceAmount}>
              {formatMinorAmount(sourceEntry.amount, sourceEntry.currencyCode)}
            </Text>
            <Text style={styles.body}>
              Le montant et la devise sont verrouillés pour cette dépense.
            </Text>
          </View>
        </GlassPanel>
      )}
      {sourceEntry === null ? (
        <TextInput
          accessibilityLabel="Montant total"
          editable={!submitting}
          keyboardType="decimal-pad"
          onChangeText={setTotal}
          placeholder={`Total en ${currency}`}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={total}
        />
      ) : null}
      <View style={styles.participantComposer}>
        <TextInput
          accessibilityLabel="Identifiant du participant"
          onChangeText={setParticipantReference}
          placeholder="Identifiant Mansa"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={participantReference}
        />
        <ActionButton
          accessibilityHint="Ajoute ce participant au partage"
          onPress={() => {
            const reference = normalizeExpenseParticipant(participantReference);
            if (reference.length === 0 || reference.length > 100) {
              setError("Saisissez un identifiant de participant valide.");
              return;
            }
            if (
              participants.some(
                (participant) => normalizeExpenseParticipant(participant.reference) === reference,
              )
            ) {
              setError("Ce participant est déjà ajouté.");
              return;
            }
            setParticipants((current) => [...current, { reference, amount: "" }]);
            setParticipantReference("");
            setError(null);
          }}
          variant="secondary"
        >
          Ajouter
        </ActionButton>
      </View>
      {participants.map((participant) => {
        const calculated = preview?.participants.find(
          (item) => item.participantRef === normalizeExpenseParticipant(participant.reference),
        );
        return (
          <GlassPanel key={participant.reference}>
            <View style={styles.participantRow}>
              <Text style={styles.sourceTitle}>{participant.reference}</Text>
              {splitMode === "EQUAL" ? (
                <Text style={styles.body}>
                  {calculated === undefined
                    ? "Part calculée automatiquement"
                    : formatMinorAmount(calculated.amount, currency)}
                </Text>
              ) : (
                <TextInput
                  accessibilityLabel={`Part de ${participant.reference}`}
                  editable={!submitting}
                  keyboardType="decimal-pad"
                  onChangeText={(amount) => {
                    setParticipants((current) =>
                      current.map((value) =>
                        value.reference === participant.reference ? { ...value, amount } : value,
                      ),
                    );
                  }}
                  placeholder={splitMode === "PERCENTAGE" ? "%" : `Montant ${currency}`}
                  placeholderTextColor={colors.textMuted}
                  style={styles.participantAmount}
                  value={participant.amount}
                />
              )}
              <ActionButton
                accessibilityHint={`Retire ${participant.reference} du partage`}
                onPress={() => {
                  setParticipants((current) =>
                    current.filter((value) => value.reference !== participant.reference),
                  );
                }}
                variant="secondary"
              >
                Retirer
              </ActionButton>
            </View>
          </GlassPanel>
        );
      })}
      <View style={styles.modeRow}>
        <ActionButton
          accessibilityHint="Répartissez librement les montants"
          onPress={() => {
            changeMode("CUSTOM");
          }}
          variant="secondary"
        >
          Montants
        </ActionButton>
        <ActionButton
          accessibilityHint="Partage le total équitablement"
          onPress={() => {
            changeMode("EQUAL");
          }}
          variant="secondary"
        >
          Égal
        </ActionButton>
        <ActionButton
          accessibilityHint="Utilisez des pourcentages par participant"
          onPress={() => {
            changeMode("PERCENTAGE");
          }}
          variant="secondary"
        >
          Pourcentage
        </ActionButton>
      </View>
      {preview === null ? null : (
        <GlassPanel>
          <Text style={styles.sourceLabel}>Votre part restante</Text>
          <Text style={styles.sourceAmount}>{formatMinorAmount(preview.remainder, currency)}</Text>
          <Text style={styles.body}>
            Elle reste à votre charge ; aucune demande n’est créée pour ce montant.
          </Text>
        </GlassPanel>
      )}
      <ActionButton
        accessibilityHint="Demande l’autorisation puis affiche les contacts déjà sur Mansa"
        disabled={loadingContacts}
        onPress={() => {
          void (async () => {
            setLoadingContacts(true);
            setError(null);
            try {
              const contacts = await findMansaPhoneContacts(session);
              setMansaContacts(contacts);
              if (contacts.length === 0) setError("Aucun contact Mansa n’a été trouvé.");
            } catch (caught) {
              setError(
                caught instanceof Error ? caught.message : "Recherche des contacts impossible.",
              );
            } finally {
              setLoadingContacts(false);
            }
          })();
        }}
        variant="secondary"
      >
        {loadingContacts ? "Recherche des contacts…" : "Ajouter des contacts Mansa"}
      </ActionButton>
      {mansaContacts.map((contact) => (
        <GlassPanel key={contact.mansaIdentifier}>
          <View style={styles.contactRow}>
            <View style={styles.contactCopy}>
              <Text style={styles.sourceTitle}>
                {contact.firstName} {contact.lastNameMasked}
              </Text>
              <Text style={styles.body}>Sur Mansa · {contact.mansaIdentifier}</Text>
            </View>
            <ActionButton
              accessibilityHint={`Ajoute ${contact.firstName} au partage`}
              onPress={() => {
                setParticipants((current) =>
                  current.some((participant) => participant.reference === contact.mansaIdentifier)
                    ? current
                    : [...current, { reference: contact.mansaIdentifier, amount: "" }],
                );
              }}
              variant="secondary"
            >
              Ajouter
            </ActionButton>
          </View>
        </GlassPanel>
      ))}
      {error ? <ContentState state="error" message={error} /> : null}
      {notice === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {notice}
        </Text>
      )}
      <ActionButton
        accessibilityHint="Crée le partage de dépense"
        disabled={submitting}
        onPress={() => void submit()}
      >
        {submitting ? "Création…" : "Créer le partage"}
      </ActionButton>
      {items.map((item) => (
        <GlassPanel key={item.publicReference}>
          <Text style={styles.body}>
            {formatMinorAmount(item.totalAmount, item.currencyCode)} ·{" "}
            {shareStatus[item.status] ?? item.status} · {item.publicReference}
          </Text>
          {item.participants.map((participant) => (
            <Text key={participant.id} style={styles.body}>
              {participant.participantRef} ·{" "}
              {formatMinorAmount(participant.amount, item.currencyCode)} ·{" "}
              {participant.status === "PENDING" && participant.paymentRequestPublicReference == null
                ? "Aucune demande envoyée"
                : (participantStatus[participant.status] ?? participant.status)}
            </Text>
          ))}
          {item.status === "OPEN"
            ? item.participants
                .filter(
                  (participant) =>
                    participant.status === "PENDING" &&
                    participant.paymentRequestPublicReference != null,
                )
                .map((participant) => {
                  const capped = participant.reminderCount >= 3;
                  const cooling =
                    participant.lastRemindedAt !== null &&
                    Date.now() - Date.parse(participant.lastRemindedAt) < 86_400_000;
                  if (capped || cooling)
                    return (
                      <Text key={`remind-${participant.id}`} style={styles.body}>
                        {participant.participantRef} ·{" "}
                        {capped
                          ? "Limite de trois relances atteinte"
                          : "Une seule relance est possible toutes les 24 h"}
                      </Text>
                    );
                  return (
                    <ActionButton
                      key={`remind-${participant.id}`}
                      accessibilityHint="Envoie une relance bornée au participant"
                      disabled={submitting}
                      onPress={() =>
                        void manageShare(
                          () =>
                            remindExpenseShareParticipant(
                              session,
                              item.publicReference,
                              participant.id,
                            ),
                          `Relance enregistrée pour ${participant.participantRef}.`,
                        )
                      }
                      variant="secondary"
                    >
                      Relancer {participant.participantRef}
                    </ActionButton>
                  );
                })
            : null}
          {item.status === "OPEN" ? (
            <>
              <ActionButton
                accessibilityHint="Clôture le partage"
                disabled={submitting}
                onPress={() =>
                  void manageShare(() =>
                    transitionExpenseShare(session, item.publicReference, "close"),
                  )
                }
              >
                Clôturer
              </ActionButton>
              <ActionButton
                accessibilityHint="Annule le partage"
                disabled={submitting}
                onPress={() =>
                  void manageShare(() =>
                    transitionExpenseShare(session, item.publicReference, "cancel"),
                  )
                }
                variant="secondary"
              >
                Annuler
              </ActionButton>
            </>
          ) : null}
        </GlassPanel>
      ))}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  container: { gap: spacing.md, padding: spacing.md },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body },
  sourceSummary: { gap: spacing.xs },
  sourceLabel: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  sourceTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  sourceAmount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  contactRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  contactCopy: { flex: 1, gap: spacing.xs },
  modeRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  participantComposer: { gap: spacing.sm },
  participantRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  participantAmount: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.text,
    flex: 1,
    minWidth: 96,
    padding: spacing.sm,
  },
  input: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    color: colors.text,
    padding: spacing.md,
  },
});
