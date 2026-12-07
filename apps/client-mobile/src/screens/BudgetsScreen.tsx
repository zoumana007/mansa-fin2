import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { DimensionValue } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import {
  getClientBudgetUsage,
  getClientBudgetForecast,
  getClientBudgetComparison,
  getClientBudgetWallet,
  getBudgetAccess,
  listClientBudgets,
  updateClientBudgetStatus,
  type ClientBudget,
  type ClientBudgetUsage,
  type ClientBudgetForecast,
  type ClientBudgetComparison,
} from "../api/budgets";
import { formatMinorAmount, formatWalletAmount } from "../api/wallet";
import { financeMinorAmount } from "../api/finance-inputs";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { BudgetPeriodPicker } from "../components/BudgetPeriodPicker";
import { calendarBudgetPeriod } from "../utils/budget-period";
import { FinanceActionSheet } from "../components/FinanceActionSheet";
import { BudgetProjectTransactions } from "../components/BudgetProjectTransactions";
import { BudgetAlertSettings } from "../components/BudgetAlertSettings";
import { BudgetSettings } from "../components/BudgetSettings";
import { BudgetScopePicker, BudgetChoiceRow } from "../components/BudgetScopePicker";
import { BudgetExpenses } from "../components/BudgetExpenses";
import { BudgetHistory } from "../components/BudgetHistory";
import { colors, radius, spacing, typography } from "../theme/tokens";
import { createBudgetJourney } from "../utils/budget-journey";
import { budgetUsedPercent } from "../utils/budget-usage";
import { filterBudgets } from "../utils/budget-list";
import { createPrivateBudgetCreation } from "../services/budget-creation";
import type { BudgetCreationRecord } from "../services/budget-creation-flow";
export function BudgetsScreen(props: ClientRuntime) {
  if (props.session === null)
    return <ContentState message="Connectez-vous pour gérer vos budgets." state="empty" />;
  if (props.connectionState !== "online")
    return <ContentState message="Les budgets nécessitent une connexion." state="empty" />;
  return (
    <BudgetsContent
      key={JSON.stringify([props.session.apiBaseUrl, props.session.payerWalletId])}
      {...props}
    />
  );
}
function BudgetsContent({ session, connectionState }: ClientRuntime) {
  const [budgets, setBudgets] = useState<ClientBudget[] | null>(null);
  const [usageByBudgetId, setUsageByBudgetId] = useState<Record<string, ClientBudgetUsage>>({});
  const [forecastByBudgetId, setForecastByBudgetId] = useState<
    Record<string, ClientBudgetForecast>
  >({});
  const [comparisonByBudgetId, setComparisonByBudgetId] = useState<
    Record<string, ClientBudgetComparison>
  >({});
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState("CATEGORY");
  const [scopeValue, setScopeValue] = useState("");
  const [limit, setLimit] = useState("");
  const [period, setPeriod] = useState(() =>
    calendarBudgetPeriod("MONTH", new Date().toISOString()),
  );
  const start = period.periodStart;
  const end = period.periodEnd;
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [transactionBudget, setTransactionBudget] = useState<ClientBudget | null>(null);
  const [alertBudgetId, setAlertBudgetId] = useState<string | null>(null);
  const [settingsBudgetId, setSettingsBudgetId] = useState<string | null>(null);
  const [expenseBudget, setExpenseBudget] = useState<ClientBudget | null>(null);
  const [historyBudget, setHistoryBudget] = useState<ClientBudget | null>(null);
  const [statusFilter, setStatusFilter] = useState("CURRENT");
  const [search, setSearch] = useState("");
  const visibleBudgets = budgets === null ? null : filterBudgets(budgets, statusFilter, search);
  const [access, setAccess] = useState<{ canCreate: boolean; canService: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [journey] = useState(createBudgetJourney);
  const [pendingCreation, setPendingCreation] = useState<BudgetCreationRecord | null>(null);
  const [creationReady, setCreationReady] = useState(false);
  const restoreCreation = useCallback(async () => {
    if (session === null) return;
    const current = journey.beginRecovery();
    try {
      const flow = await createPrivateBudgetCreation(session);
      const saved = await flow.restore();
      if (current()) {
        setPendingCreation(saved);
        setCreationReady(true);
        if (saved !== null) setCreating(false);
      }
    } catch {
      if (current()) {
        setCreationReady(false);
        setError(
          "Impossible de vérifier la création enregistrée. Aucune nouvelle création ne sera envoyée.",
        );
      }
    }
  }, [session, journey]);
  const openCreation = () => {
    if (journey.isBusy()) return;
    setError(null);
    setCreating(true);
  };
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    const current = journey.beginRead();
    setLoading(true);
    setLoadError(null);
    try {
      const [nextBudgets, usage, rights] = await Promise.allSettled([
        listClientBudgets(session),
        getClientBudgetUsage(session),
        getBudgetAccess(session),
      ]);
      if (current()) {
        setBudgets(nextBudgets.status === "fulfilled" ? nextBudgets.value : null);
        setAccess(rights.status === "fulfilled" ? rights.value : null);
        setUsageByBudgetId(
          usage.status === "fulfilled"
            ? Object.fromEntries(usage.value.map((item) => [item.budgetId, item]))
            : {},
        );
        if (nextBudgets.status === "rejected") {
          setLoadError("Impossible d’actualiser les budgets. Réessayez.");
        } else if (usage.status === "rejected" || rights.status === "rejected") {
          setLoadError("Certaines données des budgets sont indisponibles. Réessayez.");
        }
      }
    } finally {
      if (current()) setLoading(false);
    }
  }, [connectionState, session, journey]);
  useEffect(() => {
    setSubmitting(false);
    setUpdatingId(null);
    setCreationReady(false);
    setPendingCreation(null);
    void restoreCreation();
    void load();
    return () => {
      journey.invalidate();
    };
  }, [load, journey, restoreCreation]);
  const mutate = async (task: (current: () => boolean) => Promise<void>) => {
    if (journey.isBusy()) return;
    await journey.run(async (current) => {
      setSubmitting(true);
      setLoading(false);
      setError(null);
      try {
        await task(current);
      } catch (caught) {
        if (current()) setError(describeBudgetError(caught));
      } finally {
        if (current()) {
          setSubmitting(false);
          setUpdatingId(null);
        }
      }
    });
  };
  const create = async () => {
    if (journey.isBusy()) return;
    if (access?.canCreate !== true) {
      setError("La création n’est pas autorisée dans le mode actuel.");
      return;
    }
    if (!creationReady || pendingCreation !== null) {
      setError("Vérifiez d’abord la création enregistrée.");
      return;
    }
    if (
      session === null ||
      title.trim() === "" ||
      (["CATEGORY", "MERCHANT", "GROUP", "PROJECT"].includes(scope) && scopeValue.trim() === "") ||
      Number.isNaN(new Date(start).getTime()) ||
      Number.isNaN(new Date(end).getTime()) ||
      new Date(end) <= new Date(start)
    ) {
      setError("Renseignez un budget, une limite et une période valide.");
      return;
    }
    await mutate(async (current) => {
      const wallet = await getClientBudgetWallet(session);
      if (!current()) return;
      const limitAmount = financeMinorAmount(limit, wallet.currencyCode);
      if (limitAmount === null) {
        setError("Saisissez une limite valide dans la devise de votre wallet.");
        return;
      }
      const input = {
        title,
        scope: scope as ClientBudget["scope"],
        walletId: wallet.id,
        ...(scopeValue.trim() === "" ? {} : { scopeValue }),
        currencyCode: wallet.currencyCode,
        limitAmount,
        periodStart: new Date(start).toISOString(),
        periodEnd: new Date(end).toISOString(),
        countryCode: wallet.countryCode,
      };
      const flow = await createPrivateBudgetCreation(session);
      if (!current()) return;
      try {
        const result = await flow.submit(input);
        if (current() && result.confirmedId !== null) await flow.acknowledge(result.confirmedId);
      } finally {
        if (current()) await restoreCreation();
      }
      if (!current()) return;
      setTitle("");
      setLimit("");
      setScopeValue("");
      setPeriod(calendarBudgetPeriod("MONTH", new Date().toISOString()));
      setCreating(false);
      await load();
    });
  };
  const updateStatus = async (budget: ClientBudget, status: ClientBudget["status"]) => {
    if (session === null) return;
    if (access?.canService !== true) {
      setError("Ce budget est en consultation uniquement.");
      return;
    }
    await mutate(async (current) => {
      setUpdatingId(budget.id);
      await updateClientBudgetStatus(session, budget.id, status);
      if (!current()) return;
      await load();
    });
  };
  const loadForecast = async (budget: ClientBudget) => {
    if (session === null || journey.isBusy()) return;
    await mutate(async (current) => {
      setUpdatingId(budget.id);
      const forecast = await getClientBudgetForecast(session, budget);
      if (current()) setForecastByBudgetId((existing) => ({ ...existing, [budget.id]: forecast }));
    });
  };
  const loadComparison = async (budget: ClientBudget) => {
    if (session === null || journey.isBusy()) return;
    await mutate(async (current) => {
      setUpdatingId(budget.id);
      const comparison = await getClientBudgetComparison(session, budget);
      if (current())
        setComparisonByBudgetId((existing) => ({ ...existing, [budget.id]: comparison }));
    });
  };
  const recoverCreation = async () => {
    if (session === null) return;
    await mutate(async (current) => {
      const flow = await createPrivateBudgetCreation(session);
      if (!current()) return;
      try {
        if (pendingCreation?.confirmedId != null) {
          await flow.acknowledge(pendingCreation.confirmedId);
          if (current()) {
            setTitle("");
            setLimit("");
            setScopeValue("");
            setCreating(false);
          }
        } else {
          const saved = await flow.reconcile();
          if (current()) setPendingCreation(saved);
        }
        if (current()) await load();
      } finally {
        if (current()) await restoreCreation();
      }
    });
  };
  if (session === null)
    return <ContentState message="Connectez-vous pour gérer vos budgets." state="empty" />;
  if (connectionState !== "online")
    return <ContentState message="Les budgets nécessitent une connexion." state="empty" />;
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Budgets</Text>
      <Text style={styles.subtitle}>Plafonds de planification, sans blocage automatique.</Text>
      <View style={styles.hero}>
        <View>
          <Text style={styles.heroLabel}>Vue d’ensemble</Text>
          <Text style={styles.heroValue}>
            {budgets?.length ?? 0} budget{(budgets?.length ?? 0) > 1 ? "s" : ""}
          </Text>
        </View>
        <ActionButton
          disabled={submitting || access?.canCreate !== true}
          accessibilityHint="Ouvre la création d’un budget"
          onPress={openCreation}
        >
          Nouveau budget
        </ActionButton>
      </View>
      <FinanceActionSheet
        onClose={() => {
          if (!journey.isBusy()) setCreating(false);
        }}
        title="Nouveau budget"
        visible={creating}
      >
        <ScrollView
          contentContainerStyle={styles.sheetContent}
          showsVerticalScrollIndicator={false}
        >
          {error === null ? null : <Text style={styles.error}>{error}</Text>}
          <TextInput
            accessibilityLabel="Titre du budget"
            editable={!submitting}
            onChangeText={setTitle}
            placeholder="Ex. Transport"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={title}
          />
          {creating ? (
            <BudgetScopePicker
              session={session}
              scope={scope as ClientBudget["scope"]}
              scopeValue={scopeValue}
              disabled={submitting}
              allowUnresolved
              onChange={(next, value) => {
                if (!journey.isBusy()) {
                  setScope(next);
                  setScopeValue(value);
                }
              }}
            />
          ) : null}
          <TextInput
            accessibilityLabel="Limite du budget"
            editable={!submitting}
            keyboardType="numeric"
            onChangeText={setLimit}
            placeholder="Limite (ex. 25 000,50)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={limit}
          />
          <BudgetPeriodPicker
            value={period}
            disabled={submitting}
            onChange={(next) => {
              if (!journey.isBusy()) setPeriod(next);
            }}
          />
          <ActionButton
            accessibilityHint="Crée un plafond de budget indicatif"
            disabled={submitting || !creationReady || pendingCreation !== null}
            onPress={() => void create()}
          >
            {submitting ? "Enregistrement…" : "Créer le budget"}
          </ActionButton>
        </ScrollView>
      </FinanceActionSheet>
      {!creationReady ? (
        <ActionButton
          disabled={submitting}
          variant="secondary"
          accessibilityHint="Relit la demande privée sans création automatique"
          onPress={() => {
            void restoreCreation();
          }}
        >
          Vérifier la création enregistrée
        </ActionButton>
      ) : pendingCreation === null ? null : (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.name}>
            {pendingCreation.confirmedId === null ? "Création à vérifier" : "Budget confirmé"}
          </Text>
          <Text style={styles.text}>
            {pendingCreation.body.title} ·{" "}
            {formatMinorAmount(pendingCreation.body.limitAmount, pendingCreation.body.currencyCode)}
          </Text>
          <Text style={styles.text}>
            La reprise conserve la demande et sa clé. Elle peut terminer sa création ; elle ne
            déplace pas d’argent et ne réactive pas un budget archivé.
          </Text>
          <ActionButton
            disabled={submitting}
            onPress={() => {
              void recoverCreation();
            }}
            accessibilityHint="Reprend uniquement la création enregistrée ou termine sa vérification"
          >
            {pendingCreation.confirmedId === null
              ? "Reprendre la création enregistrée"
              : "Terminer la vérification"}
          </ActionButton>
        </View>
      )}
      <ActionButton
        disabled={submitting || loading}
        variant="secondary"
        accessibilityHint="Relit les budgets et leur consommation sans créer de budget"
        onPress={() => {
          if (!journey.isBusy()) {
            setError(null);
            void load();
          }
        }}
      >
        Actualiser les budgets
      </ActionButton>
      {loading ? <ContentState message="Chargement des budgets…" state="loading" /> : null}
      {loadError === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {loadError}
        </Text>
      )}
      {!loading && budgets?.length === 0 ? (
        <ContentState message="Aucun budget pour le moment." state="empty" />
      ) : null}
      <TextInput
        accessibilityLabel="Rechercher un budget"
        value={search}
        onChangeText={setSearch}
        placeholder="Rechercher un budget"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
      />
      <BudgetChoiceRow
        selected={statusFilter}
        options={[
          { label: "En cours", value: "CURRENT" },
          { label: "En pause", value: "PAUSED" },
          { label: "Archivés", value: "ARCHIVED" },
          { label: "Tous", value: "ALL" },
        ]}
        disabled={submitting}
        onSelect={setStatusFilter}
      />
      {visibleBudgets?.length === 0 && (budgets?.length ?? 0) > 0 ? (
        <Text style={styles.text}>Aucun budget ne correspond à ces filtres.</Text>
      ) : null}
      {visibleBudgets?.map((budget) => {
        const usage = usageByBudgetId[budget.id];
        const forecast = forecastByBudgetId[budget.id];
        const comparison = comparisonByBudgetId[budget.id];
        const usedPercent = budgetUsedPercent(usage);
        return (
          <View key={budget.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeading}>
                <Text style={styles.name}>{budget.title}</Text>
                <Text style={styles.period}>
                  {new Intl.DateTimeFormat("fr-FR", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  }).format(new Date(budget.periodStart))}{" "}
                  —{" "}
                  {new Intl.DateTimeFormat("fr-FR", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  }).format(new Date(budget.periodEnd))}
                </Text>
              </View>
              <View
                style={[styles.statusPill, budget.status !== "ACTIVE" && styles.statusPillMuted]}
              >
                <Text style={styles.statusText}>
                  {budget.status === "ACTIVE"
                    ? "Actif"
                    : budget.status === "PAUSED"
                      ? "En pause"
                      : "Archivé"}
                </Text>
              </View>
            </View>
            <Text style={styles.amount}>
              {formatMinorAmount(budget.limitAmount, budget.currencyCode)}
            </Text>
            {budget.scopeValue === null ? null : (
              <Text style={styles.text}>
                {budget.scopeValue} · {budget.scope.toLocaleLowerCase("fr-FR")}
              </Text>
            )}
            {usage === undefined ? null : (
              <>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${String(usedPercent)}%` as DimensionValue },
                    ]}
                  />
                </View>
                <View style={styles.usageRow}>
                  <Text style={styles.text}>
                    Dépensé{" "}
                    {formatWalletAmount(
                      usage.spentAmount,
                      budget.currencyCode,
                      usage.exactSpentAmount,
                    )}
                  </Text>
                  <Text style={styles.percent}>{usedPercent}%</Text>
                </View>
                <Text style={usage.exceeded ? styles.exceeded : styles.text}>
                  {usage.exceeded
                    ? "Plafond dépassé"
                    : `Reste : ${formatWalletAmount(usage.remainingAmount, budget.currencyCode, usage.exactRemainingAmount)}`}
                </Text>
              </>
            )}
            {usage !== undefined ||
            budget.scope === "CATEGORY" ||
            budget.scope === "PERIOD" ? null : (
              <Text style={styles.text}>
                Le suivi sera disponible quand ce périmètre sera relié à sa source vérifiée.
              </Text>
            )}
            {forecast === undefined ? null : (
              <Text style={styles.text}>
                {forecast.state === "NOT_STARTED"
                  ? "Prévision disponible au début de la période."
                  : forecast.state === "COMPLETE"
                    ? "Période terminée : les dépenses affichées sont constatées, non prévisionnelles."
                    : `Prévision indicative calculée sur ${String(Math.floor((Number(forecast.elapsedMilliseconds) * 100) / Number(forecast.totalMilliseconds)))}% de période écoulée.`}
              </Text>
            )}
            {comparison === undefined ? null : (
              <Text style={styles.text}>
                Période précédente équivalente :{" "}
                {formatWalletAmount(
                  comparison.previousPeriod.spentAmount,
                  budget.currencyCode,
                  comparison.previousPeriod.exactSpentAmount,
                )}
              </Text>
            )}
            <ActionButton
              accessibilityHint="Consulte ou modifie le nom et la limite de suivi"
              variant="secondary"
              disabled={submitting}
              onPress={() => {
                setSettingsBudgetId(budget.id);
              }}
            >
              Modifier le budget
            </ActionButton>
            <ActionButton
              accessibilityHint="Consulte et règle les seuils des alertes du budget"
              variant="secondary"
              disabled={submitting}
              onPress={() => {
                setAlertBudgetId(budget.id);
              }}
            >
              Alertes du budget
            </ActionButton>
            <ActionButton
              accessibilityHint="Consulte les modifications enregistrées de ce budget"
              variant="secondary"
              disabled={submitting}
              onPress={() => {
                setHistoryBudget(budget);
              }}
            >
              Historique du budget
            </ActionButton>
            <ActionButton
              accessibilityHint="Calcule une estimation indicative depuis les dépenses déjà constatées"
              disabled={submitting || budget.status === "ARCHIVED"}
              onPress={() => void loadForecast(budget)}
              variant="secondary"
            >
              {updatingId === budget.id ? "Calcul de la prévision…" : "Prévision du budget"}
            </ActionButton>
            <ActionButton
              accessibilityHint="Compare les dépenses constatées avec la période précédente équivalente"
              disabled={submitting || budget.status === "ARCHIVED"}
              onPress={() => void loadComparison(budget)}
              variant="secondary"
            >
              {updatingId === budget.id ? "Calcul de la comparaison…" : "Comparer les périodes"}
            </ActionButton>
            {budget.scope === "CARD" || budget.scope === "COUNTRY" ? null : (
              <ActionButton
                accessibilityHint="Ouvre les dépenses effectivement retenues dans le suivi"
                disabled={submitting}
                variant="secondary"
                onPress={() => {
                  setExpenseBudget(budget);
                }}
              >
                Dépenses comptées
              </ActionButton>
            )}
            {budget.status !== "ARCHIVED" ? null : (
              <Text style={styles.text}>
                Archive en consultation : les dépenses sont recalculées sur les sources actuelles,
                pas un relevé financier figé.
              </Text>
            )}
            {budget.scope !== "PROJECT" ? null : (
              <ActionButton
                accessibilityHint="Consulte et classe les dépenses réelles du budget projet"
                disabled={submitting}
                onPress={() => {
                  setTransactionBudget(budget);
                }}
                variant="secondary"
              >
                Affecter des transactions
              </ActionButton>
            )}
            {budget.status === "ACTIVE" ? (
              <>
                <ActionButton
                  accessibilityHint="Met ce budget en pause"
                  disabled={submitting || updatingId === budget.id || access?.canService !== true}
                  onPress={() => void updateStatus(budget, "PAUSED")}
                  variant="secondary"
                >
                  Mettre en pause
                </ActionButton>
                <ActionButton
                  accessibilityHint="Archive ce budget"
                  disabled={submitting || updatingId === budget.id || access?.canService !== true}
                  onPress={() => void updateStatus(budget, "ARCHIVED")}
                  variant="secondary"
                >
                  Archiver
                </ActionButton>
              </>
            ) : null}
            {budget.status === "PAUSED" ? (
              <>
                <ActionButton
                  accessibilityHint="Reprend ce budget"
                  disabled={submitting || updatingId === budget.id || access?.canService !== true}
                  onPress={() => void updateStatus(budget, "ACTIVE")}
                  variant="secondary"
                >
                  Reprendre
                </ActionButton>
                <ActionButton
                  accessibilityHint="Archive ce budget"
                  disabled={submitting || updatingId === budget.id || access?.canService !== true}
                  onPress={() => void updateStatus(budget, "ARCHIVED")}
                  variant="secondary"
                >
                  Archiver
                </ActionButton>
              </>
            ) : null}
          </View>
        );
      })}
      {settingsBudgetId === null ? null : (
        <BudgetSettings
          key={settingsBudgetId}
          session={session}
          budgetId={settingsBudgetId}
          onClose={() => {
            setSettingsBudgetId(null);
          }}
          onChanged={load}
        />
      )}
      {expenseBudget === null ? null : (
        <BudgetExpenses
          key={expenseBudget.id}
          session={session}
          budget={expenseBudget}
          onClose={() => {
            setExpenseBudget(null);
          }}
        />
      )}
      {historyBudget === null ? null : (
        <BudgetHistory
          key={historyBudget.id}
          session={session}
          budget={historyBudget}
          onClose={() => {
            setHistoryBudget(null);
          }}
        />
      )}
      {alertBudgetId === null ? null : (
        <BudgetAlertSettings
          key={alertBudgetId}
          session={session}
          budgetId={alertBudgetId}
          onClose={() => {
            setAlertBudgetId(null);
          }}
        />
      )}
      {transactionBudget === null ? null : (
        <BudgetProjectTransactions
          session={session}
          budget={transactionBudget}
          onClose={() => {
            setTransactionBudget(null);
          }}
          onChanged={load}
        />
      )}
      {error === null ? null : <Text style={styles.error}>{error}</Text>}
    </ScrollView>
  );
}

function describeBudgetError(caught: unknown) {
  const message = caught instanceof Error ? caught.message : "";
  if (message.toLowerCase().includes("capability"))
    return "La création de budgets est désactivée. Activez « Budgets » et les nouvelles opérations dans Mansa Control.";
  return message || "Création impossible.";
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: typography.body },
  card: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  hero: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    justifyContent: "space-between",
    padding: spacing.md,
  },
  heroLabel: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  heroValue: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  sheetContent: { gap: spacing.md, paddingBottom: spacing.md },
  input: {
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.sm,
  },
  name: { color: colors.text, fontWeight: "700" },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  cardHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  cardHeading: { flex: 1, gap: 3 },
  period: { color: colors.textMuted, fontSize: typography.caption },
  statusPill: {
    backgroundColor: colors.success,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  statusPillMuted: { backgroundColor: colors.surfaceRaised },
  statusText: { color: colors.primaryText, fontSize: typography.caption, fontWeight: "800" },
  progressTrack: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.pill,
    height: 8,
    overflow: "hidden",
  },
  progressFill: { backgroundColor: colors.primary, borderRadius: radius.pill, height: "100%" },
  usageRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  percent: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
  label: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  text: { color: colors.textMuted },
  exceeded: { color: colors.danger, fontWeight: "700" },
  error: { color: colors.danger },
});
