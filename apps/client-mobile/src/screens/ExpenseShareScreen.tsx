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
    const entries = participants
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => {
        const [participantRef, amount] = value.split(":");
        return { participantRef: participantRef?.trim() ?? "", amount: amount?.trim() ?? "" };
      });
    if (
      !/^\d+$/.test(total) ||
      entries.some((item) => item.participantRef.length < 1 || !/^\d+$/.test(item.amount))
    ) {
      setError("Format attendu : total puis participant:montant, séparés par des virgules.");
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
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Partager une dépense</Text>
      {sourceEntry === null ? (
        <Text style={styles.body}>Exemple : ali:2000, awa:3000</Text>
      ) : (
        <GlassPanel>
          <View style={styles.sourceSummary}>
            <Text style={styles.sourceLabel}>Dépense sélectionnée</Text>
            <Text style={styles.sourceTitle}>{sourceEntry.transaction.description || sourceEntry.label}</Text>
            <Text style={styles.sourceAmount}>
              {formatMinorAmount(sourceEntry.amount, sourceEntry.currencyCode)}
            </Text>
            <Text style={styles.body}>Le montant et la devise sont verrouillés pour cette dépense.</Text>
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
        placeholder="identifiant:montant, identifiant:montant"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={participants}
      />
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
              {participant.participantRef} · {formatMinorAmount(participant.amount, item.currencyCode)} · {participant.status}
            </Text>
          ))}
          {item.status === "OPEN"
            ? item.participants
                .filter((participant) => participant.status === "PENDING" && participant.userId !== null)
                .map((participant) => (
                  <ActionButton
                    key={`remind-${participant.id}`}
                    accessibilityHint="Envoie une relance bornée au participant"
                    onPress={() =>
                      void remindExpenseShareParticipant(session, item.publicReference, participant.id).then(load)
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
  input: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    color: colors.text,
    padding: spacing.md,
  },
});
