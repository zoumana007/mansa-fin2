import { useEffect, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";
import type { ClientSession } from "../api/client-session";
import {
  getClientBudgetGroups,
  getClientBudgetMerchants,
  getClientBudgetProjects,
  type ClientBudget,
  type ClientBudgetSource,
} from "../api/budgets";
import { expenseCategoryOptions } from "../constants/expense-categories";
import { colors, radius, spacing } from "../theme/tokens";
import { ActionButton } from "./ActionButton";

export const budgetScopeOptions = [
  { label: "Catégorie", value: "CATEGORY" },
  { label: "Période", value: "PERIOD" },
  { label: "Commerçant", value: "MERCHANT" },
  { label: "Carte", value: "CARD" },
  { label: "Projet", value: "PROJECT" },
  { label: "Groupe", value: "GROUP" },
  { label: "Pays", value: "COUNTRY" },
] as const;
export const editableBudgetScope = (
  scope: ClientBudget["scope"],
): scope is Exclude<ClientBudget["scope"], "CARD" | "COUNTRY"> =>
  scope !== "CARD" && scope !== "COUNTRY";

export function BudgetChoiceRow({
  selected,
  options,
  disabled,
  onSelect,
}: {
  selected: string;
  options: readonly { label: string; value: string }[];
  disabled: boolean;
  onSelect: (value: string) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: spacing.sm }}
    >
      {options.map((option) => (
        <MotionPressable
          key={option.value}
          accessibilityRole="radio"
          accessibilityLabel={option.label}
          accessibilityState={{ checked: selected === option.value }}
          disabled={disabled}
          onPress={() => {
            if (!disabled) onSelect(option.value);
          }}
          style={{
            minHeight: 44,
            justifyContent: "center",
            paddingHorizontal: spacing.md,
            borderRadius: radius.pill,
            borderWidth: 1,
            borderColor: selected === option.value ? colors.text : colors.border,
            backgroundColor: colors.surfaceGlass,
          }}
        >
          <Text style={{ color: colors.text }}>{option.label}</Text>
        </MotionPressable>
      ))}
    </ScrollView>
  );
}

export function BudgetScopePicker({
  session,
  walletId = session.payerWalletId,
  scope,
  scopeValue,
  disabled,
  allowUnresolved = false,
  onChange,
}: {
  session: ClientSession;
  walletId?: string;
  scope: ClientBudget["scope"];
  scopeValue: string;
  disabled: boolean;
  allowUnresolved?: boolean;
  onChange: (scope: ClientBudget["scope"], value: string) => void;
}) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ color: colors.text }}>Périmètre</Text>
      <BudgetChoiceRow
        selected={scope}
        options={
          allowUnresolved
            ? budgetScopeOptions
            : budgetScopeOptions.filter((option) => editableBudgetScope(option.value))
        }
        disabled={disabled}
        onSelect={(next) => {
          onChange(next as ClientBudget["scope"], "");
        }}
      />
      {scope === "CATEGORY" ? (
        <BudgetChoiceRow
          selected={scopeValue}
          options={expenseCategoryOptions}
          disabled={disabled}
          onSelect={(value) => {
            onChange(scope, value);
          }}
        />
      ) : null}
      {scope === "MERCHANT" || scope === "PROJECT" || scope === "GROUP" ? (
        <Sources
          key={`${scope}:${walletId}`}
          session={session}
          walletId={walletId}
          kind={scope}
          selected={scopeValue}
          disabled={disabled}
          onSelect={(value) => {
            onChange(scope, value);
          }}
        />
      ) : null}
      {scope === "CARD" || scope === "COUNTRY" ? (
        <>
          <Text style={{ color: colors.textMuted }}>
            Ce périmètre attend une source vérifiée. Aucune consommation n’est inventée.
          </Text>
          {allowUnresolved ? (
            <TextInput
              accessibilityLabel="Valeur du périmètre du budget"
              editable={!disabled}
              value={scopeValue}
              onChangeText={(value) => {
                onChange(scope, value);
              }}
              style={{ color: colors.text }}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function Sources({
  session,
  walletId,
  kind,
  selected,
  disabled,
  onSelect,
}: {
  session: ClientSession;
  walletId: string;
  kind: "MERCHANT" | "PROJECT" | "GROUP";
  selected: string;
  disabled: boolean;
  onSelect: (value: string) => void;
}) {
  const [items, setItems] = useState<ClientBudgetSource[]>([]),
    [cursor, setCursor] = useState<string | undefined>(),
    [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState<string | null>(null),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    const get =
      kind === "MERCHANT"
        ? getClientBudgetMerchants
        : kind === "PROJECT"
          ? getClientBudgetProjects
          : getClientBudgetGroups;
    void get({ ...session, payerWalletId: walletId }, cursor)
      .then((page) => {
        if (!current) return;
        setItems((previous) => [
          ...new Map(
            [...(cursor === undefined ? [] : previous), ...page.items].map((item) => [
              item.id,
              item,
            ]),
          ).values(),
        ]);
        setNextCursor(page.nextCursor);
      })
      .catch((caught: unknown) => {
        if (current) setError(caught instanceof Error ? caught.message : "Sources non confirmées.");
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [session, walletId, kind, cursor, retry]);
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ color: colors.textMuted }}>
        {kind === "PROJECT"
          ? "Mes projets dans cette devise"
          : kind === "GROUP"
            ? "Mes groupes de dépenses"
            : "Commerçants déjà payés depuis ce compte"}
      </Text>
      {kind === "PROJECT" ? (
        <Text style={{ color: colors.textMuted }}>
          Seules les transactions explicitement affectées sont comptées.
        </Text>
      ) : kind === "GROUP" ? (
        <Text style={{ color: colors.textMuted }}>
          Débits de ce compte liés au groupe, pas les dettes des autres membres.
        </Text>
      ) : null}
      <BudgetChoiceRow
        selected={selected}
        options={items.map((item) => ({ label: item.name, value: item.id }))}
        disabled={disabled || loading}
        onSelect={onSelect}
      />
      {loading ? <Text style={{ color: colors.text }}>Chargement…</Text> : null}
      {!loading && items.length === 0 && error === null ? (
        <Text style={{ color: colors.textMuted }}>Aucune source accessible pour ce compte.</Text>
      ) : null}
      {error === null ? null : (
        <>
          <Text style={{ color: colors.danger }}>{error}</Text>
          <ActionButton
            accessibilityHint="Relit les sources accessibles"
            disabled={disabled || loading}
            variant="secondary"
            onPress={() => {
              setRetry((value) => value + 1);
            }}
          >
            Réessayer
          </ActionButton>
        </>
      )}
      {nextCursor === null || error !== null ? null : (
        <ActionButton
          accessibilityHint="Charge les sources suivantes"
          disabled={disabled || loading}
          variant="secondary"
          onPress={() => {
            if (!disabled) setCursor(nextCursor);
          }}
        >
          Voir plus
        </ActionButton>
      )}
    </View>
  );
}
