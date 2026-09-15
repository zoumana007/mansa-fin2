import type { ClientRuntime } from "../api/client-session";
import type { WalletHistoryEntry } from "../api/wallet";
import { WalletHistoryScreen } from "./WalletHistoryScreen";
import type { TransactionSupportDraft } from "../utils/transaction-support";

export function ActivityScreen({
  connectionState,
  initialEntryId,
  onBack,
  onOpenSupport,
  onSplitExpense,
  session,
}: ClientRuntime & {
  initialEntryId: string | null;
  onBack: () => void;
  onOpenSupport: (draft: TransactionSupportDraft) => void;
  onSplitExpense: (entry: WalletHistoryEntry) => void;
}) {
  return (
    <WalletHistoryScreen
      activityMode
      connectionState={connectionState}
      initialSelectedEntryId={initialEntryId}
      onBack={onBack}
      onOpenSupport={onOpenSupport}
      onSplitExpense={onSplitExpense}
      session={session}
    />
  );
}
