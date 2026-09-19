import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import {
  createScheduledTransfer,
  createTransferIdempotencyKey,
  getScheduledTransfers,
  majorAmountToMinor,
  transitionScheduledTransfer,
} from "../api/transfers";
import type { ScheduledTransfer } from "../api/transfers";
import { formatMinorAmount, getWalletContext } from "../api/wallet";
import type { ClientWalletContext } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const scheduledTheme = clientSpaceThemes.transfers;

export function ScheduledTransfersScreen({ connectionState, session }: ClientRuntime) {
  const [items, setItems] = useState<ScheduledTransfer[]>([]);
  const [handle, setHandle] = useState("");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<ScheduledTransfer["frequency"]>("ONCE");
  const [intervalDays, setIntervalDays] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [maxOccurrences, setMaxOccurrences] = useState("");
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
    const customDays = intervalDays.length === 0 ? undefined : Number(intervalDays);
    const maximum = maxOccurrences.length === 0 ? undefined : Number(maxOccurrences);
    if (
      !/^[a-z0-9_.-]{3,30}$/.test(handle.trim()) ||
      minor === null ||
      (frequency === "CUSTOM_DAYS" &&
        (customDays === undefined || !Number.isInteger(customDays) || customDays < 1)) ||
      (maximum !== undefined && (!Number.isInteger(maximum) || maximum < 1))
    ) {
      setError("Saisissez un bénéficiaire et un montant valides.");
      return;
    }
    if (endsAt.length > 0 && Number.isNaN(Date.parse(endsAt))) {
      setError("La date de fin doit être au format ISO, par exemple 2027-06-30T12:00:00Z.");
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
        frequency,
        ...(customDays === undefined ? {} : { intervalDays: customDays }),
        ...(endsAt.length === 0 ? {} : { endsAt }),
        ...(maximum === undefined ? {} : { maxOccurrences: maximum }),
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
      <GlassPanel accentColor={scheduledTheme.accent} style={styles.intro}>
        <Text accessibilityRole="header" style={styles.title}>
          Virements planifiés
        </Text>
        <Text style={styles.body}>Chaque exécution est vérifiée par Mansa avant débit.</Text>
      </GlassPanel>
      {items.map((item) => (
        <GlassPanel
          accentColor={scheduledTheme.accent}
          key={item.publicReference}
          style={styles.card}
        >
          <Text style={styles.heading}>
            {formatMinorAmount(item.amount, item.currencyCode)} · @{item.recipientHandle}
          </Text>
          <Text style={styles.body}>
            {item.frequency} · {new Date(item.nextExecutionAt).toLocaleString("fr-FR")} ·{" "}
            {item.status}
          </Text>
          {item.status === "ACTIVE" ? (
            <ActionButton
              accessibilityHint="Met en pause ce virement"
              onPress={() =>
                void transitionScheduledTransfer(session, item.publicReference, "pause").then(load)
              }
            >
              Pause
            </ActionButton>
          ) : null}
          {item.status === "PAUSED" ? (
            <ActionButton
              accessibilityHint="Reprend ce virement"
              onPress={() =>
                void transitionScheduledTransfer(session, item.publicReference, "resume").then(load)
              }
            >
              Reprendre
            </ActionButton>
          ) : null}
          {item.status !== "COMPLETED" && item.status !== "CANCELLED" ? (
            <ActionButton
              accessibilityHint="Annule ce virement"
              onPress={() =>
                void transitionScheduledTransfer(session, item.publicReference, "cancel").then(load)
              }
              variant="secondary"
            >
              Annuler
            </ActionButton>
          ) : null}
        </GlassPanel>
      ))}
      <Text style={styles.heading}>Programmer une occurrence</Text>
      <View style={styles.frequencies}>
        {(["ONCE", "WEEKLY", "MONTHLY", "CUSTOM_DAYS"] as const).map((item) => (
          <ActionButton
            key={item}
            accessibilityHint={`Choisit la fréquence ${item}`}
            onPress={() => {
              setFrequency(item);
            }}
            variant={frequency === item ? "primary" : "secondary"}
          >
            {item}
          </ActionButton>
        ))}
      </View>
      {frequency === "CUSTOM_DAYS" ? (
        <TextInput
          accessibilityLabel="Intervalle personnalisé en jours"
          keyboardType="number-pad"
          onChangeText={setIntervalDays}
          placeholder="Tous les combien de jours ?"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={intervalDays}
        />
      ) : null}
      {frequency === "ONCE" ? null : (
        <>
          <TextInput
            accessibilityLabel="Date de fin ISO facultative"
            onChangeText={setEndsAt}
            placeholder="Fin ISO facultative : 2027-06-30T12:00:00Z"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={endsAt}
          />
          <TextInput
            accessibilityLabel="Nombre maximal d’occurrences facultatif"
            keyboardType="number-pad"
            onChangeText={setMaxOccurrences}
            placeholder="Nombre maximal d’occurrences"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={maxOccurrences}
          />
        </>
      )}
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
    gap: spacing.xs,
  },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: scheduledTheme.accent,
    borderWidth: 1,
    borderRadius: radius.md,
    color: colors.text,
    padding: spacing.md,
  },
  frequencies: { gap: spacing.xs },
  intro: { gap: spacing.sm },
});
