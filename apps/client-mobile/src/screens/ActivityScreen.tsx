import type { ClientRuntime } from "../api/client-session";
import type { WalletHistoryEntry } from "../api/wallet";
import { WalletHistoryScreen } from "./WalletHistoryScreen";
import type { TransactionSupportDraft } from "../utils/transaction-support";
import { ExpenseActivityPanel } from "../components/ExpenseActivityPanel";

export function ActivityScreen({
  connectionState,
  initialEntryId,
  expenseFocusReference,
  onBack,
  onOpenSupport,
  onSplitExpense,
  onOpenExpenseRequest,
  session,
}: ClientRuntime & {
  initialEntryId: string | null;
  expenseFocusReference: string | null;
  onBack: () => void;
  onOpenSupport: (draft: TransactionSupportDraft) => void;
  onSplitExpense: (entry: WalletHistoryEntry) => void;
  onOpenExpenseRequest: (reference: string) => void;
}) {
  return (
    <WalletHistoryScreen
      activityMode
      onOpenActivityExpense={onOpenExpenseRequest}
      {...(expenseFocusReference === null
        ? {}
        : {
            activitySupplement: (amountsVisible: boolean) => (
              <ExpenseActivityPanel
                key={expenseFocusReference}
                session={session}
                connectionState={connectionState}
                focusReference={expenseFocusReference}
                onOpenRequest={onOpenExpenseRequest}
                amountsVisible={amountsVisible}
              />
            ),
          })}
      connectionState={connectionState}
      initialSelectedEntryId={initialEntryId}
      onBack={onBack}
      onOpenSupport={onOpenSupport}
      onSplitExpense={onSplitExpense}
      session={session}
    />
  );
}
