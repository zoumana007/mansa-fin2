import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import {
  getBudgetExpenses,
  type ClientBudget,
  type BudgetProjectTransaction,
} from "../api/budgets";
import type { ClientSession } from "../api/client-session";
import { formatWalletAmount } from "../api/wallet";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import { colors, spacing } from "../theme/tokens";
import { ActionButton } from "./ActionButton";
import { FinanceActionSheet } from "./FinanceActionSheet";
import { BudgetExport } from "./BudgetExport";

export function BudgetExpenses({
  session,
  budget,
  onClose,
}: {
  session: ClientSession;
  budget: ClientBudget;
  onClose: () => void;
}) {
  const [items, setItems] = useState<Omit<BudgetProjectTransaction, "selected">[]>([]),
    [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState<string | null>(null),
    [updated, setUpdated] = useState<string | null>(null);
  const revision = useRef<number | undefined>(undefined),
    busy = useRef(false);
  const [gate] = useState(createDocumentRequestGate);
  const load = useCallback(
    async (after?: string, replace = false) => {
      if (busy.current && !replace) return;
      busy.current = true;
      const current = gate.begin("list");
      setLoading(true);
      setError(null);
      try {
        const page = await getBudgetExpenses(
          session,
          budget,
          after,
          after === undefined ? undefined : revision.current,
        );
        if (current()) {
          revision.current = page.revision;
          setItems((previous) => [
            ...new Map(
              [...(after === undefined ? [] : previous), ...page.items].map((item) => [
                item.transactionId,
                item,
              ]),
            ).values(),
          ]);
          setNext(page.nextCursor);
          setUpdated(page.calculatedAt);
        }
      } catch (caught) {
        if (current()) {
          setError(caught instanceof Error ? caught.message : "Dépenses non confirmées.");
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
  const dates = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
  return (
    <FinanceActionSheet visible title="Dépenses comptées" onClose={onClose}>
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
        <Text style={{ color: colors.text }}>
          {budget.title}. Montants retenus par le calcul du budget, pas nécessairement la totalité
          d’une transaction répartie.
        </Text>
        <BudgetExport key={budget.id} session={session} budgetId={budget.id} />
        <ActionButton
          accessibilityHint="Recalcule la liste depuis le début"
          disabled={loading}
          variant="secondary"
          onPress={() => {
            void load();
          }}
        >
          Actualiser
        </ActionButton>
        {updated === null ? null : (
          <Text style={{ color: colors.textMuted }}>
            Calcul du {dates.format(new Date(updated))}
          </Text>
        )}
        {error === null ? null : (
          <Text style={{ color: colors.danger }}>
            {error} Les résultats précédents ne sont pas actualisés.
          </Text>
        )}
        {loading ? <Text style={{ color: colors.text }}>Chargement…</Text> : null}
        {!loading && error === null && items.length === 0 ? (
          <Text style={{ color: colors.textMuted }}>
            {next === null
              ? "Aucune dépense retenue dans cette période."
              : "Aucune dépense retenue dans cette tranche. Consultez la suite."}
          </Text>
        ) : null}
        {items.map((item) => (
          <View key={item.transactionId} style={{ gap: spacing.xs }}>
            <Text style={{ color: colors.text }}>{item.description || "Transaction"}</Text>
            <Text style={{ color: colors.textMuted }}>
              {dates.format(new Date(item.effectiveAt))}
            </Text>
            <Text style={{ color: colors.text }}>
              {formatWalletAmount(item.amount, budget.currencyCode, item.exactAmount)}
            </Text>
          </View>
        ))}
        {next === null ? null : (
          <ActionButton
            accessibilityHint="Charge la tranche suivante des opérations de ce compte"
            disabled={loading}
            variant="secondary"
            onPress={() => {
              void load(next);
            }}
          >
            Voir la suite
          </ActionButton>
        )}
      </ScrollView>
    </FinanceActionSheet>
  );
}
