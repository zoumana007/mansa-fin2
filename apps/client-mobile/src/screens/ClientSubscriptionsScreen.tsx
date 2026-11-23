import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";

import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  getClientSubscriptionCandidates,
  type ClientSubscriptionCandidate,
} from "../api/transaction-categories";
import {
  archiveClientSubscription,
  listAllClientSubscriptionPages,
  listSubscriptionPriceChanges,
  listSubscriptionBudgets,
  SubscriptionAccessError,
  saveSubscriptionBudget,
  type ClientSubscriptionBudget,
  linkClientSubscriptionTransaction,
  listClientSubscriptionTransactions,
  replaceClientSubscription,
  subscriptionReminderDays,
  updateClientSubscriptionStatus,
  unlinkClientSubscriptionTransaction,
  type ClientSubscription,
  type ClientSubscriptionFrequency,
  type ClientSubscriptionTransactionLink,
} from "../api/client-subscriptions";
import {
  formatMinorAmount,
  formatWalletAmount,
  getWalletSnapshot,
  type WalletHistoryEntry,
} from "../api/wallet";
import { majorAmountToMinor } from "../api/transfers";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { FinanceActionSheet } from "../components/FinanceActionSheet";
import { colors, radius, spacing, typography } from "../theme/tokens";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import { forecastNextSubscriptionMonth } from "../utils/subscription-forecast";
import {
  subscriptionAmountInput,
  subscriptionCandidateDraft,
} from "../utils/subscription-candidate-draft";
import {
  activeSubscriptionReminders,
  subscriptionDateInput,
  subscriptionCalendarDates,
  type SubscriptionHorizon,
} from "../utils/subscription-dates";
import {
  estimateSubscriptionCategoryCosts,
  estimateSubscriptionCosts,
  evaluateSubscriptionBudgets,
  subscriptionSearchKey,
} from "../utils/subscription-costs";

const frequencies: { label: string; value: ClientSubscriptionFrequency }[] = [
  { label: "Mensuel", value: "MONTHLY" },
  { label: "Annuel", value: "ANNUAL" },
  { label: "Personnalisé", value: "CUSTOM_DAYS" },
];

const billingDateFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const horizons = [7, 30, 90] as const;

export function ClientSubscriptionsScreen({ connectionState, session }: ClientRuntime) {
  if (session === null)
    return <ContentState message="Connectez-vous pour suivre vos abonnements." state="empty" />;
  if (connectionState !== "online")
    return <ContentState message="Les abonnements nécessitent une connexion." state="empty" />;
  return (
    <ClientSubscriptionsContent
      key={JSON.stringify([session.apiBaseUrl, session.payerWalletId])}
      session={session}
    />
  );
}

