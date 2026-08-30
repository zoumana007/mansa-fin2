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
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { AgentRuntime } from "../api/agent-session";
import { getMerchantPaymentReceipt, listMerchantPaymentReceipts } from "../api/merchant-activity";
import type { MerchantPaymentReceipt } from "../api/merchant-activity";

export function ProMerchantActivityScreen({ connectionState, session }: AgentRuntime) {
  const [receipts, setReceipts] = useState<MerchantPaymentReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<MerchantPaymentReceipt | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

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

  const openReceipt = async (receiptId: string) => {
    setDetailLoading(true);
    setError(null);
    try {
      setSelectedReceipt(await getMerchantPaymentReceipt(session, receiptId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Détail de la transaction indisponible.");
    } finally {
      setDetailLoading(false);
    }
  };

  if (connectionState !== "online")
    return (
      <ContentState message="L’activité financière exige une connexion active." state="empty" />
    );
  if (session.merchant === undefined)
    return <ContentState message="Aucun espace Commerce autorisé." state="error" />;

  if (selectedReceipt !== null)
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          Détail de la transaction
        </Text>
        <View style={styles.card}>
          <Detail
            label="Montant"
            value={formatMinorAmount(selectedReceipt.amount, selectedReceipt.currencyCode)}
          />
          <Detail
            label="Frais"
            value={formatMinorAmount(selectedReceipt.feeAmount, selectedReceipt.currencyCode)}
          />
          <Detail
            label="Total"
            value={formatMinorAmount(selectedReceipt.totalAmount, selectedReceipt.currencyCode)}
          />
          <Detail label="Moyen" value={selectedReceipt.paymentType} />
          <Detail label="Statut" value={paymentStatusLabel(selectedReceipt.paymentStatus)} />
          <Detail label="Client" value={selectedReceipt.payerMasked} />
          <Detail label="Paiement" value={selectedReceipt.paymentReference} />
          <Detail label="Reçu" value={selectedReceipt.reference} />
          <Detail label="Référence support" value={selectedReceipt.supportReference} />
          <Detail label="Émis le" value={new Date(selectedReceipt.issuedAt).toLocaleString()} />
        </View>
        <ActionButton
          accessibilityHint="Revient à la liste des transactions du commerce"
          onPress={() => {
            setSelectedReceipt(null);
          }}
          variant="secondary"
        >
          Retour aux transactions
        </ActionButton>
      </ScrollView>
    );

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
          <Pressable
            accessibilityHint="Ouvre le détail complet de cette transaction"
            accessibilityRole="button"
            disabled={detailLoading}
            key={receipt.id}
            onPress={() => void openReceipt(receipt.id)}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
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
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.body}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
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
  detailValue: {
    color: colors.text,
    flexShrink: 1,
    fontSize: typography.body,
    fontWeight: "700",
    textAlign: "right",
  },
  row: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  pressed: { opacity: 0.75 },
});
