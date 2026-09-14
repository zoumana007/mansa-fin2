import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { formatMinorAmount, getWalletSnapshot, type WalletHistoryEntry } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";
import { filterWalletHistory } from "../utils/wallet-history";
import type { WalletHistoryDirectionFilter, WalletHistorySort } from "../utils/wallet-history";
import { listClientTransactionCategories, setClientTransactionCategory, type ClientTransactionCategory } from "../api/transaction-categories";

const periodOptions = [
  { label: "Tout", value: null },
  { label: "7 jours", value: 7 },
  { label: "30 jours", value: 30 },
  { label: "90 jours", value: 90 },
] as const;

const expenseCategoryOptions = [
  { label: "Alimentation", value: "alimentation" },
  { label: "Transport", value: "transport" },
  { label: "Logement", value: "logement" },
  { label: "Loisirs", value: "loisirs" },
  { label: "Santé", value: "santé" },
  { label: "Études", value: "études" },
  { label: "Famille", value: "famille" },
  { label: "Abonnements", value: "abonnements" },
  { label: "Voyages", value: "voyages" },
  { label: "Autres", value: "autres" },
] as const;

export function WalletHistoryScreen({
  connectionState,
  onBack,
  session,
  showBack = true,
}: ClientRuntime & { onBack: () => void; showBack?: boolean }) {
  const [entries, setEntries] = useState<WalletHistoryEntry[] | null>(null);
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState<WalletHistoryDirectionFilter>("ALL");
  const [operationType, setOperationType] = useState("ALL");
  const [periodDays, setPeriodDays] = useState<number | null>(null);
  const [sort, setSort] = useState<WalletHistorySort>("NEWEST");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Record<string, ClientTransactionCategory>>({});
  const [updatingCategoryId, setUpdatingCategoryId] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      const [snapshot, categoryList] = await Promise.all([getWalletSnapshot(session), listClientTransactionCategories(session)]);
      setEntries(snapshot.history); setCategories(Object.fromEntries(categoryList.map((category) => [category.transactionId, category])));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Historique impossible à charger.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);
  const setCategory = async (transactionId: string, category: string) => { if (session === null) return; setUpdatingCategoryId(transactionId); try { const updated = await setClientTransactionCategory(session, transactionId, category); setCategories((current) => ({ ...current, [transactionId]: updated })); } catch (caught) { setError(caught instanceof Error ? caught.message : "Catégorie impossible à enregistrer."); } finally { setUpdatingCategoryId(null); } };
  useEffect(() => {
    void load();
  }, [load]);
  const operationTypes = useMemo(
    () => Array.from(new Set((entries ?? []).map((entry) => entry.transaction.type))).toSorted(),
    [entries],
  );
  const filtered = useMemo(
    () => filterWalletHistory(entries ?? [], { direction, operationType, periodDays, query, sort }),
    [direction, entries, operationType, periodDays, query, sort],
  );
  if (session === null)
    return <ContentState message="Connectez-vous pour consulter votre historique." state="empty" />;
  if (connectionState !== "online")
    return (
      <ContentState
        message="L’historique nécessite une connexion afin d’éviter une information périmée."
        state="empty"
      />
    );
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Historique du wallet
      </Text>
      <TextInput
        accessibilityLabel="Rechercher une transaction"
        onChangeText={setQuery}
        placeholder="Référence, libellé ou montant"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={query}
      />
      <Text style={styles.filterLabel}>Période</Text>
      <FilterRow
        options={periodOptions.map((option) => ({
          label: option.label,
          value: String(option.value),
        }))}
        selected={String(periodDays)}
        onSelect={(value) => {
          setPeriodDays(value === "null" ? null : Number(value));
        }}
      />
      <Text style={styles.filterLabel}>Mouvement</Text>
      <FilterRow
        options={[
          { label: "Tous", value: "ALL" },
          { label: "Entrées", value: "CREDIT" },
          { label: "Sorties", value: "DEBIT" },
        ]}
        selected={direction}
        onSelect={(value) => {
          setDirection(value as WalletHistoryDirectionFilter);
        }}
      />
      {operationTypes.length === 0 ? null : (
        <>
          <Text style={styles.filterLabel}>Type</Text>
          <FilterRow
            options={[
              { label: "Tous", value: "ALL" },
              ...operationTypes.map((type) => ({ label: type, value: type })),
            ]}
            selected={operationType}
            onSelect={setOperationType}
          />
        </>
      )}
      <Text style={styles.filterLabel}>Tri</Text>
      <FilterRow
        options={[
          { label: "Récentes", value: "NEWEST" },
          { label: "Anciennes", value: "OLDEST" },
          { label: "Montant ↓", value: "AMOUNT_DESC" },
          { label: "Montant ↑", value: "AMOUNT_ASC" },
        ]}
        selected={sort}
        onSelect={(value) => {
          setSort(value as WalletHistorySort);
        }}
      />
      <ActionButton
        accessibilityHint="Recharge l’historique depuis Mansa"
        disabled={loading}
        onPress={() => void load()}
      >
        {loading ? "Actualisation…" : "Actualiser"}
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      {entries === null && loading ? (
        <ContentState message="Chargement de l’historique…" state="loading" />
      ) : filtered.length === 0 ? (
        <ContentState message="Aucune transaction ne correspond à cette recherche." state="empty" />
      ) : (
        filtered.map((entry) => (
          <View key={entry.id} style={styles.card}>
            <Text style={styles.heading}>{entry.transaction.description || entry.label}</Text>
            <Text style={entry.direction === "CREDIT" ? styles.credit : styles.debit}>
              {entry.direction === "CREDIT" ? "+" : "−"}
              {formatMinorAmount(entry.amount, entry.currencyCode)}
            </Text>
            <Text style={styles.body}>
              {new Date(entry.transaction.effectiveAt).toLocaleString()}
            </Text>
            <Text selectable style={styles.body}>
              Référence :{" "}
              {entry.reference ?? entry.transaction.businessReference ?? "Non disponible"}
            </Text>
            {entry.direction !== "DEBIT" ? null : <>
              <Text style={styles.body}>Catégorie : {categories[entry.transaction.id]?.category ?? "Non définie"}</Text>
              <FilterRow options={expenseCategoryOptions} selected={categories[entry.transaction.id]?.category ?? ""} onSelect={(category) => { void setCategory(entry.transaction.id, category); }} />
              {updatingCategoryId === entry.transaction.id ? <Text style={styles.body}>Enregistrement…</Text> : null}
            </>}
          </View>
        ))
      )}
      {!showBack ? null : (
        <ActionButton
          accessibilityHint="Revient à l’accueil Mansa"
          onPress={onBack}
          variant="secondary"
        >
          Retour à l’accueil
        </ActionButton>
      )}
    </ScrollView>
  );
}

function FilterRow({
  onSelect,
  options,
  selected,
}: {
  onSelect: (value: string) => void;
  options: readonly { label: string; value: string }[];
  selected: string;
}) {
  return (
    <ScrollView
      contentContainerStyle={styles.filterRow}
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
          style={[styles.chip, selected === option.value && styles.chipSelected]}
        >
          <Text style={[styles.chipText, selected === option.value && styles.chipTextSelected]}>
            {option.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  filterLabel: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  filterRow: { gap: spacing.sm },
  chip: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: typography.caption, fontWeight: "700" },
  chipTextSelected: { color: colors.primaryText },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  heading: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  credit: { color: colors.focus, fontSize: typography.heading, fontWeight: "800" },
  debit: { color: colors.danger, fontSize: typography.heading, fontWeight: "800" },
});
