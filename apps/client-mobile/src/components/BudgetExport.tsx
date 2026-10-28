import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import type { ClientSession } from "../api/client-session";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import { colors, spacing } from "../theme/tokens";
import { ActionButton } from "./ActionButton";

export function BudgetExport({ session, budgetId }: { session: ClientSession; budgetId: string }) {
  const [gate] = useState(createDocumentRequestGate);
  const busy = useRef(false);
  const [activeFormat, setActiveFormat] = useState<"csv" | "pdf" | null>(null);
  const loading = activeFormat !== null;
  const [message, setMessage] = useState<string | null>(null);
  useEffect(
    () => () => {
      gate.invalidate();
    },
    [gate],
  );
  const download = async (format: "csv" | "pdf" = "csv") => {
    if (busy.current) return;
    busy.current = true;
    setActiveFormat(format);
    setMessage(null);
    const current = gate.begin("export");
    try {
      const { downloadAndShareBudgetCsv, downloadAndShareBudgetPdf } =
        await import("../services/budget-export");
      if (!current()) return;
      if (format === "pdf") await downloadAndShareBudgetPdf(session, budgetId, current);
      else await downloadAndShareBudgetCsv(session, budgetId, current);
      if (current())
        setMessage(
          "La feuille de partage a été fermée. Le fichier est conservé uniquement si vous avez choisi de l’enregistrer ou de le partager.",
        );
    } catch {
      if (current())
        setMessage(
          "Export non confirmé. Vérifiez votre connexion, votre authentification renforcée et votre droit d’export. Aucun fichier partiel ne doit être utilisé ; un budget trop volumineux est refusé.",
        );
    } finally {
      busy.current = false;
      if (current()) setActiveFormat(null);
    }
  };
  return (
    <View style={{ gap: spacing.sm }}>
      <ActionButton
        accessibilityHint="Télécharge un suivi PDF privé avec le même droit d’export et l’authentification renforcée"
        variant="secondary"
        disabled={loading}
        onPress={() => {
          void download("pdf");
        }}
      >
        {activeFormat === "pdf" ? "Préparation du PDF…" : "Exporter en PDF"}
      </ActionButton>
      <ActionButton
        accessibilityHint="Télécharge un suivi CSV privé des dépenses comptées, avec authentification renforcée et droit d’export"
        variant="secondary"
        disabled={loading}
        onPress={() => {
          void download();
        }}
      >
        {activeFormat === "csv" ? "Préparation du CSV…" : "Exporter en CSV"}
      </ActionButton>
      <Text style={{ color: colors.textMuted }}>
        Copie recalculée au moment du téléchargement. Les montants sont exacts, en unités mineures
        de la devise (centimes pour l’euro). Ce suivi n’est pas un relevé bancaire ni le solde
        disponible du compte. Pour les très grands montants, importez la colonne comme texte dans
        votre tableur. Le PDF présente les montants dans la devise. Si un caractère n’est pas pris
        en charge par sa police, le CSV reste disponible.
      </Text>
      {message === null ? null : (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
          {message}
        </Text>
      )}
    </View>
  );
}
