import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { DimensionValue } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import {
  createClientBudget,
  getClientBudgetUsage,
  listClientBudgets,
  updateClientBudgetStatus,
  type ClientBudget,
  type ClientBudgetUsage,
} from "../api/budgets";
import { getWalletContext, formatMinorAmount } from "../api/wallet";
import { majorAmountToMinor } from "../api/transfers";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { DateField } from "../components/DateField";
import { FinanceActionSheet } from "../components/FinanceActionSheet";
import { expenseCategoryOptions } from "../constants/expense-categories";
import { colors, radius, spacing, typography } from "../theme/tokens";
export function BudgetsScreen({ session, connectionState }: ClientRuntime) {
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
  const openCreation = () => {
    const now = new Date();
    if (start.trim() === "") setStart(now.toISOString());
    if (end.trim() === "")
      setEnd(new Date(now.getFullYear(), now.getMonth() + 1, now.getDate()).toISOString());
    setError(null);
    setCreating(true);
  };
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    try {
      const [nextBudgets, usage] = await Promise.all([
        listClientBudgets(session),
        getClientBudgetUsage(session),
      ]);
      setBudgets(nextBudgets);
      setUsageByBudgetId(Object.fromEntries(usage.map((item) => [item.budgetId, item])));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Budgets indisponibles.");
    }
  }, [connectionState, session]);
  useEffect(() => {
    void load();
  }, [load]);
  const create = async () => {
    if (
      session === null ||
      title.trim() === "" ||
      (scope === "CATEGORY" && scopeValue.trim() === "") ||
      Number.isNaN(new Date(start).getTime()) ||
      new Date(end) <= new Date(start)
    ) {
      setError("Renseignez un budget, une limite et une période valide.");
      return;
    }
    try {
      const wallet = await getWalletContext(session);
      const limitAmount = majorAmountToMinor(limit, wallet.currencyCode);
      if (limitAmount === null) {
        setError("Saisissez une limite valide dans la devise de votre wallet.");
        return;
      }
      await createClientBudget(session, {
        title,
        scope: scope as ClientBudget["scope"],
        walletId: wallet.id,
        ...(scopeValue.trim() === "" ? {} : { scopeValue }),
        currencyCode: wallet.currencyCode,
        limitAmount,
        periodStart: new Date(start).toISOString(),
        periodEnd: new Date(end).toISOString(),
        countryCode: wallet.countryCode,
      });
      setTitle("");
      setLimit("");
      setScopeValue("");
      setCreating(false);
      await load();
    } catch (caught) {
      setError(describeBudgetError(caught));
    }
  };
  const updateStatus = async (budget: ClientBudget, status: ClientBudget["status"]) => {
    if (session === null) return;
    setUpdatingId(budget.id);
    try {
      await updateClientBudgetStatus(session, budget.id, status);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Mise à jour impossible.");
    } finally {
      setUpdatingId(null);
    }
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
        <ActionButton accessibilityHint="Ouvre la création d’un budget" onPress={openCreation}>
          Nouveau budget
        </ActionButton>
      </View>
      <FinanceActionSheet
        onClose={() => {
          setCreating(false);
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
            onChangeText={setTitle}
            placeholder="Ex. Transport"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={title}
          />
          <Text style={styles.label}>Périmètre</Text>
          <ScopeRow
            selected={scope}
            onSelect={(value) => {
              setScope(value);
              if (value === "CATEGORY") setScopeValue("");
            }}
          />
          {scope !== "CATEGORY" ? null : (
            <>
              <Text style={styles.label}>Catégorie</Text>
              <ScopeRow
                selected={scopeValue}
                onSelect={setScopeValue}
                options={expenseCategoryOptions}
              />
            </>
          )}
          <TextInput
            accessibilityLabel="Valeur du périmètre du budget"
            onChangeText={setScopeValue}
            placeholder={
              scope === "CATEGORY" ? "Choisissez une catégorie ci-dessus" : "Ex. marchand ou projet"
            }
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={scope === "CATEGORY" ? "" : scopeValue}
            editable={scope !== "CATEGORY"}
          />
          <TextInput
            accessibilityLabel="Limite du budget"
            keyboardType="numeric"
            onChangeText={setLimit}
            placeholder="Limite (ex. 25 000,50)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={limit}
          />
          <DateField accessibilityLabel="Début de période" onChange={setStart} value={start} />
          <DateField
            accessibilityLabel="Fin de période"
            {...(start.trim() === "" ? {} : { minimumDate: new Date(start) })}
            onChange={setEnd}
            value={end}
          />
          <ActionButton
            accessibilityHint="Crée un plafond de budget indicatif"
            onPress={() => void create()}
          >
            Créer le budget
          </ActionButton>
        </ScrollView>
      </FinanceActionSheet>
      {budgets?.map((budget) => {
        const usage = usageByBudgetId[budget.id];
        const usedPercent =
          usage === undefined || BigInt(usage.limitAmount) === 0n
            ? 0
            : Math.min(100, Number((BigInt(usage.spentAmount) * 100n) / BigInt(usage.limitAmount)));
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
                    Dépensé {formatMinorAmount(usage.spentAmount, budget.currencyCode)}
                  </Text>
                  <Text style={styles.percent}>{usedPercent}%</Text>
                </View>
                <Text style={usage.exceeded ? styles.exceeded : styles.text}>
                  {usage.exceeded
                    ? "Plafond dépassé"
                    : `Reste : ${formatMinorAmount(usage.remainingAmount, budget.currencyCode)}`}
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
            {budget.status === "ACTIVE" ? (
              <>
                <ActionButton
                  accessibilityHint="Met ce budget en pause"
                  disabled={updatingId === budget.id}
                  onPress={() => void updateStatus(budget, "PAUSED")}
                  variant="secondary"
                >
                  Mettre en pause
                </ActionButton>
                <ActionButton
                  accessibilityHint="Archive ce budget"
                  disabled={updatingId === budget.id}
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
                  disabled={updatingId === budget.id}
                  onPress={() => void updateStatus(budget, "ACTIVE")}
                  variant="secondary"
                >
                  Reprendre
                </ActionButton>
                <ActionButton
                  accessibilityHint="Archive ce budget"
                  disabled={updatingId === budget.id}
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
}: {
  selected: string;
  onSelect: (value: string) => void;
  options?: readonly { label: string; value: string }[];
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
          accessibilityState={{ selected: selected === option.value }}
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
