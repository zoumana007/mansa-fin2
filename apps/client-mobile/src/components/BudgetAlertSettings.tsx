import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import type { ClientSession } from "../api/client-session";
import {
  getBudgetAlertPreferences,
  setBudgetAlertPreferences,
  type BudgetAlertPreferences,
} from "../api/budgets";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import { colors, spacing } from "../theme/tokens";
import { ActionButton } from "./ActionButton";
import { FinanceActionSheet } from "./FinanceActionSheet";

export function BudgetAlertSettings({
  session,
  budgetId,
  onClose,
}: {
  session: ClientSession;
  budgetId: string;
  onClose: () => void;
}) {
  const [confirmed, setConfirmed] = useState<BudgetAlertPreferences | null>(null);
  const [thresholds, setThresholds] = useState<number[]>([]);
  const [exceeded, setExceeded] = useState(false);
  const [custom, setCustom] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [gate] = useState(createDocumentRequestGate);
  const busy = useRef(false);
  const apply = useCallback((value: BudgetAlertPreferences) => {
    setConfirmed(value);
    setThresholds(value.thresholds);
    setExceeded(value.exceeded);
  }, []);
  const load = useCallback(async () => {
    const current = gate.begin("list");
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const value = await getBudgetAlertPreferences(session, budgetId);
      if (current()) {
        apply(value);
        setUncertain(false);
      }
    } catch (caught) {
      if (current()) setError(caught instanceof Error ? caught.message : "Alertes non confirmées.");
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
    if (busy.current || disabled) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    setMessage(null);
    gate.invalidate("list");
    const current = gate.begin("mutation");
    try {
      const value = await setBudgetAlertPreferences(session, budgetId, {
        expectedRevision: confirmed.revision,
        thresholds,
        exceeded,
      });
      if (current()) {
        apply(value);
        setMessage("Réglages enregistrés.");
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
  };
  const toggle = (threshold: number) => {
    setThresholds((previous) =>
      previous.includes(threshold)
        ? previous.filter((value) => value !== threshold)
        : [...previous, threshold].sort((a, b) => a - b),
    );
  };
  return (
    <FinanceActionSheet
      visible
      title="Alertes du budget"
      onClose={() => {
        if (!busy.current) onClose();
      }}
    >
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.lg }}>
        <Text style={{ color: colors.text }}>
          Choisissez les seuils à surveiller. Ces alertes ne bloquent aucun paiement. Les canaux
          suivent vos préférences de notifications.
        </Text>
        <ActionButton
          accessibilityHint="Relit les réglages serveur et remplace les modifications non enregistrées"
          variant="secondary"
          disabled={saving || loading}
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
        {error === null ? null : <Text style={{ color: colors.danger }}>{error}</Text>}
        {message === null ? null : (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
            {message}
          </Text>
        )}
        {[...new Set([50, 75, 90, 100, ...thresholds])]
          .sort((a, b) => a - b)
          .map((threshold) => (
            <ActionButton
              key={threshold}
              accessibilityHint={`Seuil ${String(threshold)} pour cent, ${thresholds.includes(threshold) ? "activé" : "désactivé"}`}
              variant="secondary"
              disabled={disabled}
              onPress={() => {
                toggle(threshold);
              }}
            >
              {`${String(threshold)} % — ${thresholds.includes(threshold) ? "Activé" : "Désactivé"}`}
            </ActionButton>
          ))}
        <View style={{ gap: spacing.sm }}>
          <TextInput
            accessibilityLabel="Seuil personnalisé en pourcentage, de 1 à 100"
            keyboardType="number-pad"
            maxLength={3}
            editable={!disabled}
            value={custom}
            onChangeText={setCustom}
            placeholder="Seuil personnalisé (%)"
            placeholderTextColor={colors.text}
            style={{ color: colors.text }}
          />
          <ActionButton
            accessibilityHint="Ajoute un seuil entier entre un et cent pour cent"
            variant="secondary"
            disabled={disabled || !/^(?:[1-9]\d?|100)$/.test(custom)}
            onPress={() => {
              setThresholds((previous) =>
                [...new Set([...previous, Number(custom)])].sort((a, b) => a - b),
              );
              setCustom("");
            }}
          >
            Ajouter le seuil
          </ActionButton>
        </View>
        <ActionButton
          accessibilityHint={`Alerte de dépassement ${exceeded ? "activée" : "désactivée"}`}
          variant="secondary"
          disabled={disabled}
          onPress={() => {
            setExceeded((previous) => !previous);
          }}
        >
          {`Dépassement — ${exceeded ? "Activé" : "Désactivé"}`}
        </ActionButton>
        <ActionButton
          accessibilityHint="Désactive les seuils et le dépassement après enregistrement"
          variant="secondary"
          disabled={disabled}
          onPress={() => {
            setThresholds([]);
            setExceeded(false);
          }}
        >
          Tout désactiver
        </ActionButton>
        <ActionButton
          accessibilityHint="Enregistre les réglages sans opération financière"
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
