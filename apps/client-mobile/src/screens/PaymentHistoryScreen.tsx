import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import { getPaymentReceipt, getPaymentsOverview } from "../api/payments";
import type { ClientPayment, ClientPaymentReceipt, PaymentsOverview } from "../api/payments";
import { formatMinorAmount } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { OperationReceiptPdfButton } from "../components/OperationReceiptPdfButton";
import { SupportScreen } from "./SupportScreen";
import { buildTransactionSupportDraft } from "../utils/transaction-support";
import type { TransactionSupportDraft } from "../utils/transaction-support";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import { canonicalMansaClientVisualDirection as visual } from "../theme/canonical-visual-direction";
import {
  buildTransactionDetail,
  canOfferMerchantBlocking,
  getHelpReasons,
  type TransactionHelpReason,
} from "../utils/transaction-experience";

interface SelectedTransaction {
  payment: ClientPayment;
  receipt: ClientPaymentReceipt | null;
}
const paymentHistoryTheme = clientSpaceThemes.home;

export function PaymentHistoryScreen({ connectionState, session }: ClientRuntime) {
  const [overview, setOverview] = useState<PaymentsOverview | null>(null);
  const [selected, setSelected] = useState<SelectedTransaction | null>(null);
  const [helpReason, setHelpReason] = useState<TransactionHelpReason | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [supportDraft, setSupportDraft] = useState<TransactionSupportDraft | null>(null);
  const [query, setQuery] = useState("");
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

  const filteredPayments = useMemo(() => {
    if (overview === null) return [];
    const normalized = query.trim().toLowerCase();
    if (normalized.length === 0) return overview.payments;
    return overview.payments.filter((payment) =>
      [payment.description, payment.publicReference, payment.status, payment.type]
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [overview, query]);

  if (supportDraft !== null) {
    return (
      <SupportScreen
        connectionState={connectionState}
        session={session}
        initialDraft={supportDraft}
        backLabel="Retour à la transaction"
        onBack={() => {
          setSupportDraft(null);
          setHelpOpen(false);
        }}
      />
    );
  }

  if (session === null)
    return <ContentState message="Connectez-vous pour consulter vos paiements." state="empty" />;
  if (connectionState !== "online")
    return (
      <ContentState message="L’historique des paiements nécessite une connexion." state="empty" />
    );
  if (loading && overview === null)
    return <ContentState message="Chargement des paiements Mansa…" state="loading" />;

  const openTransaction = async (payment: ClientPayment) => {
    const knownReceipt = overview?.receipts.find(
      (candidate) => candidate.paymentReference === payment.publicReference,
    );
    setSelected({ payment, receipt: knownReceipt ?? null });
    setHelpOpen(false);
    setHelpReason(null);

    if (knownReceipt === undefined) return;
    setLoading(true);
    setError(null);
    try {
      const receipt = await getPaymentReceipt(session, knownReceipt.id);
      setSelected((current) =>
        current?.payment.id === payment.id ? { payment: current.payment, receipt } : current,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Reçu impossible à charger.");
    } finally {
      setLoading(false);
    }
  };

  if (selected !== null) {
    const detail = buildTransactionDetail(selected.payment, selected.receipt ?? undefined);
    const reasons = getHelpReasons(detail.kind).filter(
      (reason) => !reason.canBlockMerchant || canOfferMerchantBlocking(detail.kind),
    );

    if (helpOpen) {
      return (
        <ScrollView contentContainerStyle={styles.container}>
          <Text accessibilityRole="header" style={styles.title}>
            Besoin d’aide ?
          </Text>
          <GlassPanel accentColor={paymentHistoryTheme.accent} style={styles.summaryCard}>
            <Text style={styles.label}>{detail.paymentMethod}</Text>
            <Text style={styles.heading}>{detail.title}</Text>
            <Text style={styles.amount}>
              {formatMinorAmount(detail.amount, detail.currencyCode)}
            </Text>
            <Text style={styles.body}>{new Date(detail.date).toLocaleString()}</Text>
            <Text style={styles.body}>Référence : {detail.reference}</Text>
          </GlassPanel>

          {helpReason === null ? (
            <>
              <Text style={styles.sectionTitle}>Quel est le problème ?</Text>
              <Text style={styles.body}>
                Les choix ci-dessous sont liés à cette transaction. L’aide générale reste disponible
                en dernier recours.
              </Text>
              {reasons.map((reason) => (
                <GlassPanel
                  accentColor={paymentHistoryTheme.accent}
                  key={reason.code}
                  style={styles.card}
                >
                  <Text style={styles.heading}>{reason.label}</Text>
                  <Text style={styles.body}>{reason.description}</Text>
                  <Text style={styles.code}>Code : {reason.code}</Text>
                  <ActionButton
                    accessibilityHint={`Ouvre le parcours ${reason.label}`}
                    onPress={() => {
                      setHelpReason(reason);
                    }}
                    variant="secondary"
                  >
                    Continuer
                  </ActionButton>
                </GlassPanel>
              ))}
            </>
          ) : (
            <GlassPanel accentColor={paymentHistoryTheme.accent} style={styles.card}>
              <Text style={styles.label}>Motif sélectionné</Text>
              <Text style={styles.heading}>{helpReason.label}</Text>
              <Text style={styles.body}>{helpReason.description}</Text>
              <Text style={styles.code}>Code auditable : {helpReason.code}</Text>
              <Text style={styles.body}>Niveau : {helpReason.severity}</Text>
              <Text style={styles.sectionTitle}>Pièces utiles</Text>
              {helpReason.evidence.length === 0 ? (
                <Text style={styles.body}>Aucune pièce obligatoire pour commencer.</Text>
              ) : (
                helpReason.evidence.map((evidence) => (
                  <Text key={evidence} style={styles.body}>
                    •{" "}
                    {evidence === "RECEIPT" ? "Reçu" : evidence === "PHOTO" ? "Photo" : "Document"}
                  </Text>
                ))
              )}
              <View style={styles.notice}>
                <Text style={styles.noticeTitle}>Escalade sécurisée</Text>
                <Text style={styles.body}>
                  Vous pouvez préparer une demande avec cette référence et ce motif. Elle sera
                  envoyée uniquement après votre confirmation. Les pièces jointes, remboursements et
                  blocages ne sont pas disponibles dans ce formulaire.
                </Text>
              </View>
              <ActionButton
                accessibilityHint="Préremplit une demande de support sans l’envoyer"
                onPress={() => {
                  setSupportDraft(buildTransactionSupportDraft(detail, helpReason));
                }}
              >
                Contacter le support pour ce paiement
              </ActionButton>
              {helpReason.canBlockMerchant ? (
                <Text style={styles.warning}>
                  Le blocage commerçant ne sera proposé qu’après confirmation de sa disponibilité et
                  de son autorisation côté serveur.
                </Text>
              ) : null}
              <ActionButton
                accessibilityHint="Revient à la liste des motifs d’aide"
                onPress={() => {
                  setHelpReason(null);
                }}
                variant="secondary"
              >
                Changer de motif
              </ActionButton>
            </GlassPanel>
          )}

          <ActionButton
            accessibilityHint="Ferme l’aide et revient au détail de la transaction"
            onPress={() => {
              setHelpOpen(false);
              setHelpReason(null);
            }}
            variant="secondary"
          >
            Retour à la transaction
          </ActionButton>
        </ScrollView>
      );
    }

    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          Détail de la transaction
        </Text>
        {error === null ? null : <ContentState message={error} state="error" />}
        <GlassPanel accentColor={paymentHistoryTheme.accent} style={styles.heroCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{detail.title.slice(0, 1).toUpperCase()}</Text>
          </View>
          <Text style={styles.heading}>{detail.title}</Text>
          <Text style={styles.amountLarge}>
            {formatMinorAmount(detail.amount, detail.currencyCode)}
          </Text>
          <Text style={styles.status}>{detail.status}</Text>
          <Text style={styles.body}>{new Date(detail.date).toLocaleString()}</Text>
        </GlassPanel>

        <GlassPanel accentColor={paymentHistoryTheme.accent} style={styles.card}>
          <Text style={styles.sectionTitle}>Paiement</Text>
          <DetailRow label="Méthode" value={detail.paymentMethod} />
          <DetailRow label="Référence" value={detail.reference} selectable />
          <DetailRow
            label="Frais"
            value={formatMinorAmount(detail.feeAmount, detail.currencyCode)}
          />
          {detail.payerMasked === null ? null : (
            <DetailRow label="Compte / moyen" value={detail.payerMasked} />
          )}
          {detail.countryCode === null ? null : (
            <DetailRow label="Pays" value={detail.countryCode} />
          )}
          {detail.merchantReference === null ? null : (
            <DetailRow label="Réf. commerçant" value={detail.merchantReference} selectable />
          )}
          {detail.supportReference === null ? null : (
            <DetailRow label="Réf. assistance" value={detail.supportReference} selectable />
          )}
        </GlassPanel>

        <GlassPanel accentColor={paymentHistoryTheme.accent} style={styles.card}>
          <Text style={styles.sectionTitle}>Suivi</Text>
          {detail.lifecycle.map((event) => (
            <View key={`${event.label}-${event.at}`} style={styles.timelineRow}>
              <View style={styles.timelineDot} />
              <View style={styles.flex}>
                <Text style={styles.headingSmall}>{event.label}</Text>
                <Text style={styles.body}>{new Date(event.at).toLocaleString()}</Text>
              </View>
            </View>
          ))}
          {detail.flags.length === 0 ? null : (
            <View style={styles.notice}>
              <Text style={styles.noticeTitle}>À vérifier</Text>
              {detail.flags.map((flag) => (
                <Text key={flag} style={styles.body}>
                  • {flag.replaceAll("_", " ")}
                </Text>
              ))}
            </View>
          )}
        </GlassPanel>

        {selected.receipt === null ? null : (
          <GlassPanel accentColor={paymentHistoryTheme.accent} style={styles.card}>
            <Text style={styles.sectionTitle}>Reçu MANSA</Text>
            <DetailRow label="Reçu" value={selected.receipt.reference} selectable />
            <DetailRow label="Statut" value={selected.receipt.status} />
            <DetailRow
              label="Total"
              value={formatMinorAmount(selected.receipt.totalAmount, selected.receipt.currencyCode)}
            />
            <Text style={styles.verified}>Preuve de vérification disponible</Text>
            <Text selectable style={styles.proof}>
              {selected.receipt.verificationPayload}
            </Text>
            {selected.receipt.status === "ISSUED" ? (
              <OperationReceiptPdfButton
                key={selected.receipt.id}
                session={session}
                kind="PAYMENT"
                receiptId={selected.receipt.id}
              />
            ) : null}
          </GlassPanel>
        )}

        <GlassPanel accentColor={paymentHistoryTheme.accent} style={styles.card}>
          <Text style={styles.sectionTitle}>Gérer</Text>
          <Text style={styles.body}>
            Catégorie, notes, pièces jointes, partage de dépense, tags, confidentialité, favoris,
            récurrence et analyses seront branchés sur des endpoints dédiés sans modifier les
            protections de paiement existantes.
          </Text>
          <ActionButton
            accessibilityHint="Ouvre l’aide contextuelle pour cette transaction"
            onPress={() => {
              setHelpOpen(true);
            }}
          >
            Obtenir de l’aide
          </ActionButton>
        </GlassPanel>

        <ActionButton
          accessibilityHint="Retourne à la liste des paiements"
          onPress={() => {
            setSelected(null);
            setHelpReason(null);
            setHelpOpen(false);
          }}
          variant="secondary"
        >
          Retour
        </ActionButton>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={styles.title}>
        Mes paiements
      </Text>
      <TextInput
        accessibilityLabel="Rechercher dans les transactions"
        autoCapitalize="none"
        onChangeText={setQuery}
        placeholder="Rechercher commerçant, référence, statut…"
        placeholderTextColor={colors.textMuted}
        style={styles.search}
        value={query}
      />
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
        filteredPayments.length === 0 ? (
        <ContentState
          message={
            query.trim().length > 0
              ? "Aucune transaction ne correspond à la recherche."
              : "Aucun paiement initié depuis ce compte."
          }
          state="empty"
        />
      ) : (
        filteredPayments.map((payment) => {
          const paymentReceipt = overview.receipts.find(
            (candidate) => candidate.paymentReference === payment.publicReference,
          );
          const detail = buildTransactionDetail(payment, paymentReceipt);
          return (
            <MotionPressable
              accessibilityRole="button"
              accessibilityHint="Ouvre le détail du paiement"
              disabled={loading}
              key={payment.id}
              onPress={() => void openTransaction(payment)}
              style={styles.paymentRow}
            >
              <View style={styles.listHeader}>
                <View style={styles.miniAvatar}>
                  <Text style={styles.miniAvatarText}>
                    {detail.title.slice(0, 1).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.heading}>{detail.title}</Text>
                  <Text style={styles.body}>
                    {detail.paymentMethod} ·{" "}
                    {new Date(detail.date).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </Text>
                </View>
                <Text style={styles.amount}>
                  {formatMinorAmount(payment.amount, payment.currencyCode)}
                </Text>
              </View>
              <Text style={styles.body}>Statut : {payment.status}</Text>
              <Text style={styles.body}>Référence : {payment.publicReference}</Text>
            </MotionPressable>
          );
        })
      )}
    </ScrollView>
  );
}

function DetailRow({
  label,
  value,
  selectable = false,
}: {
  label: string;
  value: string;
  selectable?: boolean;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.label}>{label}</Text>
      <Text selectable={selectable} style={styles.detailValue}>
        {value}
      </Text>
    </View>
  );
}

const f = visual.foundations;
const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  flex: { flex: 1 },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  headingSmall: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
  label: { color: colors.textMuted, fontSize: typography.caption },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  amountLarge: { color: colors.text, fontSize: typography.title, fontWeight: "900" },
  body: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  code: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  status: { color: colors.focus, fontSize: typography.caption, fontWeight: "800" },
  verified: { color: colors.focus, fontSize: typography.caption, fontWeight: "700" },
  warning: { color: colors.text, fontSize: typography.caption, fontWeight: "700", lineHeight: 20 },
  proof: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  card: {
    gap: spacing.sm,
  },
  paymentRow: {
    borderBottomColor: f.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
    minHeight: 44,
    paddingVertical: spacing.sm,
  },
  heroCard: { alignItems: "center" },
  summaryCard: { alignItems: "flex-start" },
  avatar: {
    alignItems: "center",
    backgroundColor: paymentHistoryTheme.glow,
    borderColor: paymentHistoryTheme.accent,
    borderWidth: 1,
    borderRadius: 36,
    height: 72,
    justifyContent: "center",
    width: 72,
  },
  avatarText: { color: colors.text, fontSize: typography.title, fontWeight: "900" },
  miniAvatar: {
    alignItems: "center",
    backgroundColor: f.raisedSurface,
    borderRadius: 22,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  miniAvatarText: { color: colors.text, fontSize: typography.heading, fontWeight: "900" },
  listHeader: { alignItems: "center", flexDirection: "row", gap: spacing.md },
  detailRow: {
    alignItems: "flex-start",
    borderBottomColor: colors.background,
    borderBottomWidth: 1,
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  detailValue: { color: colors.text, fontSize: typography.caption, fontWeight: "700" },
  timelineRow: { alignItems: "flex-start", flexDirection: "row", gap: spacing.md },
  timelineDot: {
    backgroundColor: paymentHistoryTheme.accent,
    borderRadius: 6,
    height: 12,
    marginTop: 4,
    width: 12,
  },
  notice: {
    backgroundColor: paymentHistoryTheme.glow,
    borderColor: paymentHistoryTheme.accent,
    borderWidth: 1,
    borderRadius: radius.md,
    gap: spacing.xs,
    padding: spacing.md,
  },
  noticeTitle: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
  search: {
    backgroundColor: f.surface,
    borderColor: f.border,
    borderWidth: 1,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: typography.caption,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
});
