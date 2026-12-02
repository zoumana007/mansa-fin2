import { useEffect, useRef, useState } from "react";
import { createTontineActionGate } from "../services/tontine-journey";

export function tontineActionError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (/insufficient|balance/i.test(message))
    return "Le solde disponible ne suffit pas pour cette opération.";
  if (/MFA|authentication/i.test(message))
    return "Une authentification renforcée est nécessaire. Vérifiez votre session avant de réessayer.";
  if (/pricing|tariff/i.test(message))
    return "Le tarif doit être configuré et validé avant cette opération.";
  if (/KYC|identity/i.test(message))
    return "Votre identité ou celle du bénéficiaire doit être vérifiée.";
  return "L’action n’a pas abouti. Actualisez les informations avant de réessayer. Aucun paiement n’est considéré réussi sans confirmation du serveur.";
}

export function useTontineAction(scope: string, online: boolean) {
  const [gate] = useState(createTontineActionGate);
  const running = useRef(false);
  const latest = useRef({ scope, online, mounted: true });
  if (latest.current.scope !== scope) latest.current = { ...latest.current, scope };
  latest.current.online = online;
  const [state, setState] = useState({ scope, busy: false, error: "", notice: "" });
  useEffect(() => {
    latest.current.mounted = true;
    return () => {
      latest.current.mounted = false;
    };
  }, []);
  const valid = () => latest.current.mounted && latest.current.scope === scope;
  const run = async <T>(
    task: (isCurrent: () => boolean) => Promise<T>,
    onSuccess: (result: T) => void,
    notice = "Action confirmée.",
  ) => {
    if (!latest.current.online || !valid() || running.current) return;
    const lease = latest.current;
    const isCurrent = () => valid() && latest.current === lease;
    running.current = true;
    try {
      await gate(async () => {
        if (isCurrent()) setState({ scope, busy: true, error: "", notice: "" });
        const result = await task(() => isCurrent() && latest.current.online);
        if (isCurrent()) {
          onSuccess(result);
          setState({ scope, busy: false, error: "", notice });
        }
      });
    } catch (error) {
      if (isCurrent())
        setState({ scope, busy: false, error: tontineActionError(error), notice: "" });
    } finally {
      running.current = false;
      if (!isCurrent() && latest.current.mounted)
        setState((previous) =>
          previous.scope === scope && previous.busy ? { ...previous, busy: false } : previous,
        );
    }
  };
  return { ...(state.scope === scope ? state : { busy: false, error: "", notice: "" }), run };
}
