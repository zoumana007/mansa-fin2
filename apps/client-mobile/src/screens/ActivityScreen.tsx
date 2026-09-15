import type { ClientRuntime } from "../api/client-session";
import { WalletHistoryScreen } from "./WalletHistoryScreen";
import type { TransactionSupportDraft } from "../utils/transaction-support";

export function ActivityScreen({
  connectionState,
  initialEntryId,
  onBack,
  onOpenSupport,
  session,
}: ClientRuntime & {
  initialEntryId: string | null;
  onBack: () => void;
  onOpenSupport: (draft: TransactionSupportDraft) => void;
}) {
  return (
    <WalletHistoryScreen
      activityMode
      connectionState={connectionState}
      initialSelectedEntryId={initialEntryId}
      onBack={onBack}
      onOpenSupport={onOpenSupport}
      session={session}
    />
  );
}
