import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { createClientBudget, getClientBudgetUsage, listClientBudgets, updateClientBudgetStatus, type ClientBudget, type ClientBudgetUsage } from "../api/budgets";
import { getWalletContext, formatMinorAmount } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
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
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    try {
      const [nextBudgets, usage] = await Promise.all([listClientBudgets(session), getClientBudgetUsage(session)]);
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
      !/^\d+$/.test(limit) ||
      Number.isNaN(new Date(start).getTime()) ||
      new Date(end) <= new Date(start)
    ) {
      setError("Renseignez un budget, une limite et une période valide.");
      return;
    }
    try {
      const wallet = await getWalletContext(session);
      await createClientBudget(session, {
        title,
        scope: scope as ClientBudget["scope"],
        ...(scopeValue.trim() === "" ? {} : { scopeValue }),
        currencyCode: wallet.currencyCode,
        limitAmount: limit,
        periodStart: new Date(start).toISOString(),
        periodEnd: new Date(end).toISOString(),
        countryCode: wallet.countryCode,
      });
      setTitle("");
      setLimit("");
      setScopeValue("");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création impossible.");
    }
  };
  const updateStatus = async (budget: ClientBudget, status: ClientBudget["status"]) => { if (session === null) return; setUpdatingId(budget.id); try { await updateClientBudgetStatus(session, budget.id, status); await load(); } catch (caught) { setError(caught instanceof Error ? caught.message : "Mise à jour impossible."); } finally { setUpdatingId(null); } };
  if (session === null)
    return <ContentState message="Connectez-vous pour gérer vos budgets." state="empty" />;
  if (connectionState !== "online")
    return <ContentState message="Les budgets nécessitent une connexion." state="empty" />;
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Budgets</Text>
      <Text style={styles.subtitle}>Plafonds de planification, sans blocage automatique.</Text>
      <View style={styles.card}>
        <TextInput
          accessibilityLabel="Titre du budget"
          onChangeText={setTitle}
          placeholder="Ex. Transport"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={title}
        />
        <TextInput
          accessibilityLabel="Périmètre du budget"
          onChangeText={setScope}
          placeholder="CATEGORY"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={scope}
        />
        <TextInput
          accessibilityLabel="Valeur du périmètre du budget"
          onChangeText={setScopeValue}
          placeholder="Ex. transport, marchand ou projet"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={scopeValue}
        />
        <TextInput
          accessibilityLabel="Limite du budget"
          keyboardType="numeric"
          onChangeText={setLimit}
          placeholder="Limite en unité mineure"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={limit}
        />
        <TextInput
          accessibilityLabel="Début de période"
          onChangeText={setStart}
          placeholder="2027-01-01T00:00:00Z"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={start}
        />
        <TextInput
          accessibilityLabel="Fin de période"
          onChangeText={setEnd}
          placeholder="2027-02-01T00:00:00Z"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={end}
        />
        <ActionButton accessibilityHint="Crée un plafond de budget indicatif" onPress={() => void create()}>Créer le budget</ActionButton>
      </View>
      {budgets?.map((budget) => (
        <View key={budget.id} style={styles.card}>
          <Text style={styles.name}>{budget.title}</Text>
          <Text style={styles.text}>
            {budget.scope} · {formatMinorAmount(budget.limitAmount, budget.currencyCode)}
          </Text>
          {budget.scopeValue === null ? null : <Text style={styles.text}>{budget.scopeValue}</Text>}
          <Text style={styles.text}>
            {new Date(budget.periodStart).toLocaleDateString()} —{" "}
            {new Date(budget.periodEnd).toLocaleDateString()}
          </Text>
          <Text style={styles.text}>{budget.status === "ACTIVE" ? "Actif" : budget.status === "PAUSED" ? "En pause" : "Archivé"}</Text>
          {usageByBudgetId[budget.id] === undefined ? null : <>
            <Text style={styles.text}>Dépensé : {formatMinorAmount(usageByBudgetId[budget.id].spentAmount, budget.currencyCode)} sur {formatMinorAmount(usageByBudgetId[budget.id].limitAmount, budget.currencyCode)}</Text>
            <Text style={usageByBudgetId[budget.id].exceeded ? styles.exceeded : styles.text}>{usageByBudgetId[budget.id].exceeded ? "Plafond dépassé" : `Reste : ${formatMinorAmount(usageByBudgetId[budget.id].remainingAmount, budget.currencyCode)}`}</Text>
          </>}
          {budget.status === "ACTIVE" ? <><ActionButton accessibilityHint="Met ce budget en pause" disabled={updatingId === budget.id} onPress={() => void updateStatus(budget, "PAUSED")} variant="secondary">Mettre en pause</ActionButton><ActionButton accessibilityHint="Archive ce budget" disabled={updatingId === budget.id} onPress={() => void updateStatus(budget, "ARCHIVED")} variant="secondary">Archiver</ActionButton></> : null}
          {budget.status === "PAUSED" ? <><ActionButton accessibilityHint="Reprend ce budget" disabled={updatingId === budget.id} onPress={() => void updateStatus(budget, "ACTIVE")} variant="secondary">Reprendre</ActionButton><ActionButton accessibilityHint="Archive ce budget" disabled={updatingId === budget.id} onPress={() => void updateStatus(budget, "ARCHIVED")} variant="secondary">Archiver</ActionButton></> : null}
        </View>
      ))}
      {error === null ? null : <Text style={styles.error}>{error}</Text>}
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
  input: {
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.sm,
  },
  name: { color: colors.text, fontWeight: "700" },
  text: { color: colors.textMuted },
  exceeded: { color: colors.danger, fontWeight: "700" },
  error: { color: colors.danger },
});