function ClientSubscriptionsContent({ session }: { session: ClientSession }) {
  const [items, setItems] = useState<ClientSubscription[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [candidates, setCandidates] = useState<ClientSubscriptionCandidate[] | null>(null);
  const [fromDetection, setFromDetection] = useState(false);
  const [editing, setEditing] = useState<ClientSubscription | null>(null);
  const [linking, setLinking] = useState<ClientSubscription | null>(null);
  const [history, setHistory] = useState<WalletHistoryEntry[]>([]);
  const [viewingLinks, setViewingLinks] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [links, setLinks] = useState<ClientSubscriptionTransactionLink[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [currencyCode, setCurrencyCode] = useState("XOF");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<ClientSubscriptionFrequency>("MONTHLY");
  const [customDays, setCustomDays] = useState("");
  const [nextBillingAt, setNextBillingAt] = useState("");
  const [trialEndsAt, setTrialEndsAt] = useState("");
  const [reminderLeadDays, setReminderLeadDays] = useState<number | null>(null);
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [priceHistory, setPriceHistory] = useState<ClientSubscription | null>(null);
  const [priceChanges, setPriceChanges] = useState<
    Awaited<ReturnType<typeof listSubscriptionPriceChanges>>
  >([]);
  const [priceHistoryError, setPriceHistoryError] = useState(false);
  const [note, setNote] = useState("");
  const [essential, setEssential] = useState(false);
  const [horizon, setHorizon] = useState<SubscriptionHorizon>(7);
  const [calendarLimit, setCalendarLimit] = useState(20);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submissionInFlight = useRef(false);
  const [exportGate] = useState(createDocumentRequestGate);
  const [creationGate] = useState(createDocumentRequestGate);
  const [readGate] = useState(createDocumentRequestGate);
  const exporting = useRef(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [budgets, setBudgets] = useState<ClientSubscriptionBudget[]>([]);
  const [budgetReading, setBudgetReading] = useState(true);
  const [subscriptionsReadFailed, setSubscriptionsReadFailed] = useState(false);
  const [budgetReadFailed, setBudgetReadFailed] = useState(false);
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [budgetForm, setBudgetForm] = useState<{
    currency: string;
    limit: string;
    threshold: string;
    enabled: boolean;
    existing: boolean;
  } | null>(null);

  useEffect(
    () => () => {
      exportGate.invalidate();
      creationGate.invalidate();
      readGate.invalidate();
    },
    [exportGate, creationGate, readGate],
  );

  const load = useCallback(async () => {
    const current = readGate.begin("subscriptions");
    setError(null);
    try {
      const entries = await listAllClientSubscriptionPages(session);
      if (!current()) return;
      setItems(entries);
      setSubscriptionsReadFailed(false);
    } catch (caught) {
      if (!current()) return;
      if (caught instanceof SubscriptionAccessError) setItems(null);
      setSubscriptionsReadFailed(true);
      setError(caught instanceof Error ? caught.message : "Abonnements indisponibles.");
    }
  }, [session, readGate]);

  const loadBudgets = useCallback(async () => {
    const current = readGate.begin("budgets");
    setBudgetReading(true);
    try {
      const entries = await listSubscriptionBudgets(session);
      if (!current()) return;
      setBudgets(entries);
      setBudgetReadFailed(false);
    } catch (caught) {
      if (!current()) return;
      if (caught instanceof SubscriptionAccessError) setBudgets([]);
      setBudgetReadFailed(true);
    } finally {
      if (current()) setBudgetReading(false);
    }
  }, [session, readGate]);

  useEffect(() => {
    void load();
    void loadBudgets();
  }, [load, loadBudgets]);

  const today = new Date();
  const forecast = forecastNextSubscriptionMonth(items ?? [], today);
  const upcoming = subscriptionCalendarDates(items ?? [], today, horizon);
  const reminders = activeSubscriptionReminders(items ?? [], today);
  const costs = estimateSubscriptionCosts(items ?? []);
  const budgetSummary = evaluateSubscriptionBudgets(items ?? [], budgets);
  const categoryCosts = estimateSubscriptionCategoryCosts(items ?? []);
  const query = subscriptionSearchKey(search);
  const visibleItems = items?.filter(
    (item) =>
      subscriptionSearchKey(item.displayName).includes(query) ||
      subscriptionSearchKey(item.category ?? "").includes(query),
  );

  const openBudget = (budget?: ClientSubscriptionBudget) => {
    setBudgetError(null);
    setBudgetForm({
      currency: budget?.currencyCode ?? costs[0]?.currencyCode ?? "XOF",
      limit:
        budget === undefined
          ? ""
          : subscriptionAmountInput(budget.monthlyLimit, budget.currencyCode),
      threshold: String(budget?.warningPercent ?? 80),
      enabled: budget?.enabled ?? true,
      existing: budget !== undefined,
    });
  };

  const saveBudget = async () => {
    if (budgetForm === null || busy || budgetReading) return;
    const currency = budgetForm.currency.trim().toUpperCase();
    const limit = /^[A-Z]{3}$/.test(currency)
      ? majorAmountToMinor(budgetForm.limit, currency)
      : null;
    const threshold = Number(budgetForm.threshold);
    if (
      limit === null ||
      BigInt(limit) > 9223372036854775807n ||
      !/^\d{1,3}$/.test(budgetForm.threshold) ||
      threshold < 1 ||
      threshold > 100
    ) {
      setBudgetError("Saisissez une devise, un plafond positif et un seuil entre 1 et 100 %.");
      return;
    }
    if (!budgetForm.existing && budgets.some((budget) => budget.currencyCode === currency)) {
      setBudgetError(
        "Un budget existe pour cette devise. Ouvrez-le dans la liste pour le modifier.",
      );
      return;
    }
    setBusy(true);
    setBudgetError(null);
    try {
      const saved = await saveSubscriptionBudget(session, {
        currencyCode: currency,
        monthlyLimit: limit,
        warningPercent: threshold,
        enabled: budgetForm.enabled,
      });
      readGate.invalidate("budgets");
      setBudgetReading(false);
      setBudgets((current) =>
        [...current.filter((budget) => budget.currencyCode !== currency), saved].sort(
          (left, right) => left.currencyCode.localeCompare(right.currencyCode),
        ),
      );
      setBudgetForm(null);
    } catch {
      setBudgetError("Enregistrement non confirmé. Actualisez la liste avant de réessayer.");
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    if (submissionInFlight.current) return;
    const normalizedCurrency = currencyCode.trim().toUpperCase();
    const atoms = /^[A-Z]{3}$/.test(normalizedCurrency)
      ? majorAmountToMinor(amount, normalizedCurrency)
      : null;
    const customFrequencyDays = Number(customDays);
    const parsedBillingAt = subscriptionDateInput(nextBillingAt);
    const parsedTrialEnd = subscriptionDateInput(trialEndsAt);
    if (parsedBillingAt === undefined || parsedTrialEnd === undefined) {
      setError("Saisissez une date valide au format AAAA-MM-JJ.");
      return;
    }
    if (parsedBillingAt !== null && parsedTrialEnd !== null && parsedBillingAt < parsedTrialEnd) {
      setError("L’échéance payante doit tomber à la fin de l’essai ou après.");
      return;
    }
    if (
      displayName.trim() === "" ||
      atoms === null ||
      !/^[A-Z]{3}$/.test(normalizedCurrency) ||
      (frequency === "CUSTOM_DAYS" &&
        (!Number.isInteger(customFrequencyDays) || customFrequencyDays < 1))
    ) {
      setError("Renseignez un libellé, un montant, une devise et une fréquence valides.");
      return;
    }
    submissionInFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const input = {
        displayName: displayName.trim(),
        currencyCode: normalizedCurrency,
        amount: atoms,
        frequency,
        isEssential: essential,
        ...(frequency === "CUSTOM_DAYS" ? { customFrequencyDays } : {}),
        ...(parsedBillingAt === null ? {} : { nextBillingAt: parsedBillingAt }),
        trialEndsAt: parsedTrialEnd,
        reminderLeadDays,
        category: category.trim() === "" ? null : category.trim(),
        ...(note.trim() === "" ? {} : { note: note.trim() }),
      };
      let created: ClientSubscription;
      if (editing === null) {
        const current = creationGate.begin("subscription-creation");
        const { createPrivateSubscription } = await import("../services/subscription-creation");
        created = await createPrivateSubscription(session, input, current);
      } else {
        created = await replaceClientSubscription(session, editing.id, input);
      }
      readGate.invalidate("subscriptions");
      setItems((current) =>
        editing === null
          ? [created, ...(current ?? []).filter((item) => item.id !== created.id)]
          : (current?.map((item) => (item.id === created.id ? created : item)) ?? []),
      );
      setDisplayName("");
      setAmount("");
      setCustomDays("");
      setNextBillingAt("");
      setTrialEndsAt("");
      setNote("");
      setFrequency("MONTHLY");
      setEditing(null);
      setCreating(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création non confirmée.");
    } finally {
      submissionInFlight.current = false;
      setBusy(false);
    }
  };

  const archive = async (subscription: ClientSubscription) => {
    setBusy(true);
    setError(null);
    try {
      await archiveClientSubscription(session, subscription.id);
      readGate.invalidate("subscriptions");
      setItems((current) => current?.filter((item) => item.id !== subscription.id) ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Archivage non confirmé.");
    } finally {
      setBusy(false);
    }
  };

  const openPriceHistory = async (subscription: ClientSubscription) => {
    setPriceHistory(subscription);
    setPriceChanges([]);
    setPriceHistoryError(false);
    setBusy(true);
    try {
      setPriceChanges(await listSubscriptionPriceChanges(session, subscription.id));
    } catch {
      setPriceHistoryError(true);
    } finally {
      setBusy(false);
    }
  };

  const edit = (subscription: ClientSubscription) => {
    setError(null);
    setFromDetection(false);
    setEditing(subscription);
    setDisplayName(subscription.displayName);
    setCurrencyCode(subscription.currencyCode);
    setAmount(subscriptionAmountInput(subscription.amount, subscription.currencyCode));
    setFrequency(subscription.frequency);
    setCustomDays(subscription.customFrequencyDays?.toString() ?? "");
    setNextBillingAt(subscription.nextBillingAt?.slice(0, 10) ?? "");
    setTrialEndsAt(subscription.trialEndsAt?.slice(0, 10) ?? "");
    setReminderLeadDays(subscription.reminderLeadDays ?? null);
    setCategory(subscription.category ?? "");
    setNote(subscription.note ?? "");
    setEssential(subscription.isEssential);
    setCreating(true);
  };

  const openCreation = (draft?: ReturnType<typeof subscriptionCandidateDraft>) => {
    setEditing(null);
    setFromDetection(draft !== undefined);
    setDisplayName(draft?.displayName ?? "");
    setCurrencyCode(draft?.currencyCode ?? "XOF");
    setAmount(draft?.amount ?? "");
    setFrequency("MONTHLY");
    setCustomDays("");
    setNextBillingAt(draft?.nextBillingAt ?? "");
    setTrialEndsAt("");
    setReminderLeadDays(null);
    setCategory("");
    setNote("");
    setEssential(false);
    setError(null);
    setCreating(true);
  };

  const loadCandidates = async () => {
    setBusy(true);
    setError(null);
    try {
      const entries = await getClientSubscriptionCandidates(session);
      for (const entry of entries) subscriptionCandidateDraft(entry);
      setCandidates(entries);
    } catch {
      setCandidates(null);
      setError("Impossible de charger les abonnements détectés.");
    } finally {
      setBusy(false);
    }
  };

  const useCandidate = (candidate: ClientSubscriptionCandidate) => {
    try {
      openCreation(subscriptionCandidateDraft(candidate));
    } catch {
      setError("Cette détection ne peut pas être utilisée.");
    }
  };

  const exportSubscriptions = async () => {
    if (items === null || items.length === 0 || exporting.current) return;
    exporting.current = true;
    setExportBusy(true);
    setError(null);
    const current = exportGate.begin("subscriptions-csv");
    try {
      const { shareSubscriptionCsv } = await import("../services/subscription-export");
      await shareSubscriptionCsv(items, current);
    } catch {
      if (current()) setError("Impossible de préparer ou de partager le fichier CSV.");
    } finally {
      exporting.current = false;
      if (current()) setExportBusy(false);
    }
  };

  const setStatus = async (subscription: ClientSubscription, status: "ACTIVE" | "PAUSED") => {
    setBusy(true);
    setError(null);
    try {
      await updateClientSubscriptionStatus(session, subscription.id, status);
      readGate.invalidate("subscriptions");
      setItems(
        (current) =>
          current?.map((item) => (item.id === subscription.id ? { ...item, status } : item)) ?? [],
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Modification non confirmée.");
    } finally {
      setBusy(false);
    }
  };

  const openLinking = async (subscription: ClientSubscription) => {
    setViewingLinks(false);
    setHistory([]);
    setLinkError(null);
    setBusy(true);
    setLinking(subscription);
    setError(null);
    try {
      const [{ history: entries }, existingLinks] = await Promise.all([
        getWalletSnapshot(session),
        listClientSubscriptionTransactions(session, subscription.id),
      ]);
      const seen = new Set(existingLinks.map((entry) => entry.transactionId));
      setHistory(
        entries.filter((entry) => {
          const id = entry.transaction.id;
          if (entry.transaction.postedAt === null || seen.has(id)) return false;
          seen.add(id);
          return true;
        }),
      );
    } catch {
      setLinkError("Historique indisponible.");
    } finally {
      setBusy(false);
    }
  };

  const openLinks = async (subscription: ClientSubscription) => {
    setViewingLinks(true);
    setLinking(subscription);
    setHistory([]);
    setLinks([]);
    setLinkError(null);
    setBusy(true);
    try {
      setLinks(await listClientSubscriptionTransactions(session, subscription.id));
    } catch {
      setLinkError("Impossible de charger les transactions liées.");
    } finally {
      setBusy(false);
    }
  };

  const unlink = async (entry: ClientSubscriptionTransactionLink) => {
    if (linking === null || busy) return;
    setBusy(true);
    setLinkError(null);
    try {
      await unlinkClientSubscriptionTransaction(session, linking.id, entry.transactionId);
      setLinks((current) => current.filter((item) => item.id !== entry.id));
    } catch {
      setLinkError("Retrait non confirmé. Rouvrez la liste pour vérifier le lien.");
    } finally {
      setBusy(false);
    }
  };

  const link = async (entry: WalletHistoryEntry) => {
    if (linking === null || busy) return;
    setBusy(true);
    setLinkError(null);
    try {
      await linkClientSubscriptionTransaction(session, linking.id, entry.transaction.id);
      await openLinks(linking);
    } catch {
      setLinkError("Liaison non confirmée.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <GlassPanel style={styles.hero}>
        <Text accessibilityRole="header" style={styles.title}>
          Abonnements
        </Text>
        <Text style={styles.text}>
          Suivez vos échéances personnelles. Cette liste ne crée pas de prélèvement et ne résilie
          aucun fournisseur.
        </Text>
        <ActionButton
          accessibilityHint="Ouvre le formulaire de suivi personnel"
          disabled={busy}
          onPress={() => {
            openCreation();
          }}
        >
          Ajouter un abonnement
        </ActionButton>
        <ActionButton
          accessibilityHint="Affiche les suggestions tirées de vos paiements récurrents"
          disabled={busy}
          variant="secondary"
          onPress={() => void loadCandidates()}
        >
          Voir les abonnements détectés
        </ActionButton>
      </GlassPanel>
      {error === null || creating ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      )}
      {candidates === null ? null : (
        <GlassPanel style={styles.reminder}>
          <Text accessibilityRole="header" style={styles.name}>
            Abonnements détectés
          </Text>
          {candidates.length === 0 ? (
            <Text style={styles.text}>Aucune détection disponible.</Text>
          ) : null}
          {candidates.map((candidate) => (
            <MotionPressable
              key={`${candidate.merchantId}:${candidate.currencyCode}`}
              accessibilityRole="button"
              accessibilityLabel={`Préremplir avec ${candidate.merchantName}`}
              disabled={busy}
              onPress={() => {
                useCandidate(candidate);
              }}
              style={styles.historyEntry}
            >
              <Text style={styles.name}>{candidate.merchantName}</Text>
              <Text style={styles.text}>
                {formatMinorAmount(candidate.amount, candidate.currencyCode)} / mois · estimé
              </Text>
            </MotionPressable>
          ))}
        </GlassPanel>
      )}
      <ActionButton
        accessibilityHint="Recharge les abonnements"
        disabled={busy}
        variant="secondary"
        onPress={() => {
          void load();
          void loadBudgets();
        }}
      >
        Actualiser
      </ActionButton>
      {items !== null && items.length > 0 ? (
        <ActionButton
          accessibilityHint="Ouvre le partage du CSV de tous les abonnements du suivi"
          disabled={busy || exportBusy}
          variant="secondary"
          onPress={() => void exportSubscriptions()}
        >
          {exportBusy ? "Préparation du CSV…" : "Exporter les abonnements en CSV"}
        </ActionButton>
      ) : null}
      {reminders.length === 0 ? null : (
        <GlassPanel style={styles.reminder}>
          <Text accessibilityRole="header" style={styles.name}>
            Rappels
          </Text>
          {reminders.map(({ item, day, kind }) => (
            <Text key={`${item.id}:${kind}`} style={styles.text}>
              {item.displayName} · {kind === "trial" ? "Fin de l’essai" : "Échéance"} ·{" "}
              {billingDateFormat.format(day)}
            </Text>
          ))}
        </GlassPanel>
      )}
      {costs.length === 0 ? null : (
        <GlassPanel style={styles.reminder}>
          <Text accessibilityRole="header" style={styles.name}>
            Coût estimé
          </Text>
          {costs.map(({ currencyCode, monthlyAmount, annualAmount }) => (
            <View key={currencyCode}>
              <Text style={styles.text}>
                {formatMinorAmount(monthlyAmount, currencyCode)} / mois ·{" "}
                {formatMinorAmount(annualAmount, currencyCode)} / an
              </Text>
              {categoryCosts
                .get(currencyCode)
                ?.slice(0, 3)
                .map((entry) => (
                  <Text key={entry.category ?? ""} style={styles.text}>
                    {entry.category ?? "Sans catégorie"} ·{" "}
                    {formatMinorAmount(entry.monthlyAmount, currencyCode)} / mois
                  </Text>
                ))}
            </View>
          ))}
          <Text style={styles.text}>Calcul sur 365 jours pour les cadences personnalisées.</Text>
        </GlassPanel>
      )}
      <GlassPanel style={styles.reminder}>
        <Text accessibilityRole="header" style={styles.name}>
          Budgets d’abonnements
        </Text>
        {budgetReadFailed ? (
          <Text style={styles.error}>Impossible de vérifier les budgets. Actualisez la liste.</Text>
        ) : null}
        {budgetSummary.map(({ budget, status, monthlyAmount }) => (
          <MotionPressable
            key={budget.currencyCode}
            accessibilityRole="button"
            accessibilityLabel={`Modifier le budget ${budget.currencyCode}`}
            disabled={busy || budgetReading || budgetReadFailed}
            onPress={() => {
              openBudget(budget);
            }}
            style={styles.historyEntry}
          >
            <Text style={styles.name}>
              {formatMinorAmount(budget.monthlyLimit, budget.currencyCode)} / mois
            </Text>
            {status === "DISABLED" ? (
              <Text style={styles.text}>Budget désactivé</Text>
            ) : items === null || subscriptionsReadFailed ? (
              <Text style={styles.text}>Estimation indisponible</Text>
            ) : (
              <Text style={styles.text}>
                {formatMinorAmount(monthlyAmount, budget.currencyCode)} estimés ·{" "}
                {status === "LIMIT"
                  ? "Plafond atteint ou dépassé"
                  : status === "WARNING"
                    ? "Seuil d’alerte atteint"
                    : "Sous le seuil d’alerte"}
              </Text>
            )}
          </MotionPressable>
        ))}
        <ActionButton
          accessibilityHint="Définit un plafond mensuel par devise"
          disabled={busy || budgetReading || budgetReadFailed}
          variant="secondary"
          onPress={() => {
            openBudget();
          }}
        >
          Configurer un budget
        </ActionButton>
      </GlassPanel>
      {items === null || items.length === 0 || subscriptionsReadFailed ? null : (
        <GlassPanel style={styles.reminder}>
          <Text accessibilityRole="header" style={styles.name}>
            Prévision ·{" "}
            {new Intl.DateTimeFormat("fr-FR", {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            }).format(forecast.start)}
          </Text>
          {forecast.totals.length === 0 ? (
            <Text style={styles.text}>Aucune échéance payante estimée pour ce mois.</Text>
          ) : (
            forecast.totals.map(({ currencyCode, amount, occurrences }) => (
              <Text key={currencyCode} style={styles.text}>
                {formatMinorAmount(amount, currencyCode)} · {occurrences}{" "}
                {occurrences === 1 ? "échéance estimée" : "échéances estimées"}
              </Text>
            ))
          )}
          {forecast.missingDates > 0 ? (
            <Text style={styles.text}>
              Abonnements actifs sans date d’échéance : {forecast.missingDates}
            </Text>
          ) : null}
        </GlassPanel>
      )}
      {items === null || items.length === 0 ? null : (
        <GlassPanel style={styles.reminder}>
          <Text accessibilityRole="header" style={styles.name}>
            Prochaines échéances
          </Text>
          <View accessibilityRole="tablist" style={styles.frequencyRow}>
            {horizons.map((days) => (
              <MotionPressable
                key={days}
                accessibilityRole="tab"
                accessibilityState={{ selected: horizon === days }}
                onPress={() => {
                  setHorizon(days);
                  setCalendarLimit(20);
                }}
                style={[styles.frequency, horizon === days && styles.frequencySelected]}
              >
                <Text
                  style={[styles.frequencyText, horizon === days && styles.frequencyTextSelected]}
                >
                  {days} jours
                </Text>
              </MotionPressable>
            ))}
          </View>
          {upcoming.length === 0 ? (
            <Text style={styles.text}>Aucune échéance sur cette période.</Text>
          ) : null}
          {upcoming.slice(0, calendarLimit).map(({ item, day, kind, estimated }) => (
            <Text key={`${item.id}:${kind}:${String(day)}`} style={styles.text}>
              {billingDateFormat.format(day)} · {item.displayName} ·{" "}
              {kind === "trial"
                ? "Fin de l’essai gratuit"
                : formatMinorAmount(item.amount, item.currencyCode)}
              {estimated ? " · Renouvellement estimé" : ""}
            </Text>
          ))}
          {upcoming.length > calendarLimit ? (
            <ActionButton
              accessibilityHint="Affiche les prochaines dates dans cette période"
              variant="secondary"
              onPress={() => {
                setCalendarLimit((limit) => limit + 20);
              }}
            >
              Afficher plus d’échéances
            </ActionButton>
          ) : null}
        </GlassPanel>
      )}
      {items === null && !subscriptionsReadFailed ? (
        <ContentState message="Chargement des abonnements…" state="loading" />
      ) : null}
      {items !== null && subscriptionsReadFailed ? (
        <Text style={styles.text}>
          Dernière liste chargée. Actualisez pour vérifier les changements.
        </Text>
      ) : null}
      {!subscriptionsReadFailed && items?.length === 0 ? (
        <ContentState message="Aucun abonnement personnel pour le moment." state="empty" />
      ) : null}
      {items !== null && items.length > 0 ? (
        <TextInput
          accessibilityLabel="Rechercher par nom ou catégorie"
          onChangeText={setSearch}
          placeholder="Rechercher par nom ou catégorie"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={search}
        />
      ) : null}
      {query !== "" && visibleItems?.length === 0 ? (
        <ContentState message="Aucun abonnement ne correspond à votre recherche." state="empty" />
      ) : null}
      {visibleItems?.map((item) => (
        <GlassPanel key={item.id} style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardCopy}>
              <Text style={styles.name}>{item.displayName}</Text>
              <Text style={styles.text}>
                {frequencyLabel(item)}
                {typeof item.category === "string" ? ` · ${item.category}` : ""}
                {item.isEssential ? " · Essentiel" : ""}
                {item.status === "PAUSED" ? " · Suivi en pause" : ""}
              </Text>
            </View>
            <Text style={styles.amount}>{formatMinorAmount(item.amount, item.currencyCode)}</Text>
          </View>
          {item.nextBillingAt === null ? null : (
            <Text style={styles.text}>
              Prochaine échéance : {billingDateFormat.format(new Date(item.nextBillingAt))}
            </Text>
          )}
          {item.note === null ? null : <Text style={styles.text}>{item.note}</Text>}
          {typeof item.trialEndsAt === "string" ? (
            <Text style={styles.text}>
              Fin de l’essai gratuit : {billingDateFormat.format(new Date(item.trialEndsAt))}
            </Text>
          ) : null}
          <MotionPressable
            accessibilityLabel={`Lier une transaction à ${item.displayName}`}
            disabled={busy}
            onPress={() => void openLinking(item)}
            style={styles.archiveAction}
          >
            <Text style={styles.archiveText}>Lier une transaction</Text>
          </MotionPressable>
          <MotionPressable
            accessibilityLabel={`Voir les transactions liées à ${item.displayName}`}
            disabled={busy}
            onPress={() => void openLinks(item)}
            style={styles.archiveAction}
          >
            <Text style={styles.archiveText}>Transactions liées</Text>
          </MotionPressable>
          <MotionPressable
            accessibilityLabel={`Modifier ${item.displayName}`}
            disabled={busy}
            onPress={() => {
              edit(item);
            }}
            style={styles.archiveAction}
          >
            <Text style={styles.archiveText}>Modifier</Text>
          </MotionPressable>
          <MotionPressable
            accessibilityLabel={`Voir l’historique des montants de ${item.displayName}`}
            disabled={busy}
            onPress={() => void openPriceHistory(item)}
            style={styles.archiveAction}
          >
            <Text style={styles.archiveText}>Historique des montants</Text>
          </MotionPressable>
          <MotionPressable
            accessibilityLabel={`${item.status === "PAUSED" ? "Reprendre" : "Mettre en pause"} ${item.displayName}`}
            disabled={busy}
            onPress={() => void setStatus(item, item.status === "PAUSED" ? "ACTIVE" : "PAUSED")}
            style={styles.archiveAction}
          >
            <Text style={styles.archiveText}>
              {item.status === "PAUSED" ? "Reprendre" : "Mettre en pause"}
            </Text>
          </MotionPressable>
          <MotionPressable
            accessibilityLabel={`Archiver ${item.displayName}`}
            disabled={busy}
            onPress={() => void archive(item)}
            style={styles.archiveAction}
          >
            <Text style={styles.archiveText}>Archiver</Text>
          </MotionPressable>
        </GlassPanel>
      ))}
      <FinanceActionSheet
        onClose={() => {
          if (!busy) setCreating(false);
        }}
        title={editing === null ? "Nouvel abonnement" : "Modifier l’abonnement"}
        visible={creating}
      >
        <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
          {fromDetection ? (
            <Text style={styles.text}>
              Vérifiez le montant et la date estimée avant d’enregistrer.
            </Text>
          ) : null}
          {error === null ? null : (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          )}
          <TextInput
            accessibilityLabel="Nom de l’abonnement"
            editable={!busy}
            onChangeText={setDisplayName}
            placeholder="Ex. Streaming musique"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={displayName}
          />
          <TextInput
            accessibilityLabel="Catégorie de l’abonnement"
            editable={!busy}
            maxLength={80}
            onChangeText={setCategory}
            placeholder="Catégorie facultative"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={category}
          />
          <TextInput
            accessibilityLabel="Montant"
            editable={!busy}
            keyboardType="decimal-pad"
            onChangeText={setAmount}
            placeholder="Montant par échéance"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={amount}
          />
          <TextInput
            accessibilityLabel="Devise"
            autoCapitalize="characters"
            editable={!busy}
            maxLength={3}
            onChangeText={setCurrencyCode}
            placeholder="XOF"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={currencyCode}
          />
          <View style={styles.frequencyRow}>
            {frequencies.map((option) => (
              <MotionPressable
                accessibilityRole="radio"
                accessibilityState={{ selected: frequency === option.value }}
                disabled={busy}
                key={option.value}
                onPress={() => {
                  setFrequency(option.value);
                }}
                style={[styles.frequency, frequency === option.value && styles.frequencySelected]}
              >
                <Text
                  style={[
                    styles.frequencyText,
                    frequency === option.value && styles.frequencyTextSelected,
                  ]}
                >
                  {option.label}
                </Text>
              </MotionPressable>
            ))}
          </View>
          {frequency === "CUSTOM_DAYS" ? (
            <TextInput
              accessibilityLabel="Nombre de jours"
              editable={!busy}
              keyboardType="number-pad"
              onChangeText={setCustomDays}
              placeholder="Tous les combien de jours ?"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              value={customDays}
            />
          ) : null}
          <TextInput
            accessibilityLabel="Prochaine échéance"
            editable={!busy}
            onChangeText={setNextBillingAt}
            placeholder="Prochaine échéance, ex. 2027-02-15"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={nextBillingAt}
          />
          <TextInput
            accessibilityLabel="Fin de l’essai gratuit"
            editable={!busy}
            onChangeText={setTrialEndsAt}
            placeholder="Fin d’essai facultative (AAAA-MM-JJ)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={trialEndsAt}
          />
          <Text style={styles.name}>Rappel dans l’application</Text>
          <View style={styles.frequencyRow}>
            {[null, ...subscriptionReminderDays].map((days) => (
              <MotionPressable
                key={days ?? "off"}
                accessibilityRole="radio"
                accessibilityState={{ selected: reminderLeadDays === days }}
                disabled={busy}
                onPress={() => {
                  setReminderLeadDays(days);
                }}
                style={[styles.frequency, reminderLeadDays === days && styles.frequencySelected]}
              >
                <Text
                  style={[
                    styles.frequencyText,
                    reminderLeadDays === days && styles.frequencyTextSelected,
                  ]}
                >
                  {days === null
                    ? "Désactivé"
                    : days === 0
                      ? "Le jour même"
                      : `${String(days)} j avant`}
                </Text>
              </MotionPressable>
            ))}
          </View>
          <View style={styles.cardHeader}>
            <Text style={styles.name}>Abonnement essentiel</Text>
            <Switch
              accessibilityLabel="Abonnement essentiel"
              disabled={busy}
              value={essential}
              onValueChange={setEssential}
            />
          </View>
          <TextInput
            accessibilityLabel="Note privée"
            editable={!busy}
            multiline
            onChangeText={setNote}
            placeholder="Note privée facultative"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.noteInput]}
            value={note}
          />
          <ActionButton
            accessibilityHint="Enregistre les détails de l’abonnement"
            disabled={busy}
            onPress={() => void create()}
          >
            {busy ? "Enregistrement…" : "Enregistrer"}
          </ActionButton>
        </ScrollView>
      </FinanceActionSheet>
      <FinanceActionSheet
        onClose={() => {
          if (!busy) setLinking(null);
        }}
        title={viewingLinks ? "Transactions liées" : "Lier une transaction"}
        visible={linking !== null}
      >
        <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
          {linkError === null ? null : (
            <Text accessibilityRole="alert" style={styles.error}>
              {linkError}
            </Text>
          )}
          {!busy && linkError === null && (viewingLinks ? links.length : history.length) === 0 ? (
            <Text style={styles.text}>
              {viewingLinks
                ? "Aucune transaction liée."
                : "Aucune transaction comptabilisée à lier dans cet historique."}
            </Text>
          ) : null}
          {viewingLinks ? null : (
            <Text style={styles.text}>
              Choisissez une opération existante. Cela n’en modifie ni le montant, ni le statut.
            </Text>
          )}
          {history.map((entry) => (
            <MotionPressable
              key={entry.id}
              disabled={busy}
              onPress={() => void link(entry)}
              style={styles.historyEntry}
            >
              <Text style={styles.name}>{entry.label}</Text>
              <Text style={styles.text}>
                {entry.direction === "DEBIT" ? "−" : "+"}
                {formatWalletAmount(entry.amount, entry.currencyCode, entry.exactAmount)} ·{" "}
                {new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(
                  new Date(entry.createdAt),
                )}
              </Text>
            </MotionPressable>
          ))}
          {viewingLinks
            ? links.map((entry) => (
                <MotionPressable
                  key={entry.id}
                  disabled={busy}
                  accessibilityLabel={`Retirer le lien vers ${entry.transaction.description}`}
                  onPress={() => void unlink(entry)}
                  style={styles.historyEntry}
                >
                  <Text style={styles.name}>{entry.transaction.description}</Text>
                  <Text style={styles.text}>Retirer le lien privé</Text>
                </MotionPressable>
              ))
            : null}
        </ScrollView>
      </FinanceActionSheet>
      <FinanceActionSheet
        title="Historique des montants"
        visible={priceHistory !== null}
        onClose={() => {
          if (!busy) setPriceHistory(null);
        }}
      >
        <ScrollView contentContainerStyle={styles.sheet}>
          <Text style={styles.name}>{priceHistory?.displayName}</Text>
          <Text style={styles.text}>
            Les 50 dernières modifications enregistrées dans votre suivi.
          </Text>
          {busy ? <ContentState state="loading" message="Chargement de l’historique…" /> : null}
          {priceHistoryError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              Historique indisponible.
            </Text>
          ) : null}
          {!busy && !priceHistoryError && priceChanges.length === 0 ? (
            <Text style={styles.text}>
              Aucune modification du montant ou de la devise enregistrée.
            </Text>
          ) : null}
          {priceChanges.map((change) => (
            <View key={change.id} style={styles.historyEntry}>
              <Text style={styles.name}>
                {formatMinorAmount(change.previousAmount, change.previousCurrency)} →{" "}
                {formatMinorAmount(change.amount, change.currencyCode)}
              </Text>
              <Text style={styles.text}>
                {billingDateFormat.format(new Date(change.changedAt))}
              </Text>
            </View>
          ))}
        </ScrollView>
      </FinanceActionSheet>
      <FinanceActionSheet
        title="Budget mensuel d’abonnements"
        visible={budgetForm !== null}
        onClose={() => {
          if (!busy) setBudgetForm(null);
        }}
      >
        {budgetForm === null ? null : (
          <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
            {budgetError === null ? null : (
              <Text accessibilityRole="alert" style={styles.error}>
                {budgetError}
              </Text>
            )}
            <TextInput
              accessibilityLabel="Devise du budget"
              placeholder="Devise, ex. XOF"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              maxLength={3}
              editable={!busy && !budgetForm.existing}
              style={styles.input}
              value={budgetForm.currency}
              onChangeText={(currency) => {
                setBudgetForm({ ...budgetForm, currency });
              }}
            />
            <TextInput
              accessibilityLabel="Plafond mensuel"
              placeholder="Plafond mensuel"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              editable={!busy}
              style={styles.input}
              value={budgetForm.limit}
              onChangeText={(limit) => {
                setBudgetForm({ ...budgetForm, limit });
              }}
            />
            <Text style={styles.text}>Seuil d’alerte en pourcentage du plafond</Text>
            <TextInput
              accessibilityLabel="Seuil d’alerte en pourcentage"
              keyboardType="number-pad"
              maxLength={3}
              editable={!busy}
              style={styles.input}
              value={budgetForm.threshold}
              onChangeText={(threshold) => {
                setBudgetForm({ ...budgetForm, threshold });
              }}
            />
            <View style={styles.cardHeader}>
              <Text style={styles.name}>Budget actif</Text>
              <Switch
                accessibilityLabel="Budget actif"
                disabled={busy}
                value={budgetForm.enabled}
                onValueChange={(enabled) => {
                  setBudgetForm({ ...budgetForm, enabled });
                }}
              />
            </View>
            <ActionButton
              accessibilityHint="Enregistre le budget mensuel"
              disabled={busy}
              onPress={() => void saveBudget()}
            >
              Enregistrer le budget
            </ActionButton>
          </ScrollView>
        )}
      </FinanceActionSheet>
    </ScrollView>
  );
}

function frequencyLabel(item: ClientSubscription) {
  if (item.frequency === "ANNUAL") return "Chaque année";
  if (item.frequency === "CUSTOM_DAYS") return `Tous les ${String(item.customFrequencyDays)} jours`;
  return "Chaque mois";
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, padding: spacing.md, paddingBottom: spacing.xl },
  hero: { gap: spacing.sm, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  text: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 19 },
  error: { color: colors.danger, fontSize: typography.caption, paddingHorizontal: spacing.xs },
  card: { gap: spacing.sm, padding: spacing.md },
  reminder: { gap: spacing.xs, padding: spacing.md },
  historyEntry: {
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  cardHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  cardCopy: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  amount: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  archiveAction: { alignSelf: "flex-start", paddingVertical: spacing.xs },
  archiveText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  sheet: { gap: spacing.sm, paddingBottom: spacing.md },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    fontSize: typography.body,
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  noteInput: { minHeight: 82, paddingTop: spacing.sm, textAlignVertical: "top" },
  frequencyRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  frequency: {
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  frequencySelected: { backgroundColor: "rgba(255, 255, 255, 0.1)", borderColor: colors.text },
  frequencyText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  frequencyTextSelected: { color: colors.text },
});
