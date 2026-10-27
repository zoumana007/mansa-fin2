import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import {
  budgetHistoryLabels,
  getBudgetHistory,
  type BudgetHistoryItem,
  type ClientBudget,
} from "../api/budgets";
import type { ClientSession } from "../api/client-session";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import { budgetHistoryDetails } from "../utils/budget-history";
import { colors, spacing, typography } from "../theme/tokens";
import { ActionButton } from "./ActionButton";
import { FinanceActionSheet } from "./FinanceActionSheet";

export function BudgetHistory({
  session,
  budget,
  onClose,
}: {
  session: ClientSession;
  budget: ClientBudget;
  onClose: () => void;
}) {
  const [items, setItems] = useState<BudgetHistoryItem[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [updated, setUpdated] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gate] = useState(createDocumentRequestGate);
  const busy = useRef(false);
  const load = useCallback(
    async (after?: string, replace = false) => {
      if (busy.current && !replace) return;
      busy.current = true;
      const current = gate.begin("list");
      setLoading(true);
      setError(null);
      try {
        const page = await getBudgetHistory(session, budget, after);
        if (!current()) return;
        setItems((previous) => [
          ...new Map(
            [...(after === undefined ? [] : previous), ...page.items].map((item) => [
              item.id,
              item,
            ]),
          ).values(),
        ]);
        setNext(page.nextCursor);
        setUpdated(page.calculatedAt);
      } catch (caught) {
        if (current()) {
          setError(caught instanceof Error ? caught.message : "Historique non confirmé.");
          setNext(null);
        }
      } finally {
        if (current()) {
          busy.current = false;
          setLoading(false);
        }
      }
    },
    [session, budget, gate],
  );
  useEffect(() => {
    void load(undefined, true);
    return () => {
      gate.invalidate();
    };
  }, [load, gate]);
  const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
  return (
    <FinanceActionSheet visible title="Historique du budget" onClose={onClose}>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
        <Text style={{ color: colors.text }}>{budget.title}</Text>
        <Text style={{ color: colors.textMuted }}>
          Modifications enregistrées, sans mouvement d’argent. Les opérations antérieures à la
          journalisation peuvent ne pas apparaître. Ce journal n’est pas un relevé de compte.
        </Text>
        <ActionButton
          accessibilityHint="Relit l’historique depuis le début"
          variant="secondary"
          disabled={loading}
          onPress={() => {
            void load();
          }}
        >
          Actualiser
        </ActionButton>
        {updated === null ? null : (
          <Text style={{ color: colors.textMuted }}>
            Actualisé le {date.format(new Date(updated))}
          </Text>
        )}
        {error === null ? null : (
          <Text style={{ color: colors.danger }}>
            {error}
            {items.length === 0 ? "" : " Les résultats précédents ne sont pas actualisés."}
          </Text>
        )}
        {loading ? <Text style={{ color: colors.text }}>Chargement…</Text> : null}
        {!loading && error === null && items.length === 0 ? (
          <Text style={{ color: colors.textMuted }}>Aucune modification enregistrée.</Text>
        ) : null}
        {items.map((item) => (
          <View
            key={item.id}
            style={{
              gap: spacing.xs,
              borderBottomColor: colors.border,
              borderBottomWidth: 1,
              paddingBottom: spacing.md,
            }}
          >
            <Text
              accessibilityRole="header"
              style={{ color: colors.text, fontSize: typography.body }}
            >
              {budgetHistoryLabels[item.action]}
            </Text>
            <Text style={{ color: colors.textMuted }}>
              {date.format(new Date(item.occurredAt))}
            </Text>
            {budgetHistoryDetails(item, budget.currencyCode).map((line) => (
              <Text key={line} style={{ color: colors.text }}>
                {line}
              </Text>
            ))}
          </View>
        ))}
        {next === null ? null : (
          <ActionButton
            accessibilityHint="Charge les modifications plus anciennes"
            variant="secondary"
            disabled={loading}
            onPress={() => {
              void load(next);
            }}
          >
            Voir les précédentes
          </ActionButton>
        )}
      </ScrollView>
    </FinanceActionSheet>
  );
}
