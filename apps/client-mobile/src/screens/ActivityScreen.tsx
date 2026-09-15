import type { ClientRuntime } from "../api/client-session";
import { WalletHistoryScreen } from "./WalletHistoryScreen";

export function ActivityScreen({
  connectionState,
  onBack,
  session,
}: ClientRuntime & { onBack: () => void }) {
  return <WalletHistoryScreen activityMode connectionState={connectionState} onBack={onBack} session={session} />;
}
