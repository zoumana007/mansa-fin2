import { useEffect, useRef, useState } from "react";
import type { ControlSession } from "../auth/control-session";
import {
  completionRequest,
  type CompletionStatus,
  type TerminalKind,
} from "../tontine/tontine-completion";

export function TontineCompletionWorkspace({
  session,
  kind = "completion",
}: {
  session: ControlSession;
  kind?: TerminalKind;
}) {
  const permission =
    kind === "completion"
      ? "tontine.completion.execute"
      : kind === "cancellation"
        ? "tontine.cancellation.execute"
        : "tontine.archive.execute";
  const target =
    kind === "completion" ? "COMPLETED" : kind === "cancellation" ? "CANCELLED" : "ARCHIVED";
  const title =
    kind === "completion"
      ? "Clôture naturelle Tontine"
      : kind === "cancellation"
        ? "Annulation Tontine remboursée"
        : "Archivage Tontine";
  const allowed =
    session.access.authenticated &&
    session.access.mfaVerified &&
    session.access.permissions.has(permission);
  const scope = `${session.apiBaseUrl}:${session.accessToken}:${kind}:${String(allowed)}`;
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
      if (action !== "READ")
        await completionRequest(session, context, action, { mode, note }, fetch, kind);
      const result = await completionRequest(session, context, "READ", undefined, fetch, kind);
      if (
        !result ||
        (action === "CONFIGURE" && result.mode !== mode) ||
        (action === "COMPLETE" && result.status !== target)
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
    <section aria-labelledby={`tontine-${kind}-title`}>
      <h2 id={`tontine-${kind}-title`}>{title}</h2>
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
        {kind === "completion" ? (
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
        ) : null}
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
        {kind === "completion" ? (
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
        ) : null}
        <button
          type="button"
          disabled={
            !visible ||
            !confirmed ||
            note.trim().length < 3 ||
            (kind === "completion"
              ? visible.status !== "ACTIVE" || visible.mode !== "MANUAL" || mode !== visible.mode
              : kind === "cancellation"
                ? visible.status !== "CANCEL_PENDING"
                : !["COMPLETED", "CANCELLED"].includes(visible.status)) ||
            visible.blockers.length > 0
          }
          onClick={() => {
            void act("COMPLETE");
          }}
        >
          {kind === "completion"
            ? "Clôturer le cycle réglé"
            : kind === "cancellation"
              ? "Finaliser l’annulation remboursée"
              : "Archiver sans supprimer"}
        </button>
      </fieldset>
      {kind === "completion" ? (
        <p>L’automatisation nécessite aussi une activation serveur et un acteur autorisé.</p>
      ) : (
        <p>Opération manuelle uniquement, avec contrôles serveur et conservation des preuves.</p>
      )}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
