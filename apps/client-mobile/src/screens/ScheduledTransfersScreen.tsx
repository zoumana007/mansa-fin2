import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import {
  createScheduledTransfer,
  createTransferIdempotencyKey,
  getScheduledTransfers,
  majorAmountToMinor,
  transitionScheduledTransfer,
} from "../api/transfers";
import type { ScheduledTransfer } from "../api/transfers";
import { buildScheduledTiming, scheduledFrequencyLabels } from "../api/scheduled-transfer-form";
import { formatMinorAmount, getWalletContext } from "../api/wallet";
import type { ClientWalletContext } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const scheduledTheme = clientSpaceThemes.transfers;
const statusLabels: Record<string, string> = {
  ACTIVE: "Actif",
  PAUSED: "En pause",
  CANCELLED: "Annulé",
  COMPLETED: "Terminé",
  FAILED: "En échec",
};

export function ScheduledTransfersScreen(props: ClientRuntime) {
  return (
    <ScheduledTransferJourney
      key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function ScheduledTransferJourney({ connectionState, session }: ClientRuntime) {
  const [items, setItems] = useState<ScheduledTransfer[]>([]);
  const [handle, setHandle] = useState("");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<ScheduledTransfer["frequency"]>("ONCE");
  const [intervalDays, setIntervalDays] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [maxOccurrences, setMaxOccurrences] = useState("");
  const [executionDate, setExecutionDate] = useState(() =>
    dateKey(new Date(Date.now() + 24 * 60 * 60 * 1000)),
  );
  const [executionTime, setExecutionTime] = useState("09:00");
  const [currency, setCurrency] = useState<string | null>(null);
  const [wallet, setWallet] = useState<ClientWalletContext | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const mutation = useRef(false);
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
  const calendarDays = useMemo(
    () =>
      Array.from(
        { length: 14 },
        (_, offset) => new Date(Date.now() + (offset + 1) * 24 * 60 * 60 * 1000),
      ),
    [],
  );
  if (session === null || connectionState !== "online")
    return (
      <ContentState state="empty" message="Connectez-vous pour gérer les virements planifiés." />
    );
  const submit = async () => {
    if (mutation.current) return;
    if (currency === null || wallet === null) {
      setError("Le contexte du wallet n’est pas disponible.");
      return;
    }
    const minor = majorAmountToMinor(amount, currency);
    const recipient = handle.trim().replace(/^@/, "").toLowerCase();
    if (!/^[a-z0-9_.-]{3,30}$/.test(recipient) || minor === null) {
      setError("Saisissez un bénéficiaire et un montant valides.");
      return;
    }
    mutation.current = true;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const timing = buildScheduledTiming({
        date: executionDate,
        time: executionTime,
        frequency,
        intervalDays,
        endDate: endsAt,
        maxOccurrences,
      });
      const created = await createScheduledTransfer(session, {
        senderWalletId: session.payerWalletId,
        recipientHandle: recipient,
        amount: minor,
        currencyCode: currency,
        countryCode: wallet.countryCode,
        environment: wallet.environment,
        idempotencyKey: createTransferIdempotencyKey(),
        frequency,
        ...timing,
      });
      setItems((previous) => [
        created,
        ...previous.filter((item) => item.publicReference !== created.publicReference),
      ]);
      setNotice("Virement programmé.");
      setHandle("");
      setAmount("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création impossible.");
    } finally {
      mutation.current = false;
      setLoading(false);
    }
  };
  const transition = async (item: ScheduledTransfer, action: "pause" | "resume" | "cancel") => {
    if (mutation.current) return;
    mutation.current = true;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await transitionScheduledTransfer(session, item.publicReference, action);
      setItems((previous) =>
        previous.map((row) => (row.publicReference === updated.publicReference ? updated : row)),
      );
      setNotice(`Statut confirmé : ${statusLabels[updated.status] ?? updated.status}.`);
    } catch {
      setError("La modification n’a pas été confirmée. Le statut est en cours d’actualisation.");
      await load();
    } finally {
      mutation.current = false;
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
            {scheduledFrequencyLabels[item.frequency]} · {statusLabels[item.status] ?? item.status}
          </Text>
          {item.status === "ACTIVE" || item.status === "PAUSED" ? (
            <Text style={styles.body}>
              {item.status === "ACTIVE" ? "Prochain passage" : "Date prévue avant reprise"} :{" "}
              {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(
                new Date(item.nextExecutionAt),
              )}
            </Text>
          ) : null}
          {item.status === "ACTIVE" ? (
            <ActionButton
              accessibilityHint="Met en pause ce virement"
              disabled={loading}
              onPress={() => void transition(item, "pause")}
            >
              Pause
            </ActionButton>
          ) : null}
          {item.status === "PAUSED" ? (
            <ActionButton
              accessibilityHint="Reprend ce virement"
              disabled={loading}
              onPress={() => void transition(item, "resume")}
            >
              Reprendre
            </ActionButton>
          ) : null}
          {item.status !== "COMPLETED" && item.status !== "CANCELLED" ? (
            <ActionButton
              accessibilityHint="Annule ce virement"
              disabled={loading}
              onPress={() => {
                Alert.alert(
                  "Annuler la programmation ?",
                  "Une occurrence déjà en cours peut encore être exécutée.",
                  [
                    { text: "Garder", style: "cancel" },
                    {
                      text: "Annuler la programmation",
                      style: "destructive",
                      onPress: () => void transition(item, "cancel"),
                    },
                  ],
                );
              }}
              variant="secondary"
            >
              Annuler
            </ActionButton>
          ) : null}
        </GlassPanel>
      ))}
      <View style={styles.composerHeader}>
        <Text style={styles.heading}>Programmer une occurrence</Text>
        <Text style={styles.body}>Sélectionnez le premier passage, puis la fréquence.</Text>
      </View>
      <GlassPanel accentColor={scheduledTheme.accent} style={styles.calendarPanel}>
        <View style={styles.calendarHeader}>
          <Text style={styles.calendarTitle}>Premier virement</Text>
          <Text style={styles.calendarMonth}>
            {new Intl.DateTimeFormat("fr-FR", { month: "long" }).format(calendarDays[0])}
          </Text>
        </View>
        <View style={styles.dayRail}>
          {calendarDays.map((day) => {
            const key = dateKey(day);
            const selected = key === executionDate;
            return (
              <MotionPressable
                accessibilityHint={`Programme le premier virement le ${day.toLocaleDateString("fr-FR")}`}
                accessibilityLabel={day.toLocaleDateString("fr-FR", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
                accessibilityState={{ selected }}
                key={key}
                onPress={() => {
                  setExecutionDate(key);
                }}
                style={[styles.dayCell, selected && styles.dayCellSelected]}
              >
                <Text style={[styles.dayName, selected && styles.dayTextSelected]}>
                  {new Intl.DateTimeFormat("fr-FR", { weekday: "short" }).format(day).slice(0, 3)}
                </Text>
                <Text style={[styles.dayNumber, selected && styles.dayTextSelected]}>
                  {day.getDate()}
                </Text>
              </MotionPressable>
            );
          })}
        </View>
        <TextInput
          accessibilityLabel="Date de première exécution, année mois jour"
          onChangeText={setExecutionDate}
          placeholder="AAAA-MM-JJ"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={executionDate}
        />
        <TextInput
          accessibilityLabel="Heure de première exécution"
          onChangeText={setExecutionTime}
          placeholder="09:00"
          placeholderTextColor={colors.textMuted}
          style={styles.timeInput}
          value={executionTime}
        />
      </GlassPanel>
      <View style={styles.frequencies}>
        {(["ONCE", "WEEKLY", "MONTHLY", "CUSTOM_DAYS"] as const).map((item) => (
          <ActionButton
            key={item}
            accessibilityHint={`Choisit la fréquence : ${scheduledFrequencyLabels[item]}`}
            onPress={() => {
              setFrequency(item);
            }}
            variant={frequency === item ? "primary" : "secondary"}
          >
            {scheduledFrequencyLabels[item]}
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
            accessibilityLabel="Date de fin facultative, année mois jour"
            onChangeText={setEndsAt}
            placeholder="Date de fin (AAAA-MM-JJ)"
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
        placeholder={`Montant ${currency ?? ""} (ex. 5 000,00)`}
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={amount}
      />
      {error === null ? null : <ContentState state="error" message={error} />}
      {notice === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {notice}
        </Text>
      )}
      <ActionButton
        accessibilityHint="Programme le virement aux date, heure et fréquence choisies"
        disabled={loading}
        onPress={() => void submit()}
      >
        {loading ? "Vérification…" : "Programmer"}
      </ActionButton>
    </ScrollView>
  );
}

function dateKey(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${String(year)}-${month}-${day}`;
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
  composerHeader: { gap: spacing.xs, marginTop: spacing.sm },
  calendarPanel: { gap: spacing.md },
  calendarHeader: { alignItems: "baseline", flexDirection: "row", justifyContent: "space-between" },
  calendarTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  calendarMonth: {
    color: colors.textMuted,
    fontSize: typography.caption,
    textTransform: "capitalize",
  },
  dayRail: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  dayCell: {
    alignItems: "center",
    borderColor: "transparent",
    borderRadius: radius.md,
    borderWidth: 1,
    gap: 2,
    minWidth: 48,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  dayCellSelected: { backgroundColor: scheduledTheme.glow, borderColor: scheduledTheme.accent },
  dayName: { color: colors.textMuted, fontSize: 10, fontWeight: "700", textTransform: "uppercase" },
  dayNumber: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  dayTextSelected: { color: scheduledTheme.accent },
  timeInput: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    color: colors.text,
    minHeight: 46,
    paddingHorizontal: spacing.md,
  },
});
