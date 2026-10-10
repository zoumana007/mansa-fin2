import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";
import { canReviewTontineMemberIncidents } from "../tontine/tontine-dispute-access";
import {
  listTontineMemberIncidentEvidenceForReview,
  type TontineMemberIncidentEvidenceForReview,
} from "../tontine/tontine-dispute-control-client";
import {
  downloadTontineIncidentEvidenceForReview,
  saveIncidentEvidence,
} from "../tontine/tontine-incident-download";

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
  const [dossier, setDossier] = useState<{
    scope: string;
    group: string;
    incident: string;
    records: TontineMemberIncidentEvidenceForReview[];
  } | null>(null);
  useEffect(() => {
    current.current = scope;
    return () => {
      current.current = null;
    };
  }, [scope]);
  const visible = dossier?.scope === scope ? dossier : null;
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
      const records = await listTontineMemberIncidentEvidenceForReview(
        session,
        selectedGroup,
        selectedIncident,
      );
      if (current.current === scope)
        setDossier({ scope, group: selectedGroup, incident: selectedIncident, records });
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
      <p>Consultation conformité uniquement. Chaque téléchargement est contrôlé et audité.</p>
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
