import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { getPaymentReceipt, getPaymentsOverview } from "../api/payments";
import type { ClientPayment, ClientPaymentReceipt, PaymentsOverview } from "../api/payments";
import { formatMinorAmount } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";
import {
  getTransactionHelpReasons,
  mapPaymentTypeToTransactionKind,
  type TransactionHelpReason,
} from "../utils/transaction-experience";

type DetailView =
  | { mode: "list" }
  | { mode: "detail"; payment: ClientPayment }
  | { mode: "help"; payment: ClientPayment }
  | { mode: "reason"; payment: ClientPayment; reason: TransactionHelpReason };

export function PaymentHistoryScreen({ connectionState, session }: ClientRuntime) {
  const [overview, setOverview] = useState<PaymentsOverview | null>(null);
  const [receipt, setReceipt] = useState<ClientPaymentReceipt | null>(null);
  const [view, setView] = useState<DetailView>({ mode: "list" });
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

  const receiptByPayment = useMemo(() => {
    const map = new Map<string, ClientPaymentReceipt>();
    overview?.receipts.forEach((candidate) => {
      map.set(candidate.paymentReference, candidate);
    });
    return map;
  }, [overview]);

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
          <Text style={styles.heroAmount}>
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
        <ActionButton onPress={() => setReceipt(null)} variant="secondary">
          Retour
        </ActionButton>
      </ScrollView>
    );

  if (view.mode === "reason") {
    const paymentReceipt = receiptByPayment.get(view.payment.publicReference);
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <TransactionSummary payment={view.payment} />
        <Text accessibilityRole="header" style={styles.title}>
          {view.reason.label}
        </Text>
        <View style={styles.card}>
          <Text style={styles.body}>
            MANSA utilisera la référence de cette transaction pour garder le dossier traçable. Aucune
            action sensible n’est exécutée depuis cet écran sans contrôle serveur approprié.
          </Text>
          {view.reason.requiresEvidence ? (
            <Text style={styles.body}>
              Vous pourrez joindre un reçu, une photo ou un document lorsque le parcours de litige
              serveur sera activé.
            </Text>
          ) : null}
          {view.reason.destructive ? (
            <Text style={styles.warning}>
              Cette action peut modifier la sécurité de vos paiements. Une confirmation et une
              autorisation serveur seront obligatoires.
            </Text>
          ) : null}
          <Text style={styles.label}>Référence</Text>
          <Text selectable style={styles.body}>
            {paymentReceipt?.supportReference ?? view.payment.publicReference}
          </Text>
        </View>
        <ActionButton onPress={() => setView({ mode: "help", payment: view.payment })} variant="secondary">
          Retour aux problèmes
        </ActionButton>
      </ScrollView>
    );
  }

  if (view.mode === "help") {
    const kind = mapPaymentTypeToTransactionKind(view.payment.type);
    const reasons = getTransactionHelpReasons(kind);
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <TransactionSummary payment={view.payment} />
        <Text accessibilityRole="header" style={styles.title}>
          Obtenir de l’aide
        </Text>
        <Text style={styles.body}>Quel problème rencontrez-vous avec cette transaction ?</Text>
        <View style={styles.menuCard}>
          {reasons.map((reason) => (
            <Pressable
              accessibilityRole="button"
              key={reason.code}
              onPress={() => setView({ mode: "reason", payment: view.payment, reason })}
              style={styles.menuRow}
            >
              <Text style={[styles.menuText, reason.destructive && styles.dangerText]}>{reason.label}</Text>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ))}
        </View>
        <ActionButton onPress={() => setView({ mode: "detail", payment: view.payment })} variant="secondary">
          Retour à la transaction
        </ActionButton>
      </ScrollView>
    );
  }

  if (view.mode === "detail") {
    const paymentReceipt = receiptByPayment.get(view.payment.publicReference);
    const fee = formatMinorAmount(view.payment.feeAmount, view.payment.currencyCode);
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <TransactionSummary payment={view.payment} />
        <View style={styles.card}>
          <DetailRow label="Statut" value={view.payment.status} />
          <DetailRow label="Type" value={mapPaymentTypeToTransactionKind(view.payment.type)} />
          <DetailRow label="Frais" value={fee} />
          <DetailRow label="Référence" value={view.payment.publicReference} />
          <DetailRow
            label="Date"
            value={new Date(view.payment.completedAt ?? view.payment.createdAt).toLocaleString()}
          />
          {paymentReceipt ? <DetailRow label="Support" value={paymentReceipt.supportReference} /> : null}
        </View>
        <View style={styles.actionCard}>
          {paymentReceipt ? (
            <ActionButton disabled={loading} onPress={() => void openReceipt(paymentReceipt.id)} variant="secondary">
              Voir le reçu
            </ActionButton>
          ) : null}
          <ActionButton onPress={() => setView({ mode: "help", payment: view.payment })}>
            Besoin d’aide
          </ActionButton>
        </View>
        <View style={styles.card}>
          <Text style={styles.heading}>Gestion de cette dépense</Text>
          <Text style={styles.body}>Catégorie, note, partage de dépense et confidentialité arrivent dans les prochains lots.</Text>
        </View>
        <ActionButton onPress={() => setView({ mode: "list" })} variant="secondary">
          Retour aux paiements
        </ActionButton>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Mes paiements
      </Text>
      <ActionButton disabled={loading} onPress={() => void load()}>
        Actualiser
      </ActionButton>
      {loading ? <ContentState message="Actualisation des paiements…" state="loading" /> : null}
      {error === null ? null : <ContentState message={error} state="error" />}
      {overview === null && error !== null ? null : overview === null || overview.payments.length === 0 ? (
        <ContentState message="Aucun paiement initié depuis ce compte." state="empty" />
      ) : (
        overview.payments.map((payment) => (
          <Pressable
            accessibilityHint="Ouvre le détail de la transaction"
            accessibilityRole="button"
            key={payment.id}
            onPress={() => setView({ mode: "detail", payment })}
            style={styles.card}
          >
            <Text style={styles.heading}>{payment.description}</Text>
            <Text style={styles.amount}>{formatMinorAmount(payment.amount, payment.currencyCode)}</Text>
            <View style={styles.rowBetween}>
              <Text style={styles.body}>{payment.status}</Text>
              <Text style={styles.chevron}>›</Text>
            </View>
            <Text style={styles.body}>{new Date(payment.createdAt).toLocaleString()}</Text>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

function TransactionSummary({ payment }: { payment: ClientPayment }) {
  return (
    <View style={styles.summary}>
      <View style={styles.logoPlaceholder}>
        <Text style={styles.logoText}>{payment.description.trim().slice(0, 1).toUpperCase() || "M"}</Text>
      </View>
      <Text style={styles.heading}>{payment.description}</Text>
      <Text style={styles.heroAmount}>{formatMinorAmount(payment.amount, payment.currencyCode)}</Text>
      <Text style={styles.body}>{new Date(payment.completedAt ?? payment.createdAt).toLocaleString()}</Text>
      <Text style={styles.statusPill}>{payment.status}</Text>
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.label}>{label}</Text>
      <Text selectable style={styles.detailValue}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  label: { color: colors.textMuted, fontSize: typography.caption },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  heroAmount: { color: colors.text, fontSize: typography.title, fontWeight: "900" },
  body: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  verified: { color: colors.focus, fontSize: typography.caption, fontWeight: "700" },
  warning: { color: colors.danger, fontSize: typography.caption, fontWeight: "700", lineHeight: 20 },
  proof: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  actionCard: { gap: spacing.sm },
  summary: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.lg },
  logoPlaceholder: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: 36,
    height: 72,
    justifyContent: "center",
    width: 72,
  },
  logoText: { color: colors.primary, fontSize: typography.title, fontWeight: "900" },
  statusPill: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    color: colors.textMuted,
    fontSize: typography.caption,
    fontWeight: "700",
    overflow: "hidden",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  detailRow: { borderBottomColor: colors.border, borderBottomWidth: 1, gap: spacing.xs, paddingVertical: spacing.sm },
  detailValue: { color: colors.text, fontSize: typography.body },
  menuCard: { backgroundColor: colors.surface, borderRadius: radius.md, overflow: "hidden" },
  menuRow: {
    alignItems: "center",
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  menuText: { color: colors.text, flex: 1, fontSize: typography.body, paddingRight: spacing.md },
  dangerText: { color: colors.danger },
  chevron: { color: colors.textMuted, fontSize: typography.heading },
  rowBetween: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
});
