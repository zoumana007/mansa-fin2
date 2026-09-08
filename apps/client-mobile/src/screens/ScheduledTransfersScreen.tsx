import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import {
  createScheduledTransfer,
  createTransferIdempotencyKey,
  getScheduledTransfers,
  majorAmountToMinor,
} from "../api/transfers";
import type { ScheduledTransfer } from "../api/transfers";
import { formatMinorAmount, getWalletContext } from "../api/wallet";
import type { ClientWalletContext } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, spacing, typography } from "../theme/tokens";

export function ScheduledTransfersScreen({ connectionState, session }: ClientRuntime) {
  const [items, setItems] = useState<ScheduledTransfer[]>([]);
  const [handle, setHandle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<string | null>(null);
  const [wallet, setWallet] = useState<ClientWalletContext | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    try {
      const [transfers, wallet] = await Promise.all([
        getScheduledTransfers(session),
        getWalletContext(session),
      ]);
      setItems(transfers);
      setCurrency(wallet.currencyCode);
      setWallet(wallet);
    } catch {
      setError("Les virements planifiés sont indisponibles.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);
  useEffect(() => {
    void load();
  }, [load]);
  if (session === null || connectionState !== "online")
    return (
      <ContentState state="empty" message="Connectez-vous pour gérer les virements planifiés." />
    );
  const submit = async () => {
    if (currency === null || wallet === null) {
      setError("Le contexte du wallet n’est pas disponible.");
      return;
    }
    const minor = majorAmountToMinor(amount, currency);
    if (!/^[a-z0-9_.-]{3,30}$/.test(handle.trim()) || minor === null) {
      setError("Saisissez un bénéficiaire et un montant valides.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await createScheduledTransfer(session, {
        senderWalletId: session.payerWalletId,
        recipientHandle: handle.trim().toLowerCase(),
        amount: minor,
        currencyCode: currency,
        countryCode: wallet.countryCode,
        environment: wallet.environment,
        idempotencyKey: createTransferIdempotencyKey(),
        frequency: "ONCE",
        firstExecutionAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });
      setHandle("");
      setAmount("");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création impossible.");
    } finally {
      setLoading(false);
    }
  };
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Virements planifiés
      </Text>
      <Text style={styles.body}>Chaque exécution est vérifiée par Mansa avant débit.</Text>
      {items.map((item) => (
        <View key={item.publicReference} style={styles.card}>
          <Text style={styles.heading}>
            {formatMinorAmount(item.amount, item.currencyCode)} · @{item.recipientHandle}
          </Text>
          <Text style={styles.body}>
            {item.frequency} · {new Date(item.nextExecutionAt).toLocaleString("fr-FR")} ·{" "}
            {item.status}
          </Text>
        </View>
      ))}
      <Text style={styles.heading}>Programmer pour demain</Text>
      <TextInput
        accessibilityLabel="Bénéficiaire du virement planifié"
        autoCapitalize="none"
        onChangeText={setHandle}
        placeholder="identifiant Mansa"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={handle}
      />
      <TextInput
        accessibilityLabel="Montant du virement planifié"
        keyboardType="decimal-pad"
        onChangeText={setAmount}
        placeholder={`Montant ${currency ?? ""}`}
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={amount}
      />
      {error === null ? null : <ContentState state="error" message={error} />}
      <ActionButton
        accessibilityHint="Programme ce virement pour demain"
        disabled={loading}
        onPress={() => void submit()}
      >
        Programmer
      </ActionButton>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  container: { gap: spacing.md, padding: spacing.md },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.body },
  card: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    gap: spacing.xs,
    padding: spacing.md,
  },
  input: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    color: colors.text,
    padding: spacing.md,
  },
});
