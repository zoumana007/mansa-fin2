import { useEffect, useRef, useState } from "react";
import type { ControlSession } from "../auth/control-session";
import { completionRequest, type CompletionStatus } from "../tontine/tontine-completion";

export function TontineCompletionWorkspace({ session }: { session: ControlSession }) {
  const allowed =
    session.access.authenticated &&
    session.access.mfaVerified &&
    session.access.permissions.has("tontine.completion.execute");
  const scope = `${session.apiBaseUrl}:${session.accessToken}:${String(allowed)}`;
  const live = useRef<string | null>(scope);
  live.current = scope;
  const running = useRef(false);
  const revision = useRef(0);
  const [reference, setReference] = useState("");
  const [countryCode, setCountry] = useState("");
  const [environment, setEnvironment] = useState("SANDBOX");
  const [mode, setMode] = useState<"MANUAL" | "AUTOMATIC">("MANUAL");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ scope: string; value: CompletionStatus } | null>(null);
  useEffect(() => {
    live.current = scope;
    return () => {
      live.current = null;
    };
  }, [scope]);
  const visible = saved?.scope === scope ? saved.value : null;
  function invalidate() {
    revision.current++;
    setSaved(null);
    setConfirmed(false);
    setError("");
  }
  async function act(action: "READ" | "CONFIGURE" | "COMPLETE") {
    if (!allowed || running.current || (action !== "READ" && (!visible || !confirmed))) return;
    const version = revision.current;
    const context = { reference: reference.trim(), countryCode, environment };
    running.current = true;
    setBusy(true);
    setConfirmed(false);
    setError("");
    try {
      if (action !== "READ") await completionRequest(session, context, action, { mode, note });
      const result = await completionRequest(session, context, "READ");
      if (
        !result ||
        (action === "CONFIGURE" && result.mode !== mode) ||
        (action === "COMPLETE" && result.status !== "COMPLETED")
      )
        throw new Error("Résultat divergent");
      if (live.current === scope && version === revision.current) {
        setSaved({ scope, value: result });
        setMode(result.mode);
        setNote("");
      }
    } catch {
      if (live.current === scope && version === revision.current) {
        setSaved(null);
        setError("Résultat non confirmé. Rechargez le dossier avant toute nouvelle action.");
      }
    } finally {
      running.current = false;
      if (live.current === scope) setBusy(false);
    }
  }
  if (!allowed) return null;
  return (
    <section aria-labelledby="tontine-completion-title">
      <h2 id="tontine-completion-title">Clôture naturelle Tontine</h2>
      <p>Aucun paiement ni remboursement. L’historique reste conservé.</p>
      <fieldset disabled={busy}>
        <legend>Dossier et contexte</legend>
        <label>
          Référence Tontine
          <input
            value={reference}
            onChange={(event) => {
              invalidate();
              setReference(event.target.value);
            }}
          />
        </label>
        <label>
          Pays
          <input
            value={countryCode}
            maxLength={2}
            onChange={(event) => {
              invalidate();
              setCountry(event.target.value.toUpperCase());
            }}
          />
        </label>
        <label>
          Environnement
          <input
            value={environment}
            onChange={(event) => {
              invalidate();
              setEnvironment(event.target.value);
            }}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            void act("READ");
          }}
        >
          Vérifier le dossier
        </button>
        {visible ? (
          <div>
            <p>
              Statut : {visible.status} · Mode : {visible.mode} · Tours : {visible.roundCount}
            </p>
            <ul>
              {visible.blockers.map((blocker) => (
                <li key={blocker}>{blocker}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <label>
          Mode
          <select
            value={mode}
            onChange={(event) => {
              setMode(event.target.value as "MANUAL" | "AUTOMATIC");
              setConfirmed(false);
            }}
          >
            <option value="MANUAL">Manuel</option>
            <option value="AUTOMATIC">Automatique</option>
          </select>
        </label>
        <label>
          Motif
          <textarea
            value={note}
            maxLength={500}
            onChange={(event) => {
              setNote(event.target.value);
              setConfirmed(false);
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => {
              setConfirmed(event.target.checked);
            }}
          />
          Je confirme l’action sur ce dossier.
        </label>
        <button
          type="button"
          disabled={
            !visible ||
            !confirmed ||
            note.trim().length < 3 ||
            !session.access.permissions.has("tontine.completion.configure") ||
            visible.status === "COMPLETED"
          }
          onClick={() => {
            void act("CONFIGURE");
          }}
        >
          Enregistrer le mode
        </button>
        <button
          type="button"
          disabled={
            !visible ||
            !confirmed ||
            note.trim().length < 3 ||
            visible.status !== "ACTIVE" ||
            visible.mode !== "MANUAL" ||
            mode !== visible.mode ||
            visible.blockers.length > 0
          }
          onClick={() => {
            void act("COMPLETE");
          }}
        >
          Clôturer le cycle réglé
        </button>
      </fieldset>
      <p>L’automatisation nécessite aussi une activation serveur et un acteur autorisé.</p>
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
