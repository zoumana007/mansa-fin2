import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { ClientSession } from "../api/client-session";
import {
  getBudgetProjectTransactions,
  setBudgetProjectTransaction,
  type BudgetProjectTransaction,
  type ClientBudget,
} from "../api/budgets";
import { formatWalletAmount } from "../api/wallet";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import { colors, spacing } from "../theme/tokens";
import { ActionButton } from "./ActionButton";
import { FinanceActionSheet } from "./FinanceActionSheet";

export function BudgetProjectTransactions({
  session,
  budget,
  onClose,
  onChanged,
}: {
  session: ClientSession;
  budget: ClientBudget;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [items, setItems] = useState<BudgetProjectTransaction[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [editable, setEditable] = useState(false);
  const [rights, setRights] = useState({ canAttach: false, canDetach: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const mutationBusy = useRef(false);
  const [gate] = useState(createDocumentRequestGate);
  const load = useCallback(
    async (after?: string, replace = false) => {
      if (busy.current && !replace) return;
      busy.current = true;
      const current = gate.begin("list");
      setLoading(true);
      setError(null);
      try {
        const page = await getBudgetProjectTransactions(session, budget, after);
        if (current()) {
          setItems((previous) => [
            ...new Map(
              [...(after === undefined ? [] : previous), ...page.items].map((item) => [
                item.transactionId,
                item,
              ]),
            ).values(),
          ]);
          setNextCursor(page.nextCursor);
          setEditable(page.editable);
          setRights({ canAttach: page.canAttach, canDetach: page.canDetach });
        }
      } catch (caught) {
        if (current())
          setError(caught instanceof Error ? caught.message : "Transactions non confirmées.");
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
  const select = async (item: BudgetProjectTransaction) => {
    if (
      busy.current ||
      mutationBusy.current ||
      !editable ||
      (item.selected ? !rights.canDetach : !rights.canAttach)
    )
      return;
    busy.current = true;
    mutationBusy.current = true;
    const current = gate.begin("mutation");
    gate.invalidate("list");
    setLoading(true);
    setError(null);
    let confirmed = false;
    try {
      await setBudgetProjectTransaction(session, budget.id, item.transactionId, !item.selected);
      confirmed = true;
    } catch (caught) {
      if (current())
        setError(
          caught instanceof Error ? caught.message : "Affectation non confirmée. Actualisez.",
        );
    } finally {
      mutationBusy.current = false;
      if (current()) {
        busy.current = false;
        setLoading(false);
      }
    }
    if (confirmed && current()) {
      await load();
      if (current()) await onChanged();
    }
  };
  return (
    <FinanceActionSheet
      visible
      title="Transactions du budget projet"
      onClose={() => {
        if (!mutationBusy.current) onClose();
      }}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.text}>
          Affectez des dépenses comptabilisées à ce budget. Cette classification ne déplace pas
          d’argent et ne modifie pas le montant déclaré du projet.
        </Text>
        <ActionButton
          accessibilityHint="Relit les affectations confirmées par le serveur"
          disabled={loading}
          onPress={() => {
            void load();
          }}
          variant="secondary"
        >
          Actualiser
        </ActionButton>
        {error === null ? null : <Text style={styles.error}>{error}</Text>}
        {loading ? <Text style={styles.text}>Chargement…</Text> : null}
        {!loading && !editable && error === null ? (
          <Text style={styles.text}>
            Consultation uniquement selon les droits actuels du budget.
          </Text>
        ) : null}
        {!loading && items.length === 0 && error === null ? (
          <Text style={styles.text}>Aucune dépense éligible sur ce compte et cette période.</Text>
        ) : null}
        {items.map((item) => (
          <View key={item.transactionId} style={styles.row}>
            <Text style={styles.text}>{item.description || "Transaction"}</Text>
            <Text style={styles.text}>
              {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(
                new Date(item.effectiveAt),
              )}
            </Text>
            <Text style={styles.text}>
              {formatWalletAmount(item.amount, budget.currencyCode, item.exactAmount)}
            </Text>
            <Text style={styles.text}>
              {item.selected ? "Affectée à ce budget" : "Non affectée"}
            </Text>
            <ActionButton
              accessibilityHint={
                item.selected
                  ? "Retire la classification sans annuler la transaction"
                  : "Classe cette dépense dans ce budget sans mouvement de fonds"
              }
              disabled={
                loading || !editable || (item.selected ? !rights.canDetach : !rights.canAttach)
              }
              onPress={() => {
                void select(item);
              }}
              variant="secondary"
            >
              {item.selected ? "Retirer" : "Affecter"}
            </ActionButton>
          </View>
        ))}
        {nextCursor === null ? null : (
          <ActionButton
            accessibilityHint="Charge les dépenses éligibles suivantes"
            disabled={loading}
            onPress={() => {
              void load(nextCursor);
            }}
            variant="secondary"
          >
            Voir plus
          </ActionButton>
        )}
      </ScrollView>
    </FinanceActionSheet>
  );
}
const styles = StyleSheet.create({
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  row: { gap: spacing.sm, paddingVertical: spacing.sm },
  text: { color: colors.text },
  error: { color: colors.danger },
});
