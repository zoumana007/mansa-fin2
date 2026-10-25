import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { ClientSession } from "../api/client-session";
import { ActionButton } from "./ActionButton";
import { ContentState } from "./ContentState";

/** Reuses the same private download and native save/share flow as Activity receipts. */
export function OperationReceiptPdfButton({
  session,
  kind,
  receiptId,
}: {
  session: ClientSession;
  kind: "PAYMENT" | "TRANSFER";
  receiptId: string;
}) {
  const locked = useRef(false);
  const mounted = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const share = async () => {
    // State alone does not prevent two taps in the same render frame.
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      const { downloadAndShareOperationReceiptPdf } =
        await import("../services/operation-receipt-pdf");
      if (!mounted.current) return;
      await downloadAndShareOperationReceiptPdf(session, kind, receiptId);
    } catch {
      if (mounted.current)
        setError("Le reçu PDF n’a pas pu être partagé. Réessayez ; le détail reste disponible.");
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <View>
      <ActionButton
        accessibilityHint="Télécharge une copie PDF privée du reçu et ouvre les options d’enregistrement et de partage"
        disabled={busy}
        onPress={() => void share()}
        variant="secondary"
      >
        {busy ? "Préparation du PDF…" : "Enregistrer ou partager le reçu PDF"}
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
    </View>
  );
}
