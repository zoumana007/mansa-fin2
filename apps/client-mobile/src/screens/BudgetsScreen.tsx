import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { DimensionValue } from "react-native";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  getClientBudgetUsage,
  getClientBudgetWallet,
  getClientBudgetMerchants,
  getClientBudgetGroups,
  getClientBudgetProjects,
  type ClientBudgetSource,
  listClientBudgets,
  updateClientBudgetStatus,
  type ClientBudget,
  type ClientBudgetUsage,
} from "../api/budgets";
import { formatMinorAmount, formatWalletAmount } from "../api/wallet";
import { majorAmountToMinor } from "../api/transfers";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { DateField } from "../components/DateField";
import { FinanceActionSheet } from "../components/FinanceActionSheet";
import { BudgetProjectTransactions } from "../components/BudgetProjectTransactions";
import { BudgetAlertSettings } from "../components/BudgetAlertSettings";
import { BudgetSettings } from "../components/BudgetSettings";
import { expenseCategoryOptions } from "../constants/expense-categories";
import { colors, radius, spacing, typography } from "../theme/tokens";
import { createBudgetJourney } from "../utils/budget-journey";
import { budgetUsedPercent } from "../utils/budget-usage";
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
  const [title, setTitle] = useState("");
  const [scope, setScope] = useState("CATEGORY");
  const [scopeValue, setScopeValue] = useState("");
  const [limit, setLimit] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [transactionBudget, setTransactionBudget] = useState<ClientBudget | null>(null);
  const [alertBudgetId, setAlertBudgetId] = useState<string | null>(null);
  const [settingsBudgetId, setSettingsBudgetId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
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
    const now = new Date();
    if (start.trim() === "") setStart(now.toISOString());
    if (end.trim() === "")
      setEnd(new Date(now.getFullYear(), now.getMonth() + 1, now.getDate()).toISOString());
    setError(null);
    setCreating(true);
  };
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    const current = journey.beginRead();
    setLoading(true);
    try {
      const [nextBudgets, usage] = await Promise.all([
        listClientBudgets(session),
        getClientBudgetUsage(session),
      ]);
      if (current()) {
        setBudgets(nextBudgets);
        setUsageByBudgetId(Object.fromEntries(usage.map((item) => [item.budgetId, item])));
      }
    } catch (caught) {
      if (current()) setError(caught instanceof Error ? caught.message : "Budgets indisponibles.");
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
      const limitAmount = majorAmountToMinor(limit, wallet.currencyCode);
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
      setCreating(false);
      await load();
    });
  };
  const updateStatus = async (budget: ClientBudget, status: ClientBudget["status"]) => {
    if (session === null) return;
    await mutate(async (current) => {
      setUpdatingId(budget.id);
      await updateClientBudgetStatus(session, budget.id, status);
      if (!current()) return;
      await load();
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
          disabled={submitting}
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
          <Text style={styles.label}>Périmètre</Text>
          <ScopeRow
            disabled={submitting}
            selected={scope}
            onSelect={(value) => {
              setScope(value);
              setScopeValue("");
            }}
          />
          {scope !== "CATEGORY" ? null : (
            <>
              <Text style={styles.label}>Catégorie</Text>
              <ScopeRow
                disabled={submitting}
                selected={scopeValue}
                onSelect={setScopeValue}
                options={expenseCategoryOptions}
              />
            </>
          )}
          {!creating ||
          (scope !== "MERCHANT" && scope !== "GROUP" && scope !== "PROJECT") ? null : (
            <BudgetSourcePicker
              key={scope}
              kind={scope}
              session={session}
              selected={scopeValue}
              disabled={submitting}
              onSelect={setScopeValue}
            />
          )}
          {scope === "MERCHANT" || scope === "GROUP" || scope === "PROJECT" ? null : (
            <TextInput
              accessibilityLabel="Valeur du périmètre du budget"
              onChangeText={setScopeValue}
              placeholder={
                scope === "CATEGORY"
                  ? "Choisissez une catégorie ci-dessus"
                  : "Ex. marchand ou projet"
              }
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              value={scope === "CATEGORY" ? "" : scopeValue}
              editable={!submitting && scope !== "CATEGORY"}
            />
          )}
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
          <DateField
            accessibilityLabel="Début de période"
            onChange={(value) => {
              if (!journey.isBusy()) setStart(value);
            }}
            value={start}
          />
          <DateField
            accessibilityLabel="Fin de période"
            {...(start.trim() === "" ? {} : { minimumDate: new Date(start) })}
            onChange={(value) => {
              if (!journey.isBusy()) setEnd(value);
            }}
            value={end}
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
      {!loading && budgets?.length === 0 ? (
        <ContentState message="Aucun budget pour le moment." state="empty" />
      ) : null}
      {budgets?.map((budget) => {
        const usage = usageByBudgetId[budget.id];
        const usedPercent = budgetUsedPercent(usage);
        return (
          <View key={budget.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeading}>
                <Text style={styles.name}>{budget.title}</Text>
                <Text style={styles.period}>
                  {new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(
                    new Date(budget.periodStart),
                  )}{" "}
                  —{" "}
                  {new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(
                    new Date(budget.periodEnd),
                  )}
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
            {budget.scope !== "PROJECT" ? null : (
              <ActionButton
                accessibilityHint="Consulte et classe les dépenses réelles du budget projet"
                disabled={submitting}
                onPress={() => {
                  setTransactionBudget(budget);
                }}
                variant="secondary"
              >
                Transactions du budget
              </ActionButton>
            )}
            {budget.status === "ACTIVE" ? (
              <>
                <ActionButton
                  accessibilityHint="Met ce budget en pause"
                  disabled={submitting || updatingId === budget.id}
                  onPress={() => void updateStatus(budget, "PAUSED")}
                  variant="secondary"
                >
                  Mettre en pause
                </ActionButton>
                <ActionButton
                  accessibilityHint="Archive ce budget"
                  disabled={submitting || updatingId === budget.id}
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
                  disabled={submitting || updatingId === budget.id}
                  onPress={() => void updateStatus(budget, "ACTIVE")}
                  variant="secondary"
                >
                  Reprendre
                </ActionButton>
                <ActionButton
                  accessibilityHint="Archive ce budget"
                  disabled={submitting || updatingId === budget.id}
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

function BudgetSourcePicker({
  kind,
  session,
  selected,
  disabled,
  onSelect,
}: {
  kind: "MERCHANT" | "GROUP" | "PROJECT";
  session: ClientSession;
  selected: string;
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  const [items, setItems] = useState<ClientBudgetSource[]>([]);
  const [after, setAfter] = useState<string | undefined>(undefined);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    const getSources =
      kind === "GROUP"
        ? getClientBudgetGroups
        : kind === "PROJECT"
          ? getClientBudgetProjects
          : getClientBudgetMerchants;
    void getSources(session, after)
      .then((page) => {
        if (!current) return;
        setItems((previous) => {
          const combined = new Map(
            (after === undefined ? [] : previous).map((item) => [item.id, item]),
          );
          for (const item of page.items) combined.set(item.id, item);
          return [...combined.values()];
        });
        setNextCursor(page.nextCursor);
      })
      .catch((caught: unknown) => {
        if (current) setError(describeBudgetError(caught));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [session, after, retry, kind]);
  return (
    <View>
      <Text style={styles.label}>
        {kind === "GROUP"
          ? "Mes groupes de dépenses"
          : kind === "PROJECT"
            ? "Mes projets dans cette devise"
            : "Commerçants déjà payés depuis ce compte"}
      </Text>
      {kind === "PROJECT" ? (
        <Text style={styles.label}>
          Seules les transactions que vous affectez explicitement à ce budget sont comptées.
        </Text>
      ) : null}
      {kind === "GROUP" ? (
        <Text style={styles.label}>
          Suit les débits de ce compte liés au groupe, pas les dettes ni les dépenses des autres
          membres.
        </Text>
      ) : null}
      <ScopeRow
        selected={selected}
        disabled={disabled || loading}
        onSelect={onSelect}
        options={items.map((item) => ({ label: item.name, value: item.id }))}
      />
      {loading ? <Text style={styles.label}>Chargement…</Text> : null}
      {!loading && error === null && items.length === 0 ? (
        <Text style={styles.label}>
          {kind === "PROJECT"
            ? "Aucun projet accessible dans cette devise."
            : kind === "GROUP"
              ? "Aucun groupe accessible pour ce compte."
              : "Aucun paiement commerçant confirmé sur ce compte."}
        </Text>
      ) : null}
      {error === null ? null : (
        <>
          <Text style={styles.error}>{error}</Text>
          <ActionButton
            accessibilityHint="Recharge les sources accessibles du budget"
            disabled={disabled || loading}
            onPress={() => {
              setRetry((value) => value + 1);
            }}
            variant="secondary"
          >
            Réessayer
          </ActionButton>
        </>
      )}
      {nextCursor === null || error !== null ? null : (
        <ActionButton
          accessibilityHint="Charge la page suivante des sources du budget"
          disabled={disabled || loading}
          onPress={() => {
            setAfter(nextCursor);
          }}
          variant="secondary"
        >
          {kind === "PROJECT"
            ? "Voir plus de projets"
            : kind === "GROUP"
              ? "Voir plus de groupes"
              : "Voir plus de commerçants"}
        </ActionButton>
      )}
    </View>
  );
}

function describeBudgetError(caught: unknown) {
  const message = caught instanceof Error ? caught.message : "";
  if (message.toLowerCase().includes("capability"))
    return "La création de budgets est désactivée. Activez « Budgets » et les nouvelles opérations dans Mansa Control.";
  return message || "Création impossible.";
}

const budgetScopeOptions = [
  { label: "Catégorie", value: "CATEGORY" },
  { label: "Période", value: "PERIOD" },
  { label: "Marchand", value: "MERCHANT" },
  { label: "Carte", value: "CARD" },
  { label: "Projet", value: "PROJECT" },
  { label: "Groupe", value: "GROUP" },
  { label: "Pays", value: "COUNTRY" },
] as const;

function ScopeRow({
  selected,
  onSelect,
  options = budgetScopeOptions,
  disabled = false,
}: {
  selected: string;
  onSelect: (value: string) => void;
  options?: readonly { label: string; value: string }[];
  disabled?: boolean;
}) {
  return (
    <ScrollView
      contentContainerStyle={styles.scopeRow}
      horizontal
      showsHorizontalScrollIndicator={false}
    >
      {options.map((option) => (
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ selected: selected === option.value, disabled }}
          disabled={disabled}
          key={option.value}
          onPress={() => {
            onSelect(option.value);
          }}
          style={[styles.scope, selected === option.value && styles.scopeSelected]}
        >
          <Text style={[styles.scopeText, selected === option.value && styles.scopeTextSelected]}>
            {option.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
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
  scopeRow: { gap: spacing.sm },
  scope: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  scopeSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  scopeText: { color: colors.text, fontSize: typography.caption, fontWeight: "700" },
  scopeTextSelected: { color: colors.primaryText },
  text: { color: colors.textMuted },
  exceeded: { color: colors.danger, fontWeight: "700" },
  error: { color: colors.danger },
});
