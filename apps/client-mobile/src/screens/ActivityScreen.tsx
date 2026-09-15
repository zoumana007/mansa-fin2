import type { ClientRuntime } from "../api/client-session";
import { WalletHistoryScreen } from "./WalletHistoryScreen";

export function ActivityScreen({
  connectionState,
  initialEntryId,
  onBack,
  session,
}: ClientRuntime & { initialEntryId: string | null; onBack: () => void }) {
  return (
    <WalletHistoryScreen
      activityMode
      connectionState={connectionState}
      initialSelectedEntryId={initialEntryId}
      onBack={onBack}
      session={session}
    />
  );
}
