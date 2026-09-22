import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import {
  createExpenseShare,
  listExpenseShares,
  remindExpenseShareParticipant,
  transitionExpenseShare,
  type ExpenseShare,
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

export function ExpenseShareScreen({
  session,
  connectionState,
  onSourceShared,
  sourceEntry,
}: ClientRuntime & {
  onSourceShared?: () => void;
  sourceEntry: WalletHistoryEntry | null;
}) {
  const [items, setItems] = useState<ExpenseShare[]>([]);
  const [total, setTotal] = useState("");
  const [participants, setParticipants] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [currency, setCurrency] = useState("XOF");
  const [mansaContacts, setMansaContacts] = useState<MansaPhoneContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [splitMode, setSplitMode] = useState<"CUSTOM" | "EQUAL" | "PERCENTAGE">("CUSTOM");
  const load = useCallback(async () => {
    if (!session || connectionState !== "online") return;
    try {
      const [shares, wallet] = await Promise.all([
        listExpenseShares(session),
        getWalletContext(session),
      ]);
      setItems(shares);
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
  if (!session || connectionState !== "online")
    return <ContentState state="empty" message="Connectez-vous pour partager une dépense." />;
  const submit = async () => {
    let entries = participants
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => {
        const [participantRef, amount] = value.split(":");
        return { participantRef: participantRef?.trim() ?? "", amount: amount?.trim() ?? "" };
      });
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
      setError("Format attendu : total puis participant:montant, séparés par des virgules.");
      return;
    }
    const allocated = entries.reduce((sum, item) => sum + BigInt(item.amount), 0n);
    if (allocated > BigInt(total)) {
      setError("Les parts saisies dépassent le montant de la dépense.");
      return;
    }
    try {
      const wallet = await getWalletContext(session);
      await createExpenseShare(session, {
        totalAmount: total,
        currencyCode: currency,
        countryCode: wallet.countryCode,
        environment: wallet.environment,
        ...(sourceEntry === null ? {} : { sourceTransactionId: sourceEntry.transaction.id }),
        participants: entries,
      });
      setTotal("");
      setParticipants("");
      if (sourceEntry !== null) onSourceShared?.();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Création impossible.");
    }
  };
  const splitEqually = () => {
    const participantRefs = participants
      .split(",")
      .map((value) => value.split(":")[0]?.trim().toLowerCase() ?? "")
      .filter(Boolean);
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
      setParticipants(
        result.allocations
          .map((allocation) => `${allocation.participantId}:${allocation.amountMinor.toString()}`)
          .join(", "),
      );
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Répartition impossible.");
    }
  };
  const allocatedMinor = (() => {
    if (!/^\d+$/.test(total)) return null;
    if (splitMode === "PERCENTAGE") {
      const percentages = Object.fromEntries(
        participants.split(",").map((value) => {
          const [id, raw] = value.split(":");
          return [id?.trim() ?? "", Number(raw?.trim() ?? "")];
        }),
      );
      try {
        return computePercentageAllocation(
          BigInt(total),
          participants
            .split(",")
            .filter(Boolean)
            .map((value) => ({
              id: value.split(":")[0]?.trim() ?? "",
              displayName: value.split(":")[0]?.trim() ?? "",
              isMansaUser: true,
            })),
          percentages,
        );
      } catch {
        return null;
      }
    }
    return participants.split(",").reduce((sum, value) => {
      const amount = value.split(":")[1]?.trim() ?? "";
      return /^\d+$/.test(amount) ? sum + BigInt(amount) : sum;
    }, 0n);
  })();
  const remainingPercentage = (() => {
    if (splitMode !== "PERCENTAGE") return null;
    const percentages = participants
      .split(",")
      .filter(Boolean)
      .map((value) => {
        const [id, raw] = value.split(":");
        if (!id || !raw) return 0;
        const parsed = Number(raw.trim());
        return Number.isFinite(parsed) ? parsed : 0;
      })
      .filter((value) => value >= 0);
    if (percentages.length === 0) return null;
    const used = percentages.reduce((sum, value) => sum + value, 0);
    return Math.max(0, 100 - used);
  })();
  const remainingMinor = allocatedMinor === null ? null : BigInt(total) - allocatedMinor;
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Partager une dépense</Text>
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
      <TextInput
        accessibilityLabel="Participants et montants"
        onChangeText={setParticipants}
        placeholder={
          splitMode === "PERCENTAGE"
            ? "identifiant:pourcentage, identifiant:pourcentage"
            : "identifiant:montant, identifiant:montant"
        }
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={participants}
      />
      <View style={styles.modeRow}>
        <ActionButton
          accessibilityHint="Répartissez librement les montants"
          onPress={() => {
            setSplitMode("CUSTOM");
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
            setSplitMode("PERCENTAGE");
            setParticipants("");
          }}
          variant="secondary"
        >
          Pourcentage
        </ActionButton>
      </View>
      {splitMode === "PERCENTAGE" && remainingPercentage !== null ? (
        <GlassPanel>
          <Text style={styles.sourceLabel}>Reste à répartir</Text>
          <Text style={styles.sourceAmount}>{remainingPercentage.toFixed(0)}%</Text>
          <Text style={styles.body}>
            Il reste {remainingPercentage.toFixed(0)} % du montant total à attribuer.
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
                setParticipants((current) =>
                  current.includes(`${contact.mansaIdentifier}:`)
                    ? current
                    : `${current}${current.length === 0 ? "" : ", "}${contact.mansaIdentifier}:`,
                );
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
      <ActionButton accessibilityHint="Crée le partage de dépense" onPress={() => void submit()}>
        Créer le partage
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
                      ).then(load)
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
  input: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    color: colors.text,
    padding: spacing.md,
  },
});
