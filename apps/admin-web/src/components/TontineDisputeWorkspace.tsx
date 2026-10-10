import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";
import { canResolveTontineDisputes } from "../tontine/tontine-dispute-access";
import {
  listTontineDisputeEvidenceForReview,
  transitionTontineDispute,
  type TontineDisputeAction,
  type TontineDisputeEvidenceForReview,
} from "../tontine/tontine-dispute-control-client";
import {
  readDisputeReview,
  disputeReviewActions,
  disputeActionLabels,
  type DisputeReview,
} from "../tontine/tontine-dispute-review";

export function TontineDisputeWorkspace({ session }: { session: ControlSession }) {
  const allowed = canResolveTontineDisputes(session.access);
  const scope = `${session.apiBaseUrl}:${session.accessToken}:${String(allowed)}`;
  const current = useRef<string | null>(scope);
  current.current = scope;
  const running = useRef(false);
  const [group, setGroup] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [action, setAction] = useState<TontineDisputeAction | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dossier, setDossier] = useState<{
    scope: string;
    group: string;
    review: DisputeReview;
    evidence: TontineDisputeEvidenceForReview[];
  } | null>(null);
  useEffect(() => {
    current.current = scope;
    return () => {
      current.current = null;
    };
  }, [scope]);
  const visible = dossier?.scope === scope ? dossier : null;
  const actions = visible ? disputeReviewActions(visible.review.status) : [];
  async function load(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!allowed || running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    setDossier(null);
    setAction("");
    setNote("");
    const selectedGroup = group.trim(),
      selectedReference = reference.trim();
    try {
      const [review, evidence] = await Promise.all([
        readDisputeReview(session, selectedGroup, selectedReference),
        listTontineDisputeEvidenceForReview(session, selectedGroup, selectedReference),
      ]);
      if (current.current === scope) setDossier({ scope, group: selectedGroup, review, evidence });
    } catch {
      if (current.current === scope)
        setError("Le dossier n’est pas accessible. Vérifiez les références et votre session.");
    } finally {
      running.current = false;
      if (current.current === scope) setBusy(false);
    }
  }
  async function decide(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!allowed || !visible || running.current || !action || !actions.includes(action)) return;
    const selected = visible,
      selectedAction = action;
    running.current = true;
    setBusy(true);
    setError("");
    setDossier(null);
    setAction("");
    try {
      await transitionTontineDispute(
        session,
        selected.group,
        selected.review.publicReference,
        selectedAction,
        note.trim() || undefined,
      );
      const review = await readDisputeReview(
        session,
        selected.group,
        selected.review.publicReference,
      );
      if (current.current === scope) {
        setDossier({ ...selected, review });
        setNote("");
      }
    } catch {
      if (current.current === scope)
        setError("Décision non confirmée. Rechargez le dossier avant toute nouvelle action.");
    } finally {
      running.current = false;
      if (current.current === scope) setBusy(false);
    }
  }
  if (!allowed) return null;
  return (
    <section className="workspace" aria-labelledby="tontine-dispute-title" aria-busy={busy}>
      <div className="workspace-heading">
        <h2 id="tontine-dispute-title">Litiges Tontine</h2>
      </div>
      <p>Traitement audité. Une décision ne déclenche ni remboursement ni correction de solde.</p>
      <form
        className="review-form"
        onSubmit={(event) => {
          void load(event);
        }}
      >
        <label htmlFor="dispute-group">Référence Tontine</label>
        <input
          id="dispute-group"
          required
          maxLength={150}
          disabled={busy}
          value={group}
          onChange={(event) => {
            setGroup(event.target.value);
            setDossier(null);
          }}
        />
        <label htmlFor="dispute-reference">Référence du litige</label>
        <input
          id="dispute-reference"
          required
          maxLength={150}
          disabled={busy}
          value={reference}
          onChange={(event) => {
            setReference(event.target.value);
            setDossier(null);
          }}
        />
        <button type="submit" disabled={busy || !group.trim() || !reference.trim()}>
          Consulter le dossier
        </button>
      </form>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {visible ? (
        <div aria-live="polite">
          <h3>{visible.review.publicReference}</h3>
          <p>
            {visible.review.type} — {visible.review.status}
          </p>
          <p>{visible.review.reason}</p>
          {visible.review.subjectReference ? (
            <p>Opération concernée : {visible.review.subjectReference}</p>
          ) : null}
          <h4>Preuves déposées</h4>
          {visible.evidence.length === 0 ? (
            <p>Aucune preuve déposée.</p>
          ) : (
            <ul>
              {visible.evidence.map((item) => (
                <li key={item.publicReference}>
                  <strong>{item.financialDocument.publicReference}</strong>
                  <p>
                    {item.financialDocument.documentType} — {item.financialDocument.status}
                  </p>
                  {item.description ? <p>{item.description}</p> : null}
                </li>
              ))}
            </ul>
          )}
          {actions.length ? (
            <form
              className="review-form"
              onSubmit={(event) => {
                void decide(event);
              }}
            >
              <label htmlFor="dispute-action">Décision</label>
              <select
                id="dispute-action"
                required
                disabled={busy}
                value={action}
                onChange={(event) => {
                  setAction(event.target.value as TontineDisputeAction | "");
                }}
              >
                <option value="">Choisir une action</option>
                {actions.map((value) => (
                  <option key={value} value={value}>
                    {disputeActionLabels[value]}
                  </option>
                ))}
              </select>
              <label htmlFor="dispute-note">Motif interne</label>
              <textarea
                id="dispute-note"
                maxLength={1000}
                disabled={busy}
                value={note}
                onChange={(event) => {
                  setNote(event.target.value);
                }}
              />
              <button
                type="submit"
                disabled={
                  busy ||
                  !action ||
                  ((action === "RESOLVE" || action === "FINALIZE") && note.trim().length < 3) ||
                  (note.trim().length > 0 && note.trim().length < 3)
                }
              >
                Confirmer la décision
              </button>
            </form>
          ) : (
            <p>Ce dossier est clôturé. Aucune autre décision n’est proposée.</p>
          )}
        </div>
      ) : null}
    </section>
  );
}
