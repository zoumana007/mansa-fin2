import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";
import {
  downloadTontineDisputeEvidenceForReview,
  saveIncidentEvidence,
} from "../tontine/tontine-incident-download";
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
  listDisputeQueue,
  type DisputeQueue,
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
  const [environment, setEnvironment] = useState("development");
  const [country, setCountry] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [search, setSearch] = useState("");
  const [queue, setQueue] = useState<DisputeQueue | null>(null);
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
  async function loadQueue(cursor?: string) {
    if (!allowed || running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    setQueue(null);
    try {
      const result = await listDisputeQueue(session, {
        environment: environment.trim(),
        ...(country ? { countryCode: country } : {}),
        ...(filterStatus ? { status: filterStatus } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(cursor ? { cursor } : {}),
      });
      if (current.current === scope) setQueue(result);
    } catch {
      if (current.current === scope) setError("La liste des litiges ne peut pas être chargée.");
    } finally {
      running.current = false;
      if (current.current === scope) setBusy(false);
    }
  }
  async function download(evidence: string) {
    if (!allowed || !visible || running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      const file = await downloadTontineDisputeEvidenceForReview(
        session,
        visible.group,
        visible.review.publicReference,
        evidence,
      );
      if (current.current === scope) saveIncidentEvidence(file);
    } catch {
      if (current.current === scope)
        setError(
          "Ce document n’a pas pu être téléchargé. Seuls les reçus Tontine vérifiés sont pris en charge par ce parcours.",
        );
    } finally {
      running.current = false;
      if (current.current === scope) setBusy(false);
    }
  }
  async function load(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!allowed || running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    setDossier(null);
    setAction("");
    setQueue(null);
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
    setQueue(null);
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
          event.preventDefault();
          void loadQueue();
        }}
      >
        <label htmlFor="dispute-environment">Environnement</label>
        <input
          id="dispute-environment"
          required
          pattern="[A-Za-z][A-Za-z0-9_-]{0,29}"
          value={environment}
          disabled={busy}
          onChange={(event) => {
            setEnvironment(event.target.value);
            setQueue(null);
          }}
        />
        <label htmlFor="dispute-country">Pays (facultatif)</label>
        <input
          id="dispute-country"
          maxLength={2}
          pattern="[A-Z]{2}"
          value={country}
          disabled={busy}
          onChange={(event) => {
            setCountry(event.target.value.toUpperCase());
            setQueue(null);
          }}
        />
        <label htmlFor="dispute-search">Nom de tontine ou référence</label>
        <input
          id="dispute-search"
          maxLength={120}
          value={search}
          disabled={busy}
          onChange={(event) => {
            setSearch(event.target.value);
            setQueue(null);
          }}
        />
        <label htmlFor="dispute-status">Statut</label>
        <select
          id="dispute-status"
          value={filterStatus}
          disabled={busy}
          onChange={(event) => {
            setFilterStatus(event.target.value);
            setQueue(null);
          }}
        >
          <option value="">Non clos</option>
          {[
            "OPEN",
            "TRIAGED",
            "EVIDENCE_REQUESTED",
            "UNDER_REVIEW",
            "RESOLVED",
            "APPEAL_ALLOWED",
            "FINAL",
          ].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <button type="submit" disabled={busy}>
          Rechercher les litiges
        </button>
      </form>
      {queue ? (
        <div>
          <p>{queue.items.length} dossiers sur cette page</p>
          <ul>
            {queue.items.map((item) => (
              <li key={item.publicReference}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setGroup(item.tontine.publicReference);
                    setReference(item.publicReference);
                    setDossier(null);
                  }}
                >
                  {item.tontine.name} — {item.status} — {item.publicReference}
                </button>
              </li>
            ))}
          </ul>
          {queue.nextCursor ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void loadQueue(queue.nextCursor ?? undefined);
              }}
            >
              Page suivante
            </button>
          ) : null}
        </div>
      ) : null}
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
                  {item.financialDocument.documentType === "PAYMENT_RECEIPT" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void download(item.publicReference);
                      }}
                    >
                      Télécharger le reçu vérifié
                    </button>
                  ) : null}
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
