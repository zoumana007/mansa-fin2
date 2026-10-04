import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import {
  createExpenseShare,
  createExpenseGroup,
  listExpenseGroups,
  listExpenseShares,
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
import {
  computePercentageAllocation,
  splitByPercentage,
  splitEqual,
} from "../utils/transaction-splitting";

interface DraftParticipant { reference: string; amount: string }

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
  const [currency, setCurrency] = useState("XOF");
  const [mansaContacts, setMansaContacts] = useState<MansaPhoneContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [submitting, setSubmitting] = useState(false);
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
      setCurrency(wallet.currencyCode);
    } catch {
      setError("Partages indisponibles.");
    }
  }, [connectionState, session]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (sourceEntry === null) return;
    setTotal(sourceEntry.amount);
    setCurrency(sourceEntry.currencyCode);
  }, [sourceEntry]);
  useEffect(() => {
    if (initialGroupReference === undefined || initialGroupReference === null) return;
    const group = groups.find((item) => item.publicReference === initialGroupReference);
    if (group === undefined) return;
    const members = group.members
      .flatMap((member) => (member.mansaIdentifier === null ? [] : [member.mansaIdentifier]))
      .map((reference) => ({ reference, amount: "" }));
    setSelectedGroupReference(group.publicReference);
    setParticipants(members);
    setError(members.length === 0 ? "Ce groupe ne contient pas encore de contact Mansa exploitable." : null);
  }, [groups, initialGroupReference, groupRequestKey]);
  if (!session || connectionState !== "online")
    return <ContentState state="empty" message="Connectez-vous pour partager une dépense." />;
  const submit = async () => {
    if (submitting) return;
    let entries = participants.map((participant) => ({
      participantRef: participant.reference.trim(), amount: participant.amount.trim(),
    }));
    if (splitMode === "PERCENTAGE" && /^\d+$/.test(total)) {
      try {
        const result = splitByPercentage(
          BigInt(total),
          entries.map((item) => ({
            id: item.participantRef,
            displayName: item.participantRef,
            isMansaUser: true,
          })),
          Object.fromEntries(entries.map((item) => [item.participantRef, Number(item.amount)])),
        );
        entries = result.allocations.map((allocation) => ({
          participantRef: allocation.participantId,
          amount: allocation.amountMinor.toString(),
        }));
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Pourcentages invalides.");
        return;
      }
    }
    if (
      !/^\d+$/.test(total) ||
      entries.some((item) => item.participantRef.length < 1 || !/^\d+$/.test(item.amount))
    ) {
      setError("Indiquez un montant valide pour chaque participant.");
      return;
    }
    if (entries.length === 0) {
      setError("Ajoutez au moins un participant.");
      return;
    }
    if (new Set(entries.map((item) => item.participantRef)).size !== entries.length) {
      setError("Un participant ne peut apparaître qu’une seule fois.");
      return;
    }
    const allocated = entries.reduce((sum, item) => sum + BigInt(item.amount), 0n);
    if (allocated > BigInt(total)) {
      setError("Les parts saisies dépassent le montant de la dépense.");
      return;
    }
    try {
      setSubmitting(true);
      const wallet = await getWalletContext(session);
      await createExpenseShare(session, {
        totalAmount: total,
        currencyCode: currency,
        countryCode: wallet.countryCode,
        environment: wallet.environment,
        ...(sourceEntry === null ? {} : { sourceTransactionId: sourceEntry.transaction.id }),
        ...(selectedGroupReference === null ? {} : { expenseGroupReference: selectedGroupReference }),
        participants: entries,
      });
      setTotal("");
      setParticipants([]);
      setSelectedGroupReference(null);
      if (sourceEntry !== null) onSourceShared?.();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Création impossible.");
    } finally {
      setSubmitting(false);
    }
  };
  const splitEqually = () => {
    const participantRefs = participants.map((participant) => participant.reference.trim()).filter(Boolean);
    if (!/^\d+$/.test(total) || participantRefs.length === 0) {
      setError("Ajoutez des participants avant de répartir la dépense.");
      return;
    }
    try {
      const result = splitEqual(
        BigInt(total),
        participantRefs.map((participantRef) => ({
          id: participantRef,
          displayName: participantRef,
          isMansaUser: true,
        })),
      );
      setParticipants((current) => current.map((participant) => ({
        ...participant,
        amount: result.allocations.find((allocation) => allocation.participantId === participant.reference)?.amountMinor.toString() ?? "",
      })));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Répartition impossible.");
    }
  };
  const changeMode = (nextMode: "CUSTOM" | "PERCENTAGE") => {
    if (nextMode === splitMode) return;
    setSplitMode(nextMode);
    setParticipants((current) => current.map((participant) => ({ ...participant, amount: "" })));
    setError(
      nextMode === "PERCENTAGE"
        ? "Saisissez maintenant la part de chaque personne en pourcentage."
        : "Saisissez maintenant la part de chaque personne dans la devise du partage.",
    );
  };
  const allocatedMinor = (() => {
    if (!/^\d+$/.test(total)) return null;
    if (splitMode === "PERCENTAGE") {
      const percentages = Object.fromEntries(participants.map((participant) => [participant.reference.trim(), Number(participant.amount)]));
      try {
        return computePercentageAllocation(
          BigInt(total),
          participants
            .filter((participant) => participant.reference.trim() !== "")
            .map((participant) => ({
              id: participant.reference.trim(),
              displayName: participant.reference.trim(),
              isMansaUser: true,
            })),
          percentages,
        );
      } catch {
        return null;
      }
    }
    return participants.reduce((sum, participant) => {
      const amount = participant.amount.trim();
      return /^\d+$/.test(amount) ? sum + BigInt(amount) : sum;
    }, 0n);
  })();
  const remainingPercentage = (() => {
    if (splitMode !== "PERCENTAGE") return null;
    const percentages = participants
      .filter((participant) => participant.reference.trim() !== "")
      .map((participant) => {
        const parsed = Number(participant.amount.trim());
        return Number.isFinite(parsed) ? parsed : 0;
      })
      .filter((value) => value >= 0);
    if (percentages.length === 0) return null;
    const used = percentages.reduce((sum, value) => sum + value, 0);
    return Math.max(0, 100 - used);
  })();
  const remainingMinor = allocatedMinor === null ? null : BigInt(total) - allocatedMinor;
  const selectGroup = (group: ExpenseGroup) => {
    const members = group.members
      .flatMap((member) => member.mansaIdentifier === null ? [] : [member.mansaIdentifier])
      .map((reference) => ({ reference, amount: "" }));
    setSelectedGroupReference(group.publicReference);
    setParticipants(members);
    setError(members.length === 0 ? "Ce groupe ne contient pas encore de contact Mansa exploitable." : null);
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
          <Text style={styles.body}>Réutilisez un cercle de dépenses pour un voyage, une famille ou une colocation.</Text>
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
          <ActionButton accessibilityHint="Enregistre les participants actuels comme groupe Mansa" onPress={() => void saveCurrentGroup()} variant="secondary">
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
      <TextInput
        accessibilityLabel="Montant total"
        editable={sourceEntry === null}
        keyboardType="number-pad"
        onChangeText={setTotal}
        placeholder={`Total en ${currency}`}
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={total}
      />
      <View style={styles.participantComposer}>
        <TextInput accessibilityLabel="Identifiant du participant" onChangeText={setParticipantReference} placeholder="Identifiant Mansa" placeholderTextColor={colors.textMuted} style={styles.input} value={participantReference} />
        <ActionButton
          accessibilityHint="Ajoute ce participant au partage"
          onPress={() => {
            const reference = participantReference.trim();
            if (reference === "") { setError("Saisissez un identifiant avant de l’ajouter."); return; }
            if (participants.some((participant) => participant.reference === reference)) { setError("Ce participant est déjà ajouté."); return; }
            setParticipants((current) => [...current, { reference, amount: "" }]);
            setParticipantReference(""); setError(null);
          }}
          variant="secondary"
        >Ajouter</ActionButton>
      </View>
      {participants.map((participant) => (
        <GlassPanel key={participant.reference}>
          <View style={styles.participantRow}>
            <Text style={styles.sourceTitle}>{participant.reference}</Text>
            <TextInput accessibilityLabel={`Part de ${participant.reference}`} keyboardType="decimal-pad" onChangeText={(amount) => { setParticipants((current) => current.map((value) => value.reference === participant.reference ? { ...value, amount } : value)); }} placeholder={splitMode === "PERCENTAGE" ? "%" : `Montant ${currency}`} placeholderTextColor={colors.textMuted} style={styles.participantAmount} value={participant.amount} />
            <ActionButton accessibilityHint={`Retire ${participant.reference} du partage`} onPress={() => { setParticipants((current) => current.filter((value) => value.reference !== participant.reference)); }} variant="secondary">Retirer</ActionButton>
          </View>
        </GlassPanel>
      ))}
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
            setSplitMode("EQUAL");
            splitEqually();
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
      {splitMode === "PERCENTAGE" && remainingPercentage !== null ? (
        <GlassPanel>
          <Text style={styles.sourceLabel}>Reste à répartir</Text>
          <Text style={styles.sourceAmount}>{remainingPercentage.toFixed(2)}%</Text>
          <Text style={styles.body}>
            Il reste {remainingPercentage.toFixed(2)} % du montant total à attribuer.
          </Text>
        </GlassPanel>
      ) : remainingMinor === null || remainingMinor < 0n ? null : (
        <GlassPanel>
          <Text style={styles.sourceLabel}>Votre part restante</Text>
          <Text style={styles.sourceAmount}>
            {formatMinorAmount(remainingMinor.toString(), currency)}
          </Text>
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
                setParticipants((current) => current.some((participant) => participant.reference === contact.mansaIdentifier) ? current : [...current, { reference: contact.mansaIdentifier, amount: "" }]);
              }}
              variant="secondary"
            >
              Ajouter
            </ActionButton>
          </View>
        </GlassPanel>
      ))}
      {splitMode === "EQUAL" ? null : (
        <ActionButton
          accessibilityHint="Répartit exactement le montant entre les participants ajoutés"
          onPress={splitEqually}
          variant="secondary"
        >
          Répartir également
        </ActionButton>
      )}
      {error ? <ContentState state="error" message={error} /> : null}
      <ActionButton accessibilityHint="Crée le partage de dépense" disabled={submitting} onPress={() => void submit()}>
        {submitting ? "Création…" : "Créer le partage"}
      </ActionButton>
      {items.map((item) => (
        <ScrollView key={item.publicReference}>
          <Text style={styles.body}>
            {formatMinorAmount(item.totalAmount, item.currencyCode)} · {item.status} ·{" "}
            {item.publicReference}
          </Text>
          {item.participants.map((participant) => (
            <Text key={participant.id} style={styles.body}>
              {participant.participantRef} ·{" "}
              {formatMinorAmount(participant.amount, item.currencyCode)} · {participant.status}
            </Text>
          ))}
          {item.status === "OPEN"
            ? item.participants
                .filter(
                  (participant) => participant.status === "PENDING" && participant.userId !== null,
                )
                .map((participant) => (
                  <ActionButton
                    key={`remind-${participant.id}`}
                    accessibilityHint="Envoie une relance bornée au participant"
                    onPress={() =>
                      void remindExpenseShareParticipant(
                        session,
                        item.publicReference,
                        participant.id,
                      ).then(() => {
                        void load();
                      })
                    }
                    variant="secondary"
                  >
                    Relancer {participant.participantRef}
                  </ActionButton>
                ))
            : null}
          {item.status === "OPEN" ? (
            <>
              <ActionButton
                accessibilityHint="Clôture le partage"
                onPress={() =>
                  void transitionExpenseShare(session, item.publicReference, "close").then(load)
                }
              >
                Clôturer
              </ActionButton>
              <ActionButton
                accessibilityHint="Annule le partage"
                onPress={() =>
                  void transitionExpenseShare(session, item.publicReference, "cancel").then(load)
                }
                variant="secondary"
              >
                Annuler
              </ActionButton>
            </>
          ) : null}
        </ScrollView>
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
  participantAmount: { backgroundColor: colors.surfaceGlass, borderColor: colors.border, borderRadius: 12, borderWidth: 1, color: colors.text, flex: 1, minWidth: 96, padding: spacing.sm },
  input: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    color: colors.text,
    padding: spacing.md,
  },
});
