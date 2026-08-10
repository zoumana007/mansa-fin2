import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { getPaymentReceipt, getPaymentsOverview } from "../api/payments";
import type { ClientPaymentReceipt, PaymentsOverview } from "../api/payments";
import { formatMinorAmount } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function PaymentHistoryScreen({ connectionState, session }: ClientRuntime) {
  const [overview, setOverview] = useState<PaymentsOverview | null>(null);
  const [receipt, setReceipt] = useState<ClientPaymentReceipt | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      setOverview(await getPaymentsOverview(session));
    } catch (caught) {
      setOverview(null);
      setError(caught instanceof Error ? caught.message : "Historique impossible à charger.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);

  useEffect(() => {
    void load();
  }, [load]);

  if (session === null)
    return <ContentState message="Connectez-vous pour consulter vos paiements." state="empty" />;
  if (connectionState !== "online")
    return (
      <ContentState message="L’historique des paiements nécessite une connexion." state="empty" />
    );
  if (loading && overview === null)
    return <ContentState message="Chargement des paiements Mansa…" state="loading" />;

  const openReceipt = async (receiptId: string) => {
    setLoading(true);
    setError(null);
    try {
      setReceipt(await getPaymentReceipt(session, receiptId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Reçu impossible à charger.");
    } finally {
      setLoading(false);
    }
  };

  if (receipt !== null)
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          Reçu de paiement
        </Text>
        <View style={styles.card}>
          <Text style={styles.label}>Commerçant</Text>
          <Text style={styles.heading}>{receipt.merchant.tradeName}</Text>
          <Text style={styles.amount}>
            {formatMinorAmount(receipt.totalAmount, receipt.currencyCode)}
          </Text>
          <Text style={styles.body}>Paiement : {receipt.paymentReference}</Text>
          <Text style={styles.body}>Reçu : {receipt.supportReference}</Text>
          <Text style={styles.body}>Statut : {receipt.status}</Text>
          <Text style={styles.body}>{new Date(receipt.issuedAt).toLocaleString()}</Text>
          <Text style={styles.verified}>Référence de vérification Mansa disponible</Text>
          <Text selectable style={styles.proof}>
            {receipt.verificationPayload}
          </Text>
        </View>
        <ActionButton
          accessibilityHint="Retourne à la liste des paiements"
          onPress={() => {
            setReceipt(null);
          }}
          variant="secondary"
        >
          Retour
        </ActionButton>
      </ScrollView>
    );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Mes paiements
      </Text>
      <ActionButton
        accessibilityHint="Recharge les paiements depuis Mansa"
        disabled={loading}
        onPress={() => void load()}
      >
        Actualiser
      </ActionButton>
      {loading ? <ContentState message="Actualisation des paiements…" state="loading" /> : null}
      {error === null ? null : <ContentState message={error} state="error" />}
      {overview === null && error !== null ? null : overview === null ||
        overview.payments.length === 0 ? (
        <ContentState message="Aucun paiement initié depuis ce compte." state="empty" />
      ) : (
        overview.payments.map((payment) => {
          const paymentReceipt = overview.receipts.find(
            (candidate) => candidate.paymentReference === payment.publicReference,
          );
          return (
            <View key={payment.id} style={styles.card}>
              <Text style={styles.heading}>{payment.description}</Text>
              <Text style={styles.amount}>
                {formatMinorAmount(payment.amount, payment.currencyCode)}
              </Text>
              <Text style={styles.body}>Statut : {payment.status}</Text>
              <Text style={styles.body}>Référence : {payment.publicReference}</Text>
              <Text style={styles.body}>{new Date(payment.createdAt).toLocaleString()}</Text>
              {paymentReceipt === undefined ? null : (
                <ActionButton
                  accessibilityHint={`Ouvre le reçu ${paymentReceipt.reference}`}
                  disabled={loading}
                  onPress={() => void openReceipt(paymentReceipt.id)}
                  variant="secondary"
                >
                  Voir le reçu
                </ActionButton>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  label: { color: colors.textMuted, fontSize: typography.caption },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  verified: { color: colors.focus, fontSize: typography.caption, fontWeight: "700" },
  proof: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
});
