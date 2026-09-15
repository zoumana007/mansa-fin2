import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { formatMinorAmount, getWalletSnapshot } from "../api/wallet";
import type { WalletSnapshot } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { GlassPanel } from "@mansa/mobile-ui";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function ActivityScreen({
  connectionState,
  onBack,
  session,
}: ClientRuntime & { onBack: () => void }) {
  const [snapshot, setSnapshot] = useState<WalletSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (session === null || connectionState !== "online") return;
    void getWalletSnapshot(session)
      .then((value) => {
        setSnapshot(value);
      })
      .catch(() => {
        setError("Activité indisponible.");
      });
  }, [connectionState, session]);
  if (session === null || connectionState !== "online")
    return <ContentState message="L’activité complète nécessite une connexion." state="empty" />;
  if (snapshot === null)
    return (
      <ContentState
        message={error ?? "Chargement de l’activité…"}
        state={error === null ? "loading" : "error"}
      />
    );
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ActionButton accessibilityHint="Retourne à l’accueil" onPress={onBack} variant="secondary">
        Retour
      </ActionButton>
      <Text accessibilityRole="header" style={styles.title}>
        Activité
      </Text>
      <GlassPanel>
        <Text style={styles.summaryLabel}>Solde comptable actuel</Text>
        <Text style={styles.summaryValue}>
          {formatMinorAmount(snapshot.balance.accountingBalance, snapshot.balance.currencyCode)}
        </Text>
        <Text style={styles.meta}>
          {snapshot.history.length === 0
            ? "Aucune opération comptabilisée"
            : `${String(snapshot.history.length)} opération${snapshot.history.length > 1 ? "s" : ""} récente${snapshot.history.length > 1 ? "s" : ""}`}
        </Text>
      </GlassPanel>
      {snapshot.history.length === 0 ? (
        <ContentState message="Votre activité apparaîtra ici après votre première opération." state="empty" />
      ) : null}
      {snapshot.history.map((entry) => (
        <View key={entry.id} style={styles.card}>
          <Text style={styles.label}>{entry.transaction.description || entry.label}</Text>
          <Text style={entry.direction === "CREDIT" ? styles.credit : styles.debit}>
            {entry.direction === "CREDIT" ? "+" : "−"}
            {formatMinorAmount(entry.amount, entry.currencyCode)}
          </Text>
          <Text style={styles.meta}>
            {new Date(entry.transaction.effectiveAt).toLocaleString("fr-FR")}
          </Text>
          <Text style={styles.meta}>Statut : comptabilisé</Text>
          {entry.transaction.businessReference === null ? null : (
            <Text selectable style={styles.meta}>
              Référence : {entry.transaction.businessReference}
            </Text>
          )}
          <Text style={styles.meta}>
            Avant : {formatMinorAmount(entry.accountingBalanceBefore ?? "0", entry.currencyCode)}
          </Text>
          <Text style={styles.meta}>
            Après : {formatMinorAmount(entry.accountingBalanceAfter ?? "0", entry.currencyCode)}
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  container: { gap: spacing.md, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.xs,
    padding: spacing.md,
  },
  label: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  meta: { color: colors.textMuted, fontSize: typography.caption },
  credit: { color: colors.focus, fontWeight: "800" },
  debit: { color: colors.danger, fontWeight: "800" },
  summaryLabel: { color: colors.textMuted, fontSize: typography.caption },
  summaryValue: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
});
