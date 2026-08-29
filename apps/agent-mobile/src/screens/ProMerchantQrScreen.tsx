import {
  ActionButton,
  colors,
  ContentState,
  formatMinorAmount,
  radius,
  spacing,
  typography,
} from "@mansa/mobile-ui";
import { randomUUID } from "expo-crypto";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import type { AgentRuntime } from "../api/agent-session";
import { createMerchantQr, listMerchantQr } from "../api/merchant-qr";
import type { CreatedMerchantQr, MerchantQrActivity } from "../api/merchant-qr";

export function ProMerchantQrScreen({ connectionState, session }: AgentRuntime) {
  const [amount, setAmount] = useState("");
  const [transactionReference, setTransactionReference] = useState(() => `sale-${randomUUID()}`);
  const [created, setCreated] = useState<CreatedMerchantQr | null>(null);
  const [activity, setActivity] = useState<MerchantQrActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const merchant = session.merchant;
  const ready = merchant?.status === "ACTIVE" && merchant.kybStatus === "APPROVED";

  const load = useCallback(async () => {
    if (connectionState !== "online" || merchant === undefined) return;
    try {
      setActivity(await listMerchantQr(session));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Activité QR indisponible.");
    }
  }, [connectionState, merchant, session]);

  useEffect(() => {
    void load();
  }, [load]);

  if (connectionState !== "online")
    return (
      <ContentState message="La génération d’un QR exige une connexion active." state="empty" />
    );
  if (!ready)
    return <ContentState message="Un commerce actif avec KYB approuvé est requis." state="error" />;

  const create = async () => {
    if (!/^[1-9]\d*$/.test(amount) || transactionReference.trim().length < 8) {
      setError("Saisissez un montant positif et une référence de vente valide.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setCreated(
        await createMerchantQr(session, {
          amount,
          transactionReference: transactionReference.trim(),
          expirationSeconds: 120,
        }),
      );
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "QR impossible à générer.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setAmount("");
    setTransactionReference(`sale-${randomUUID()}`);
    setCreated(null);
    setError(null);
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={styles.title}>
        Encaissement QR
      </Text>
      {created === null ? (
        <>
          <Text style={styles.body}>
            Le montant est exprimé dans l’unité minimale de {merchant.currencyCode}. Le QR expire
            après deux minutes.
          </Text>
          <TextInput
            accessibilityLabel={`Montant en ${merchant.currencyCode}`}
            keyboardType="number-pad"
            onChangeText={setAmount}
            placeholder="1000"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={amount}
          />
          <TextInput
            accessibilityLabel="Référence de vente"
            autoCapitalize="none"
            onChangeText={setTransactionReference}
            style={styles.input}
            value={transactionReference}
          />
          <ActionButton
            accessibilityHint="Crée un QR signé valable deux minutes"
            disabled={loading}
            onPress={() => void create()}
          >
            {loading ? "Génération…" : "Générer le QR"}
          </ActionButton>
        </>
      ) : (
        <View style={styles.qrCard}>
          <QRCode backgroundColor="#FFFFFF" color="#071B16" size={240} value={created.qrPayload} />
          <Text style={styles.amount}>{formatMinorAmount(amount, merchant.currencyCode)}</Text>
          <Text style={styles.body}>Expire : {new Date(created.expiresAt).toLocaleString()}</Text>
          <Text selectable style={styles.reference}>
            Référence : {created.qrReference}
          </Text>
          <ActionButton
            accessibilityHint="Prépare un nouvel encaissement QR"
            onPress={reset}
            variant="secondary"
          >
            Nouveau QR
          </ActionButton>
        </View>
      )}
      {error === null ? null : <ContentState message={error} state="error" />}
      <Text accessibilityRole="header" style={styles.heading}>
        Activité QR récente
      </Text>
      {activity.length === 0 ? (
        <ContentState message="Aucun encaissement QR créé." state="empty" />
      ) : (
        activity.slice(0, 10).map((item) => (
          <View key={item.id} style={styles.card}>
            <Text style={styles.amount}>{formatMinorAmount(item.amount, item.currencyCode)}</Text>
            <Text style={styles.body}>Statut : {item.status}</Text>
            <Text style={styles.reference}>{item.transactionReference}</Text>
            {item.paymentReference === null ? null : (
              <Text style={styles.reference}>Paiement : {item.paymentReference}</Text>
            )}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  reference: { color: colors.textMuted, fontSize: typography.caption },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  qrCard: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.md,
    padding: spacing.lg,
  },
});
