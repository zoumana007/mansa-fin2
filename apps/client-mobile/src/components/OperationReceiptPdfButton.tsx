import { View } from "react-native";
import type { ClientSession } from "../api/client-session";
import { useOperationReceiptPdfShare } from "../hooks/useOperationReceiptPdfShare";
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
  const { sharing: busy, error, share } = useOperationReceiptPdfShare(session, kind, receiptId);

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
