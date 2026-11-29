import { useEffect, useRef, useState } from "react";
import type { ClientSession } from "../api/client-session";
import { createOperationReceiptShareAction } from "../services/operation-receipt-share-action";

export function useOperationReceiptPdfShare(
  session: ClientSession | null,
  kind: "PAYMENT" | "TRANSFER",
  receiptId: string,
) {
  const [action] = useState(() => createOperationReceiptShareAction());
  const scope = useRef<symbol | null>(null);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    scope.current = Symbol();
    setSharing(false);
    setError(null);
    return () => {
      scope.current = null;
    };
  }, [session, kind, receiptId]);

  const share = async () => {
    const current = scope.current;
    const isActive = () => current !== null && scope.current === current;
    if (!isActive() || action.isBusy()) return;
    setSharing(true);
    setError(null);
    const result = await action.run({ session, kind, receiptId }, isActive);
    if (!isActive()) return;
    setSharing(false);
    if (result === "failed")
      setError(
        session === null
          ? "Reconnectez-vous pour télécharger le reçu."
          : "Le reçu PDF n’a pas pu être partagé. Réessayez ; le détail reste disponible.",
      );
  };
  return { sharing, error, share };
}
