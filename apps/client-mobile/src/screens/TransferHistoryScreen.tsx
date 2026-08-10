import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { getClientTransfers, transferStatusLabel } from "../api/transfers";
import type { ClientTransfer } from "../api/transfers";
import { formatMinorAmount } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function TransferHistoryScreen({ connectionState, session }: ClientRuntime) {
  const [transfers, setTransfers] = useState<ClientTransfer[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      setTransfers(await getClientTransfers(session));
    } catch (caught) {
      setTransfers(null);
      setError(caught instanceof Error ? caught.message : "Transferts impossibles à charger.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);

  useEffect(() => {
    void load();
  }, [load]);

  if (session === null)
    return <ContentState message="Connectez-vous pour consulter vos transferts." state="empty" />;
  if (connectionState !== "online")
    return <ContentState message="Les transferts nécessitent une connexion." state="empty" />;
  if (loading && transfers === null)
    return <ContentState message="Chargement des transferts Mansa…" state="loading" />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Transferts envoyés
      </Text>
      <Text style={styles.notice}>
        Cet historique présente uniquement les transferts initiés depuis votre compte.
      </Text>
      <ActionButton
        accessibilityHint="Recharge les transferts depuis Mansa"
        disabled={loading}
        onPress={() => void load()}
      >
        Actualiser
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      {transfers === null && error !== null ? null : transfers === null ||
        transfers.length === 0 ? (
        <ContentState message="Aucun transfert envoyé depuis ce compte." state="empty" />
      ) : (
        transfers.map((transfer) => (
          <View key={transfer.id} style={styles.card}>
            <Text style={styles.label}>Destinataire</Text>
            <Text selectable style={styles.heading}>
              {transfer.recipientHandle}
            </Text>
            <Text style={styles.amount}>
              {formatMinorAmount(transfer.amount, transfer.currencyCode)}
            </Text>
            <Text style={styles.body}>Statut : {transferStatusLabel(transfer.status)}</Text>
            {transfer.message === null ? null : <Text style={styles.body}>{transfer.message}</Text>}
            <Text selectable style={styles.body}>
              Référence : {transfer.publicReference}
            </Text>
            <Text style={styles.body}>{new Date(transfer.createdAt).toLocaleString()}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  notice: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  label: { color: colors.textMuted, fontSize: typography.caption },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
});
