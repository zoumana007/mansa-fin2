import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { formatMinorAmount, getWalletSnapshot, type WalletHistoryEntry } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function WalletHistoryScreen({ connectionState, onBack, session }: ClientRuntime & { onBack: () => void }) {
  const [entries, setEntries] = useState<WalletHistoryEntry[] | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      setEntries((await getWalletSnapshot(session)).history);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Historique impossible à charger.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);
  useEffect(() => { void load(); }, [load]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    if (needle.length === 0) return entries ?? [];
    return (entries ?? []).filter((entry) =>
      [entry.label, entry.reference ?? "", entry.transaction.description, entry.transaction.businessReference ?? "", entry.amount]
        .join(" ").toLocaleLowerCase().includes(needle),
    );
  }, [entries, query]);
  if (session === null) return <ContentState message="Connectez-vous pour consulter votre historique." state="empty" />;
  if (connectionState !== "online") return <ContentState message="L’historique nécessite une connexion afin d’éviter une information périmée." state="empty" />;
  return <ScrollView contentContainerStyle={styles.container}>
    <Text accessibilityRole="header" style={styles.title}>Historique du wallet</Text>
    <TextInput accessibilityLabel="Rechercher une transaction" onChangeText={setQuery} placeholder="Référence, libellé ou montant" placeholderTextColor={colors.textMuted} style={styles.input} value={query} />
    <ActionButton accessibilityHint="Recharge l’historique depuis Mansa" disabled={loading} onPress={() => void load()}>{loading ? "Actualisation…" : "Actualiser"}</ActionButton>
    {error === null ? null : <ContentState message={error} state="error" />}
    {entries === null && loading ? <ContentState message="Chargement de l’historique…" state="loading" /> : filtered.length === 0 ? <ContentState message="Aucune transaction ne correspond à cette recherche." state="empty" /> : filtered.map((entry) => <View key={entry.id} style={styles.card}>
      <Text style={styles.heading}>{entry.transaction.description || entry.label}</Text>
      <Text style={entry.direction === "CREDIT" ? styles.credit : styles.debit}>{entry.direction === "CREDIT" ? "+" : "−"}{formatMinorAmount(entry.amount, entry.currencyCode)}</Text>
      <Text style={styles.body}>{new Date(entry.transaction.effectiveAt).toLocaleString()}</Text>
      <Text selectable style={styles.body}>Référence : {entry.reference ?? entry.transaction.businessReference ?? "Non disponible"}</Text>
    </View>)}
    <ActionButton accessibilityHint="Revient à l’accueil Mansa" onPress={onBack} variant="secondary">Retour à l’accueil</ActionButton>
  </ScrollView>;
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg }, title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  input: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.md, borderWidth: 1, color: colors.text, padding: spacing.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, gap: spacing.sm, padding: spacing.lg }, heading: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 }, credit: { color: colors.focus, fontSize: typography.heading, fontWeight: "800" }, debit: { color: colors.danger, fontSize: typography.heading, fontWeight: "800" },
});
