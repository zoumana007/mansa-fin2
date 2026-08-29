import {
  ActionButton,
  colors,
  ContentState,
  formatMinorAmount,
  radius,
  spacing,
  typography,
} from "@mansa/mobile-ui";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { AgentRuntime } from "../api/agent-session";
import { listMerchantPaymentReceipts } from "../api/merchant-activity";
import type { MerchantPaymentReceipt } from "../api/merchant-activity";

export function ProMerchantActivityScreen({ connectionState, session }: AgentRuntime) {
  const [receipts, setReceipts] = useState<MerchantPaymentReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (connectionState !== "online" || session.merchant === undefined) return;
    setLoading(true);
    setError(null);
    try {
      setReceipts(await listMerchantPaymentReceipts(session));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Activité du commerce indisponible.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);

  useEffect(() => {
    void load();
  }, [load]);

  if (connectionState !== "online")
    return (
      <ContentState message="L’activité financière exige une connexion active." state="empty" />
    );
  if (session.merchant === undefined)
    return <ContentState message="Aucun espace Commerce autorisé." state="error" />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Activité du commerce
      </Text>
      <Text style={styles.body}>
        Encaissements QR confirmés pour {session.merchant.tradeName}. Les payeurs sont masqués.
      </Text>
      <ActionButton
        accessibilityHint="Recharge les encaissements confirmés depuis le serveur"
        disabled={loading}
        onPress={() => void load()}
        variant="secondary"
      >
        {loading ? "Actualisation…" : "Actualiser"}
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      {loading && receipts.length === 0 ? (
        <ContentState message="Chargement des encaissements…" state="loading" />
      ) : receipts.length === 0 ? (
        <ContentState message="Aucun encaissement confirmé." state="empty" />
      ) : (
        receipts.map((receipt) => (
          <View key={receipt.id} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.amount}>
                {formatMinorAmount(receipt.amount, receipt.currencyCode)}
              </Text>
              <Text style={styles.status}>{paymentStatusLabel(receipt.paymentStatus)}</Text>
            </View>
            <Text style={styles.body}>Payeur : {receipt.payerMasked}</Text>
            <Text style={styles.reference}>Paiement : {receipt.paymentReference}</Text>
            <Text style={styles.reference}>Reçu : {receipt.reference}</Text>
            <Text style={styles.reference}>{new Date(receipt.issuedAt).toLocaleString()}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

function paymentStatusLabel(status: string): string {
  return status === "COMPLETED" ? "Confirmé" : status;
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  status: { color: colors.primary, fontSize: typography.caption, fontWeight: "800" },
  reference: { color: colors.textMuted, fontSize: typography.caption },
  row: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
});
