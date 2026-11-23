import { useEffect, useRef, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ClientSession } from "../api/client-session";
import { ActivityReceiptScreen } from "../screens/ActivityReceiptScreen";
import {
  readOperationReceiptPreview,
  type OperationReceiptIdentity,
} from "../services/operation-receipt-preview";
import type { ActivityReceipt } from "../utils/activity-receipt";
import { colors } from "../theme/tokens";
import { ActionButton } from "./ActionButton";
import { ClientModal } from "./ClientModal";
import { ContentState } from "./ContentState";

export function OperationReceiptPreviewButton({
  session,
  identity,
}: {
  session: ClientSession;
  identity: OperationReceiptIdentity;
}) {
  const [receipt, setReceipt] = useState<ActivityReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const mounted = useRef(false);
  const inFlight = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const open = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setFailed(false);
    setBusy(true);
    try {
      const next = await readOperationReceiptPreview(session, identity);
      if (mounted.current) setReceipt(next);
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const close = () => {
    setReceipt(null);
  };
  return (
    <>
      <ActionButton
        accessibilityHint="Ouvre le détail du reçu et ses options de partage"
        disabled={busy}
        variant="secondary"
        onPress={() => {
          void open();
        }}
      >
        {busy ? "Chargement du reçu…" : "Voir le reçu"}
      </ActionButton>
      {failed ? (
        <ContentState
          state="error"
          message="Impossible d’ouvrir le reçu pour le moment. Ce chargement ne change pas le statut de l’opération."
        />
      ) : null}
      {receipt === null ? null : (
        <ClientModal visible presentationStyle="fullScreen" onRequestClose={close}>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
            <ActivityReceiptScreen session={session} receipt={receipt} onBack={close} />
          </SafeAreaView>
        </ClientModal>
      )}
    </>
  );
}
