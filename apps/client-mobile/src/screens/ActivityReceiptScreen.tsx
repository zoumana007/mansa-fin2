import { useEffect, useRef, useState } from "react";
import { Share, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ClientSession } from "../api/client-session";
import { GlassActionButton, GlassPanel } from "@mansa/mobile-ui";
import QRCode from "react-native-qrcode-svg";
import { formatMinorAmount } from "../api/wallet";
import { ContentState } from "../components/ContentState";
import { ActionButton } from "../components/ActionButton";
import { buildActivityReceiptShareMessage } from "../utils/activity-receipt";
import { MansaIcon } from "../components/MansaIcon";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type { ActivityReceipt } from "../utils/activity-receipt";
import { useOperationReceiptPdfShare } from "../hooks/useOperationReceiptPdfShare";

export function ActivityReceiptScreen({
  onBack,
  receipt,
  session,
}: {
  onBack: () => void;
  receipt: ActivityReceipt;
  session: ClientSession | null;
}) {
  const [fallbackError, setFallbackError] = useState<string | null>(null);
  const {
    sharing,
    error: pdfError,
    share: sharePdf,
  } = useOperationReceiptPdfShare(session, receipt.kind, receipt.value.id);
  const error = fallbackError ?? pdfError;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const value = receipt.value;
  const display =
    receipt.kind === "PAYMENT"
      ? {
          operationReference: receipt.value.paymentReference,
          payerLabel: "Payeur",
          payerOrSender: receipt.value.payerMasked,
          recipientLabel: "Commerçant",
          recipientOrMerchant: receipt.value.merchant.tradeName,
          taxAmount: null,
          type: receipt.value.paymentType,
        }
      : {
          operationReference: receipt.value.transferReference,
          payerLabel: "Expéditeur",
          payerOrSender: receipt.value.senderMasked,
          recipientLabel: "Destinataire",
          recipientOrMerchant: receipt.value.recipientMasked,
          taxAmount: receipt.value.taxAmount,
          type: "Virement Mansa",
        };

  const share = () => {
    setFallbackError(null);
    return sharePdf();
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <GlassActionButton
          accessibilityLabel="Retour au détail de l’opération"
          onPress={onBack}
          shape="circle"
        >
          <MansaIcon color={colors.text} name="chevronLeft" />
        </GlassActionButton>
        <Text accessibilityRole="header" style={styles.title}>
          Reçu
        </Text>
        <GlassActionButton
          accessibilityHint="Télécharge la copie PDF et ouvre les options d’enregistrement ou de partage"
          accessibilityLabel={
            sharing ? "Préparation du PDF" : "Enregistrer ou partager le reçu PDF"
          }
          disabled={sharing}
          onPress={() => {
            void share();
          }}
          shape="circle"
        >
          <MansaIcon color={colors.text} name="share" />
        </GlassActionButton>
      </View>
      {error === null ? null : (
        <>
          <ContentState message={error} state="error" />
          <ActionButton
            variant="secondary"
            accessibilityHint="Partage les informations du reçu sans PDF"
            onPress={() => {
              void Share.share({
                message: buildActivityReceiptShareMessage(receipt),
                title: "Reçu Mansa",
              }).catch(() => {
                if (mounted.current)
                  setFallbackError("Le partage des informations n’a pas pu être ouvert.");
              });
            }}
          >
            Partager les informations du reçu
          </ActionButton>
        </>
      )}
      <View style={styles.receipt}>
        <View style={styles.receiptHero}>
          <Text style={styles.brand}>MANSA · REÇU</Text>
          <Text style={styles.total}>{formatMinorAmount(value.totalAmount, value.currencyCode)}</Text>
          <Text style={styles.status}>{value.status}</Text>
          <Text style={styles.muted}>Émis le {new Date(value.issuedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })} · {new Date(value.issuedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</Text>
        </View>
        <Text accessibilityRole="header" style={styles.noticeTitle}>Détail du montant</Text>
        <ReceiptRow label="Montant" value={formatMinorAmount(value.amount, value.currencyCode)} />
        <ReceiptRow label="Frais" value={formatMinorAmount(value.feeAmount, value.currencyCode)} />
        {display.taxAmount === null ? null : (
          <ReceiptRow
            label="Taxe"
            value={formatMinorAmount(display.taxAmount, value.currencyCode)}
          />
        )}
        <Text accessibilityRole="header" style={styles.noticeTitle}>Opération</Text>
        <ReceiptRow label="Type" value={display.type} />
        <ReceiptRow label={display.payerLabel} value={display.payerOrSender} />
        <ReceiptRow label={display.recipientLabel} value={display.recipientOrMerchant} />
        <Text accessibilityRole="header" style={styles.noticeTitle}>Références</Text>
        <ReceiptRow label="Reçu" value={value.reference} selectable />
        <ReceiptRow label="Opération" value={display.operationReference} selectable />
      </View>
      <GlassPanel>
        <Text style={styles.noticeTitle}>Vérifier ce reçu</Text>
        <View accessibilityLabel="QR de vérification du reçu" style={styles.qrSurface}>
          <QRCode
            backgroundColor="#FFFFFF"
            color="#071B16"
            size={196}
            value={value.verificationPayload}
          />
        </View>
        <ReceiptRow label="Lien de vérification" value={value.verificationPayload} selectable />
        <Text style={styles.notice}>
          Ce QR contient uniquement le lien de vérification fourni par Mansa. Le partage utilise les
          options proposées par votre téléphone.
        </Text>
      </GlassPanel>
    </ScrollView>
  );
}

function ReceiptRow({
  label,
  selectable = false,
  value,
}: {
  label: string;
  selectable?: boolean;
  value: string;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text selectable={selectable} style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  title: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  receipt: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  brand: {
    color: colors.primary,
    fontSize: typography.caption,
    fontWeight: "900",
    letterSpacing: 2,
  },
  receiptHero: { alignItems: "center", gap: spacing.xs, paddingVertical: spacing.lg },
  status: { color: colors.focus, fontSize: typography.caption, fontWeight: "800" },
  total: { color: colors.text, fontSize: 37, fontWeight: "800", fontVariant: ["tabular-nums"], textAlign: "center" },
  muted: { color: colors.textMuted, fontSize: typography.caption },
  row: {
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  label: { color: colors.textMuted, fontSize: typography.caption },
  value: { color: colors.text, fontSize: typography.body, fontWeight: "600", flexShrink: 1, textAlign: "right" },
  noticeTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  notice: {
    color: colors.textMuted,
    fontSize: typography.caption,
    lineHeight: 20,
    marginTop: spacing.xs,
  },
  qrSurface: {
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: radius.md,
    marginTop: spacing.md,
    padding: spacing.md,
  },
});
