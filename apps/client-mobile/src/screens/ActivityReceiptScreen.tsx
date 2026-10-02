import { useState } from "react";
import { Share, ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassActionButton, GlassPanel } from "@mansa/mobile-ui";
import QRCode from "react-native-qrcode-svg";
import { formatMinorAmount } from "../api/wallet";
import { ContentState } from "../components/ContentState";
import { MansaIcon } from "../components/MansaIcon";
import { colors, radius, spacing, typography } from "../theme/tokens";
import { buildActivityReceiptShareMessage } from "../utils/activity-receipt";
import type { ActivityReceipt } from "../utils/activity-receipt";

export function ActivityReceiptScreen({
  onBack,
  receipt,
}: {
  onBack: () => void;
  receipt: ActivityReceipt;
}) {
  const [error, setError] = useState<string | null>(null);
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

  const share = async () => {
    try {
      setError(null);
      await Share.share({
        message: buildActivityReceiptShareMessage(receipt),
        title: "Reçu Mansa",
      });
    } catch {
      setError("Le partage du reçu n’a pas pu être ouvert.");
    }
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
          accessibilityHint="Ouvre les options de partage disponibles sur cet appareil"
          accessibilityLabel="Partager le reçu"
          onPress={() => {
            void share();
          }}
          shape="circle"
        >
          <MansaIcon color={colors.text} name="share" />
        </GlassActionButton>
      </View>
      {error === null ? null : <ContentState message={error} state="error" />}
      <View style={styles.receipt}>
        <Text style={styles.brand}>MANSA</Text>
        <Text style={styles.status}>{value.status}</Text>
        <Text style={styles.total}>{formatMinorAmount(value.totalAmount, value.currencyCode)}</Text>
        <Text style={styles.muted}>
          Reçu émis le {new Date(value.issuedAt).toLocaleString("fr-FR")}
        </Text>
        <ReceiptRow label="Référence du reçu" value={value.reference} selectable />
        <ReceiptRow
          label="Référence de l’opération"
          value={display.operationReference}
          selectable
        />
        <ReceiptRow label="Type" value={display.type} />
        <ReceiptRow label="Statut" value={value.status} />
        <ReceiptRow label="Montant" value={formatMinorAmount(value.amount, value.currencyCode)} />
        <ReceiptRow label="Frais" value={formatMinorAmount(value.feeAmount, value.currencyCode)} />
        {display.taxAmount === null ? null : (
          <ReceiptRow
            label="Taxe"
            value={formatMinorAmount(display.taxAmount, value.currencyCode)}
          />
        )}
        <ReceiptRow label={display.payerLabel} value={display.payerOrSender} />
        <ReceiptRow label={display.recipientLabel} value={display.recipientOrMerchant} />
        <ReceiptRow label="Vérification" value={value.verificationPayload} selectable />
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
    gap: spacing.md,
    padding: spacing.lg,
  },
  brand: {
    color: colors.primary,
    fontSize: typography.caption,
    fontWeight: "900",
    letterSpacing: 2,
  },
  status: { color: colors.focus, fontSize: typography.caption, fontWeight: "800" },
  total: { color: colors.text, fontSize: typography.title, fontWeight: "900" },
  muted: { color: colors.textMuted, fontSize: typography.caption },
  row: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    gap: spacing.xs,
    paddingTop: spacing.sm,
  },
  label: { color: colors.textMuted, fontSize: typography.caption },
  value: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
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
