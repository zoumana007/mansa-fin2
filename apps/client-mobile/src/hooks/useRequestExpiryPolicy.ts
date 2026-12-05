import { useEffect, useState } from "react";
import { AppState } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { getRequestExpiryPolicy } from "../api/request-expiry-policy";

export function useRequestExpiryPolicy(
  { session, connectionState }: ClientRuntime,
  enabled = true,
  refreshKey = 0,
) {
  const [policy, setPolicy] = useState<Awaited<ReturnType<typeof getRequestExpiryPolicy>> | null>(
    null,
  );
  useEffect(() => {
    let active = true;
    let revision = 0;
    setPolicy(null);
    if (!enabled || session === null || connectionState !== "online") return;
    const refresh = async () => {
      const current = ++revision;
      try {
        const confirmed = await getRequestExpiryPolicy(session);
        if (active && current === revision) setPolicy(confirmed);
      } catch {
        if (active && current === revision) setPolicy(null);
      }
    };
    void refresh();
    const listener = AppState.addEventListener("change", (status) => {
      if (status === "active") void refresh();
    });
    return () => {
      active = false;
      listener.remove();
    };
  }, [session, connectionState, enabled, refreshKey]);
  return policy;
}
