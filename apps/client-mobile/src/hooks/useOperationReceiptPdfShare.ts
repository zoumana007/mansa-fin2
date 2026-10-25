import { useEffect, useRef, useState } from "react";
import type { ClientSession } from "../api/client-session";
import { createOperationReceiptShareAction } from "../services/operation-receipt-share-action";

export function useOperationReceiptPdfShare(
  session: ClientSession | null,
  kind: "PAYMENT" | "TRANSFER",
  receiptId: string,
) {
  const [action] = useState(() => createOperationReceiptShareAction());
  const mounted = useRef(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const share = async () => {
    const isActive = () => mounted.current;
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
