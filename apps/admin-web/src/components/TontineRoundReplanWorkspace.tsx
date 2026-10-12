import { useEffect, useRef, useState } from "react";
import type { ControlSession } from "../auth/control-session";
import { canConfigureRefundMode } from "../tontine/tontine-refund-mode";
import {
  requestRoundReplan,
  type RoundReplanDecision,
  type RoundReplanPreview,
} from "../tontine/tontine-round-replan";
export function TontineRoundReplanWorkspace({ session }: { session: ControlSession }) {
  const [reference, setReference] = useState("");
  const [round, setRound] = useState("1");
  const [country, setCountry] = useState("");
  const [environment, setEnvironment] = useState("development");
  const [mode, setMode] = useState<"DEFER" | "REDUCED_PAYOUT">("DEFER");
  const [due, setDue] = useState("");
  const [expiry, setExpiry] = useState("");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<RoundReplanPreview | null>(null);
  const [decision, setDecision] = useState<RoundReplanDecision | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [message, setMessage] = useState("");
  const alive = useRef(true);
  const running = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  function invalidate() {
    setPreview(null);
    setDecision(null);
    setConfirmed(false);
    setMessage("");
  }
  async function act(post: boolean) {
    if (
      running.current ||
      !canConfigureRefundMode(session) ||
      (post && (!preview || !confirmed || uncertain))
    )
      return;
    running.current = true;
    setBusy(true);
    setConfirmed(false);
    setMessage("");
    if (post) setUncertain(true);
    try {
      const context = { reference: reference.trim(), countryCode: country, environment };
      if (post && preview) {
        const sent = await requestRoundReplan(session, context, Number(round), {
          mode,
          note,
          expiresAt: new Date(expiry).toISOString(),
          expectedEvidenceHash: preview.evidenceHash,
          ...(mode === "DEFER" ? { newDueAt: new Date(due).toISOString() } : {}),
        });
        const read = await requestRoundReplan(session, context, Number(round), "read");
        if (
          !sent ||
          !("payload" in sent) ||
          !read ||
          !("payload" in read) ||
          read.publicReference !== sent.publicReference ||
          read.payload.snapshotHash !== sent.payload.snapshotHash
        )
          throw new Error("Résultat non rapproché.");
        if (alive.current) {
          setDecision(read);
          setPreview(null);
          setMessage(
            "Proposition persistée. Le groupe peut voter ; aucun paiement ni report n’a été exécuté.",
          );
        }
      } else {
        const read = await requestRoundReplan(session, context, Number(round), "read");
        const active = read && "payload" in read && ["VOTING", "APPROVED"].includes(read.status);
        const view = active
          ? null
          : await requestRoundReplan(session, context, Number(round), "preview");
        if (alive.current) {
          setDecision(read && "payload" in read ? read : null);
          setPreview(view && !("payload" in view) ? view : null);
          setMessage(
            active
              ? "Plan enregistré. Consultez le vote collectif avant toute autre proposition."
              : "Position financière vérifiée. Choisissez le plan à proposer.",
          );
        }
      }
      if (alive.current) setUncertain(false);
    } catch {
      if (alive.current)
        setMessage(
          post || uncertain
            ? "Résultat incertain : relisez le plan, sans répéter automatiquement la proposition."
            : "Lecture refusée. Vérifiez contexte, migration et rapprochement financier.",
        );
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }
  if (!canConfigureRefundMode(session)) return null;
  const locked = busy || uncertain;
  return (
    <section className="control-workspace" aria-label="Plan du tour après remboursement">
      <h2>Tour après remboursement</h2>
      <p>
        Choix explicite par un opérateur indépendant, puis accord unanime du groupe. Les anciennes
        distributions sont conservées ; de nouvelles validations financières restent nécessaires.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void act(false);
        }}
      >
        <label>
          Tontine
          <input
            required
            disabled={locked}
            value={reference}
            onChange={(event) => {
              setReference(event.target.value);
              invalidate();
            }}
          />
        </label>
        <label>
          Tour
          <input
            type="number"
            min="1"
            required
            disabled={locked}
            value={round}
            onChange={(event) => {
              setRound(event.target.value);
              invalidate();
            }}
          />
        </label>
        <label>
          Pays
          <input
            maxLength={2}
            required
            disabled={locked}
            value={country}
            onChange={(event) => {
              setCountry(event.target.value.toUpperCase());
              invalidate();
            }}
          />
        </label>
        <label>
          Environnement
          <input
            required
            disabled={locked}
            value={environment}
            onChange={(event) => {
              setEnvironment(event.target.value);
              invalidate();
            }}
          />
        </label>
        <button disabled={busy} type="submit">
          Consulter et rapprocher
        </button>
      </form>
      {preview ? (
        <>
          <dl>
            <dt>Brut initial (unité monétaire minimale)</dt>
            <dd>
              {preview.originalGross} {preview.currencyCode}
            </dd>
            <dt>Principal remboursé</dt>
            <dd>{preview.refundedPrincipal}</dd>
            <dt>Brut restant avant nouveaux frais</dt>
            <dd>{preview.remainingGross}</dd>
          </dl>
          <label>
            Plan proposé
            <select
              disabled={locked}
              value={mode}
              onChange={(event) => {
                setMode(event.target.value as "DEFER" | "REDUCED_PAYOUT");
                setConfirmed(false);
              }}
            >
              <option value="DEFER">Reporter le tour</option>
              <option value="REDUCED_PAYOUT">Proposer le montant réduit</option>
            </select>
          </label>
          {mode === "DEFER" ? (
            <label>
              Nouvelle date proposée
              <input
                type="datetime-local"
                disabled={locked}
                value={due}
                onChange={(event) => {
                  setDue(event.target.value);
                  setConfirmed(false);
                }}
              />
            </label>
          ) : null}
          <label>
            Fin du vote
            <input
              type="datetime-local"
              disabled={locked}
              value={expiry}
              onChange={(event) => {
                setExpiry(event.target.value);
                setConfirmed(false);
              }}
            />
          </label>
          <label>
            Motif
            <textarea
              disabled={locked}
              maxLength={500}
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                setConfirmed(false);
              }}
            />
          </label>
          <label>
            <input
              type="checkbox"
              disabled={locked}
              checked={confirmed}
              onChange={(event) => {
                setConfirmed(event.target.checked);
              }}
            />
            Je confirme cette proposition, sans autoriser un paiement.
          </label>
          <button
            disabled={
              locked ||
              !confirmed ||
              note.trim().length < 3 ||
              !expiry ||
              (mode === "DEFER" && !due)
            }
            onClick={() => {
              void act(true);
            }}
          >
            Soumettre au groupe
          </button>
        </>
      ) : null}
      {decision ? (
        <dl>
          <dt>Décision</dt>
          <dd>{decision.publicReference}</dd>
          <dt>État du consentement</dt>
          <dd>{decision.status}</dd>
          <dt>Choix</dt>
          <dd>{decision.payload.mode === "DEFER" ? "Report" : "Montant réduit"}</dd>
        </dl>
      ) : null}
      <p role="status">{message}</p>
    </section>
  );
}
