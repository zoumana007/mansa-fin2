import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Text, TextInput } from "react-native";
import type { ClientSession } from "../api/client-session";
import {
  getBudgetSettings,
  setBudgetSettings,
  type BudgetSettings as Settings,
} from "../api/budgets";
import { financeMinorAmount } from "../api/finance-inputs";
import { analyticalAmountForInput } from "../utils/analytical-editor";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import { colors, spacing } from "../theme/tokens";
import { ActionButton } from "./ActionButton";
import { FinanceActionSheet } from "./FinanceActionSheet";
import { BudgetPeriodPicker } from "./BudgetPeriodPicker";
import type { BudgetPeriodDraft } from "../utils/budget-period";
import { BudgetScopePicker, editableBudgetScope } from "./BudgetScopePicker";

export function BudgetSettings({
  session,
  budgetId,
  onClose,
  onChanged,
}: {
  session: ClientSession;
  budgetId: string;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [confirmed, setConfirmed] = useState<Settings | null>(null);
  const [title, setTitle] = useState("");
  const [limit, setLimit] = useState("");
  const [period, setPeriod] = useState<BudgetPeriodDraft | null>(null);
  const [source, setSource] = useState<Pick<Settings, "scope" | "scopeValue"> | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [gate] = useState(createDocumentRequestGate);
  const busy = useRef(false);
  const apply = useCallback((value: Settings) => {
    setConfirmed(value);
    setTitle(value.title);
    setLimit(analyticalAmountForInput(value.limitAmount, value.currencyCode));
    setSource({ scope: value.scope, scopeValue: value.scopeValue });
    setPeriod({
      kind: "CUSTOM",
      anchor: value.periodStart,
      periodStart: value.periodStart,
      periodEnd: value.periodEnd,
    });
  }, []);
  const load = useCallback(async () => {
    const current = gate.begin("list");
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const value = await getBudgetSettings(session, budgetId);
      if (current()) {
        apply(value);
        setUncertain(false);
      }
    } catch (caught) {
      if (current()) setError(caught instanceof Error ? caught.message : "Réglages non confirmés.");
    } finally {
      if (current()) setLoading(false);
    }
  }, [session, budgetId, gate, apply]);
  useEffect(() => {
    setSaving(false);
    void load();
    return () => {
      gate.invalidate();
    };
  }, [load, gate]);
  const disabled = loading || saving || uncertain || confirmed?.editable !== true;
  const save = async () => {
    if (disabled || busy.current || period === null) return;
    const limitAmount = financeMinorAmount(limit, confirmed.currencyCode);
    const sourceChanged =
      source !== null &&
      (source.scope !== confirmed.scope || source.scopeValue !== confirmed.scopeValue);
    if (
      sourceChanged &&
      (!editableBudgetScope(source.scope) ||
        (source.scope !== "PERIOD" && (source.scopeValue ?? "").trim() === ""))
    ) {
      setError("Choisissez un périmètre et sa source.");
      return;
    }
    if (
      limitAmount === null ||
      !/^[1-9]\d{0,18}$/.test(limitAmount) ||
      BigInt(limitAmount) > 9223372036854775807n ||
      title.trim() === "" ||
      Date.parse(period.periodEnd) <= Date.parse(period.periodStart)
    ) {
      setError("Renseignez un nom, une limite positive et une période valide.");
      return;
    }
    busy.current = true;
    setSaving(true);
    setError(null);
    setMessage(null);
    gate.invalidate("list");
    const current = gate.begin("mutation");
    let saved = false;
    try {
      const next = await setBudgetSettings(session, confirmed, {
        title,
        limitAmount,
        periodStart: period.periodStart,
        periodEnd: period.periodEnd,
        ...(sourceChanged && editableBudgetScope(source.scope)
          ? {
              scope: source.scope,
              scopeValue: source.scope === "PERIOD" ? null : source.scopeValue,
            }
          : {}),
      });
      if (current()) {
        apply(next);
        setMessage("Budget modifié.");
        saved = true;
      }
    } catch (caught) {
      if (current()) {
        setUncertain(true);
        setError(caught instanceof Error ? caught.message : "Résultat non confirmé. Actualisez.");
      }
    } finally {
      busy.current = false;
      if (current()) setSaving(false);
    }
    if (saved && current()) await onChanged();
  };
  return (
    <FinanceActionSheet
      visible
      title="Modifier le budget"
      onClose={() => {
        if (!busy.current) onClose();
      }}
    >
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
        <Text style={{ color: colors.text }}>
          Modifiez le nom, la limite, la période ou le périmètre de suivi. Le compte, la devise et
          les écritures financières restent inchangés. La consommation sera recalculée sur la
          période choisie. Aucun argent n’est déplacé.
        </Text>
        <ActionButton
          accessibilityHint="Relit les réglages serveur et remplace les modifications non enregistrées"
          disabled={loading || saving}
          variant="secondary"
          onPress={() => {
            void load();
          }}
        >
          Actualiser
        </ActionButton>
        {loading ? <Text style={{ color: colors.text }}>Chargement…</Text> : null}
        {confirmed !== null && !confirmed.editable ? (
          <Text style={{ color: colors.text }}>Consultation uniquement.</Text>
        ) : null}
        <TextInput
          accessibilityLabel="Nom du budget"
          maxLength={120}
          editable={!disabled}
          value={title}
          onChangeText={setTitle}
          style={{ color: colors.text }}
        />
        <Text style={{ color: colors.text }}>{`Limite ${confirmed?.currencyCode ?? ""}`}</Text>
        <TextInput
          accessibilityLabel="Limite de suivi du budget"
          keyboardType="decimal-pad"
          editable={!disabled}
          value={limit}
          onChangeText={setLimit}
          style={{ color: colors.text }}
        />
        {period === null ? null : (
          <BudgetPeriodPicker
            value={period}
            disabled={disabled}
            onChange={(next) => {
              if (!busy.current) setPeriod(next);
            }}
          />
        )}
        {confirmed === null ? null : (
          <Text style={{ color: colors.textMuted }}>
            {`Période enregistrée : ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "medium" }).format(new Date(confirmed.periodStart))} — ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "medium" }).format(new Date(confirmed.periodEnd))}. Ces horaires sont conservés si vous ne modifiez pas les dates.`}
          </Text>
        )}
        {source === null ? null : (
          <BudgetScopePicker
            session={session}
            walletId={confirmed?.walletId ?? session.payerWalletId}
            scope={source.scope}
            scopeValue={source.scopeValue ?? ""}
            disabled={disabled || confirmed.walletId === null}
            onChange={(scope, value) => {
              if (!busy.current)
                setSource({ scope, scopeValue: scope === "PERIOD" ? null : value });
            }}
          />
        )}
        {source !== null &&
        confirmed !== null &&
        (source.scope !== confirmed.scope || source.scopeValue !== confirmed.scopeValue) ? (
          <Text style={{ color: colors.textMuted }}>
            Changer de périmètre retire les affectations Projet de ce budget. Les transactions
            financières et l’historique d’audit restent intacts.
          </Text>
        ) : null}
        {error === null ? null : <Text style={{ color: colors.danger }}>{error}</Text>}
        {message === null ? null : (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
            {message}
          </Text>
        )}
        <ActionButton
          accessibilityHint="Enregistre les réglages et recalcule le suivi sans modifier le Ledger"
          disabled={disabled}
          onPress={() => {
            void save();
          }}
        >
          {saving ? "Enregistrement…" : "Enregistrer"}
        </ActionButton>
      </ScrollView>
    </FinanceActionSheet>
  );
}
