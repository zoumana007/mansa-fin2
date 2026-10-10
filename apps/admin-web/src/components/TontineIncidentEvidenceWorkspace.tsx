import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";
import { canReviewTontineMemberIncidents } from "../tontine/tontine-dispute-access";
import {
  listTontineMemberIncidentEvidenceForReview,
  transitionTontineMemberIncident,
  type TontineMemberIncidentEvidenceForReview,
} from "../tontine/tontine-dispute-control-client";
import {
  downloadTontineIncidentEvidenceForReview,
  saveIncidentEvidence,
} from "../tontine/tontine-incident-download";
import {
  listIncidentQueue,
  readIncidentReview,
  incidentReviewActions,
  type IncidentQueue,
  type IncidentReview,
} from "../tontine/tontine-incident-review-client";

export function TontineIncidentEvidenceWorkspace({ session }: { session: ControlSession }) {
  const allowed = canReviewTontineMemberIncidents(session.access);
  const scope = `${session.apiBaseUrl}:${session.accessToken}:${String(allowed)}`;
  const current = useRef<string | null>(scope);
  current.current = scope;
  const running = useRef(false);
  const [group, setGroup] = useState("");
  const [incident, setIncident] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [environment, setEnvironment] = useState("development");
  const [country, setCountry] = useState("");
  const [status, setStatus] = useState("");
  const [queue, setQueue] = useState<IncidentQueue | null>(null);
  const [note, setNote] = useState("");
  const [dossier, setDossier] = useState<{
    scope: string;
    group: string;
    incident: string;
    records: TontineMemberIncidentEvidenceForReview[];
    review: IncidentReview;
  } | null>(null);
  useEffect(() => {
    current.current = scope;
    return () => {
      current.current = null;
    };
  }, [scope]);
  const visible = dossier?.scope === scope ? dossier : null;
  async function loadQueue(cursor?: string) {
    if (!allowed || running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    setQueue(null);
    try {
      const result = await listIncidentQueue(session, {
        environment: environment.trim(),
        ...(country ? { countryCode: country } : {}),
        ...(status ? { status } : {}),
        ...(cursor ? { cursor } : {}),
      });
      if (current.current === scope) setQueue(result);
    } catch {
      if (current.current === scope) setError("La liste des incidents ne peut pas être chargée.");
    } finally {
      running.current = false;
      if (current.current === scope) setBusy(false);
    }
  }
  async function decide(action: Parameters<typeof transitionTontineMemberIncident>[3]) {
    if (!allowed || !visible || running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    const selected = visible;
    setDossier(null);
    setQueue(null);
    try {
      await transitionTontineMemberIncident(
        session,
        selected.group,
        selected.incident,
        action,
        note.trim() || undefined,
      );
      const review = await readIncidentReview(session, selected.group, selected.incident);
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
  async function load(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!allowed || running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    setDossier(null);
    const selectedGroup = group.trim(),
      selectedIncident = incident.trim();
    try {
      const [records, review] = await Promise.all([
        listTontineMemberIncidentEvidenceForReview(session, selectedGroup, selectedIncident),
        readIncidentReview(session, selectedGroup, selectedIncident),
      ]);
      if (current.current === scope) {
        setDossier({ scope, group: selectedGroup, incident: selectedIncident, records, review });
        setNote("");
      }
    } catch {
      if (current.current === scope)
        setError("Ce dossier n’est pas accessible. Vérifiez les références et votre session.");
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
      const file = await downloadTontineIncidentEvidenceForReview(
        session,
        visible.group,
        visible.incident,
        evidence,
      );
      if (current.current === scope) saveIncidentEvidence(file);
    } catch {
      if (current.current === scope)
        setError(
          "Le justificatif n’a pas pu être téléchargé. Une ancienne référence sans fichier vérifié n’est pas téléchargeable.",
        );
    } finally {
      running.current = false;
      if (current.current === scope) setBusy(false);
    }
  }
  if (!allowed) return null;
  return (
    <section className="workspace" aria-labelledby="tontine-evidence-title" aria-busy={busy}>
      <div className="workspace-heading">
        <h2 id="tontine-evidence-title">Justificatifs des incidents Tontine</h2>
      </div>
      <p>Revue conformité. Chaque décision et téléchargement est contrôlé et audité.</p>
      <form
        className="review-form"
        onSubmit={(event) => {
          event.preventDefault();
          void loadQueue();
        }}
      >
        <label htmlFor="incident-environment">Environnement</label>
        <input
          id="incident-environment"
          required
          pattern="[A-Za-z][A-Za-z0-9_-]{0,29}"
          value={environment}
          disabled={busy}
          onChange={(event) => {
            setEnvironment(event.target.value);
            setQueue(null);
          }}
        />
        <label htmlFor="incident-country">Pays (facultatif)</label>
        <input
          id="incident-country"
          maxLength={2}
          pattern="[A-Z]{2}"
          value={country}
          disabled={busy}
          onChange={(event) => {
            setCountry(event.target.value.toUpperCase());
            setQueue(null);
          }}
        />
        <label htmlFor="incident-status">Statut</label>
        <select
          id="incident-status"
          value={status}
          disabled={busy}
          onChange={(event) => {
            setStatus(event.target.value);
            setQueue(null);
          }}
        >
          <option value="">À traiter</option>
          <option value="REPORTED">Signalé</option>
          <option value="EVIDENCE_REQUIRED">Justificatifs demandés</option>
          <option value="UNDER_REVIEW">En revue</option>
          <option value="APPROVED">Approuvé</option>
          <option value="REJECTED">Rejeté</option>
          <option value="CLOSED">Clos</option>
        </select>
        <button disabled={busy} type="submit">
          Lister les incidents à traiter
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
                    setIncident(item.publicReference);
                    setDossier(null);
                  }}
                >
                  {item.tontine.name} — {item.status} — {item._count.evidence} justificatifs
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
        <label htmlFor="tontine-evidence-group">Référence Tontine</label>
        <input
          id="tontine-evidence-group"
          required
          maxLength={150}
          value={group}
          disabled={busy}
          onChange={(event) => {
            setGroup(event.target.value);
          }}
        />
        <label htmlFor="tontine-evidence-incident">Référence de l’incident</label>
        <input
          id="tontine-evidence-incident"
          required
          maxLength={150}
          value={incident}
          disabled={busy}
          onChange={(event) => {
            setIncident(event.target.value);
          }}
        />
        <button type="submit" disabled={busy || !group.trim() || !incident.trim()}>
          {busy ? "Chargement…" : "Consulter le dossier"}
        </button>
      </form>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {visible ? (
        <div aria-live="polite">
          <h3>{visible.incident}</h3>
          <p>
            {visible.review.type} — {visible.review.status}
          </p>
          <p>{visible.review.reason}</p>
          <p>Aucune décision ne déclenche un paiement automatique.</p>
          <label htmlFor="incident-decision-note">Motif de décision</label>
          <textarea
            id="incident-decision-note"
            maxLength={1000}
            value={note}
            disabled={busy}
            onChange={(event) => {
              setNote(event.target.value);
            }}
          />
          {incidentReviewActions(visible.review.status).map((action) => (
            <button
              key={action}
              type="button"
              disabled={
                busy || ((action === "APPROVE" || action === "REJECT") && note.trim().length < 3)
              }
              onClick={() => {
                void decide(action);
              }}
            >
              {
                {
                  REQUEST_EVIDENCE: "Demander des justificatifs",
                  BEGIN_REVIEW: "Commencer la revue",
                  APPROVE: "Approuver le dossier",
                  REJECT: "Rejeter le dossier",
                  CLOSE: "Clore le dossier",
                }[action]
              }
            </button>
          ))}
          {visible.records.length === 0 ? (
            <p className="empty">Aucun justificatif enregistré.</p>
          ) : null}
          <ul>
            {visible.records.map((record) => (
              <li key={record.publicReference}>
                <strong>{record.publicReference}</strong>
                <p>{new Date(record.submittedAt).toLocaleString("fr-FR")}</p>
                {record.description ? <p>{record.description}</p> : null}
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Télécharger le justificatif ${record.publicReference}`}
                  onClick={() => {
                    void download(record.publicReference);
                  }}
                >
                  Télécharger le justificatif
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
