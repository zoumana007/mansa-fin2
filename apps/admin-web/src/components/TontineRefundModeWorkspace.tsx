import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";
import {
  canConfigureRefundMode,
  configureRefundMode,
  readRefundMode,
  type RefundMode,
} from "../tontine/tontine-refund-mode";

export function TontineRefundModeWorkspace({ session }: { session: ControlSession }) {
  const allowed = canConfigureRefundMode(session);
  const scope = `${session.apiBaseUrl}:${session.accessToken}:${String(allowed)}`;
  const current = useRef<string | null>(scope);
  current.current = scope;
  const revision = useRef(0);
  const running = useRef(false);
  const [reference, setReference] = useState("");
  const [countryCode, setCountry] = useState("");
  const [environment, setEnvironment] = useState("development");
  const [mode, setMode] = useState<RefundMode["mode"]>("MANUAL");
  const [automaticEnabled, setAutomaticEnabled] = useState(false);
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ scope: string; value: RefundMode } | null>(null);
  useEffect(() => {
    current.current = scope;
    return () => {
      current.current = null;
    };
  }, [scope]);
  const visible = saved?.scope === scope ? saved.value : null;
  function invalidate() {
    revision.current++;
    setSaved(null);
    setConfirmed(false);
    setError("");
  }
  async function act(event: SyntheticEvent, write: boolean) {
    event.preventDefault();
    if (
      !allowed ||
      running.current ||
      (write && (!visible || !confirmed || note.trim().length < 3))
    )
      return;
    const version = revision.current;
    const context = { reference: reference.trim(), countryCode, environment: environment.trim() };
    running.current = true;
    setBusy(true);
    setError("");
    setConfirmed(false);
    try {
      if (write) {
        const result = await configureRefundMode(session, context, {
          mode,
          note,
          enableAutomaticExecution: automaticEnabled,
        });
        if (result.mode !== mode || result.automaticExecutionEnabled !== automaticEnabled)
          throw new Error("Mode divergent");
      }
      const result = await readRefundMode(session, context);
      if (write && (result.mode !== mode || result.automaticExecutionEnabled !== automaticEnabled))
        throw new Error("Configuration modifiée");
      if (current.current === scope && version === revision.current) {
        setSaved({ scope, value: result });
        setMode(result.mode);
        setAutomaticEnabled(result.automaticExecutionEnabled);
        setNote("");
      }
    } catch {
      if (current.current === scope && version === revision.current) {
        setSaved(null);
        setError(
          write
            ? "Résultat non confirmé. Rechargez la configuration avant toute nouvelle modification."
            : "La configuration ne peut pas être chargée.",
        );
      }
    } finally {
      running.current = false;
      if (current.current === scope) setBusy(false);
    }
  }
  if (!allowed) return null;
  return (
    <section aria-labelledby="tontine-refund-title">
      <h2 id="tontine-refund-title">Remboursements Tontine</h2>
      <p>Choix du mode uniquement. Aucun remboursement n’est exécuté depuis cet écran.</p>
      <form
        onSubmit={(event) => {
          void act(event, false);
        }}
      >
        <fieldset disabled={busy}>
          <legend>Tontine et contexte</legend>
          <label>
            Référence Tontine
            <input
              required
              value={reference}
              onChange={(e) => {
                invalidate();
                setReference(e.target.value);
              }}
            />
          </label>
          <label>
            Pays (code à deux lettres)
            <input
              required
              maxLength={2}
              value={countryCode}
              onChange={(e) => {
                invalidate();
                setCountry(e.target.value.toUpperCase());
              }}
            />
          </label>
          <label>
            Environnement
            <input
              required
              maxLength={30}
              value={environment}
              onChange={(e) => {
                invalidate();
                setEnvironment(e.target.value);
              }}
            />
          </label>
          <button type="submit">{busy ? "Chargement…" : "Lire la configuration"}</button>
        </fieldset>
      </form>
      {visible ? (
        <>
          <p role="status">
            Mode enregistré : {visible.mode === "MANUAL" ? "manuel" : "automatique"}. Exécution
            automatique{" "}
            {visible.automaticExecutionEnabled ? "prévue par les règles du groupe" : "désactivée"}.
          </p>
          <form
            onSubmit={(event) => {
              void act(event, true);
            }}
          >
            <fieldset disabled={busy}>
              <legend>Changer le mode</legend>
              <label>
                Mode
                <select
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value === "AUTOMATIC" ? "AUTOMATIC" : "MANUAL");
                    setAutomaticEnabled(false);
                    setConfirmed(false);
                  }}
                >
                  <option value="MANUAL">Manuel — double approbation prévue</option>
                  <option value="AUTOMATIC">Automatique — formule approuvée requise</option>
                </select>
              </label>
              <p>
                Les modifications sont réservées aux brouillons dont les règles n’ont pas encore été
                acceptées. Le traitement nécessite aussi un déploiement autorisé et un compte
                technique disposant de la permission dédiée.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={automaticEnabled}
                  disabled={mode !== "AUTOMATIC"}
                  onChange={(e) => {
                    setAutomaticEnabled(e.target.checked);
                    setConfirmed(false);
                  }}
                />
                Prévoir l’exécution automatique du principal restant, après deux revues et
                consentement unanime.
              </label>
              <label>
                Motif
                <textarea
                  required
                  minLength={3}
                  maxLength={500}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setConfirmed(false);
                  }}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => {
                    setConfirmed(e.target.checked);
                  }}
                />
                Je confirme le choix pour cette tontine et ce contexte, sans activer de paiement.
              </label>
              <button
                type="submit"
                disabled={
                  !confirmed ||
                  note.trim().length < 3 ||
                  (mode === visible.mode && automaticEnabled === visible.automaticExecutionEnabled)
                }
              >
                Enregistrer le choix
              </button>
            </fieldset>
          </form>
        </>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
