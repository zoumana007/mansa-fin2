"use client";
import { useCallback, useEffect, useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";
import {
  canCreateMansaPlus,
  createMansaPlusDraft,
  listMansaPlusSnapshots,
  transitionMansaPlusSnapshot,
  type MansaPlusSnapshotSummary,
} from "../mansa-plus/mansa-plus-control-client";

const defaultSections = "[]";
function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Mansa+ est indisponible.";
}
export function MansaPlusWorkspace({ session }: { session: ControlSession }) {
  const [snapshots, setSnapshots] = useState<MansaPlusSnapshotSummary[]>([]);
  const [countryCode, setCountryCode] = useState("ML");
  const [locale, setLocale] = useState("fr-ML");
  const [validFrom, setValidFrom] = useState(new Date().toISOString().slice(0, 16));
  const [sections, setSections] = useState(defaultSections);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const load = useCallback(async () => {
    setSnapshots(await listMansaPlusSnapshots(session));
  }, [session]);
  useEffect(() => {
    void load().catch((error: unknown) => {
      setFeedback(errorMessage(error));
    });
  }, [load]);
  async function create(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim().length < 3) {
      setFeedback("Indiquez une justification d’au moins trois caractères.");
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(sections);
    } catch {
      setFeedback("Les sections doivent être un JSON valide.");
      return;
    }
    if (!Array.isArray(parsed)) {
      setFeedback("Les sections doivent être une liste JSON.");
      return;
    }
    setPending(true);
    setFeedback(null);
    try {
      await createMansaPlusDraft(session, {
        countryCode: countryCode.toUpperCase(),
        locale,
        reason: reason.trim(),
        sections: parsed,
        validFrom: new Date(validFrom).toISOString(),
      });
      await load();
      setFeedback("Brouillon Mansa+ créé et audité.");
    } catch (error) {
      setFeedback(errorMessage(error));
    } finally {
      setPending(false);
    }
  }
  async function transition(
    snapshot: MansaPlusSnapshotSummary,
    action: "submit" | "review" | "approve" | "publish",
  ) {
    if (reason.trim().length < 3) {
      setFeedback("Indiquez une justification avant la transition.");
      return;
    }
    setPending(true);
    setFeedback(null);
    try {
      await transitionMansaPlusSnapshot(session, snapshot.id, action, reason.trim());
      await load();
      setFeedback("Transition Mansa+ enregistrée et auditée.");
    } catch (error) {
      setFeedback(errorMessage(error));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="workspace" aria-labelledby="mansa-plus-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Mansa Control</p>
          <h2 id="mansa-plus-title">Mansa+ Content Studio</h2>
        </div>
      </div>
      <p>
        Les contenus restent des données validées : aucune offre, route ou règle financière
        arbitraire ne peut être publiée.
      </p>
      <div className="capability-layout">
        <form className="trace-card auth-form" onSubmit={(event) => void create(event)}>
          <label htmlFor="plus-country">Pays</label>
          <input
            id="plus-country"
            maxLength={2}
            required
            value={countryCode}
            onChange={(event) => {
              setCountryCode(event.target.value);
            }}
          />
          <label htmlFor="plus-locale">Langue</label>
          <input
            id="plus-locale"
            required
            value={locale}
            onChange={(event) => {
              setLocale(event.target.value);
            }}
          />
          <label htmlFor="plus-date">Disponible à partir du</label>
          <input
            id="plus-date"
            required
            type="datetime-local"
            value={validFrom}
            onChange={(event) => {
              setValidFrom(event.target.value);
            }}
          />
          <label htmlFor="plus-sections">Sections JSON validées</label>
          <p>Pour remplacer un visuel de présentation, ajoutez <code>imageUrl</code> à l’élément concerné : une image publique HTTPS au format JPEG, PNG ou WebP, sans paramètres.</p>
          <textarea
            id="plus-sections"
            required
            value={sections}
            onChange={(event) => {
              setSections(event.target.value);
            }}
          />
          <label htmlFor="plus-reason">Justification d’audit</label>
          <input
            id="plus-reason"
            minLength={3}
            required
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
          <button disabled={!canCreateMansaPlus(session) || pending} type="submit">
            Créer le brouillon
          </button>
        </form>
        <div className="trace-card">
          <h3>Versions publiables</h3>
          <ul className="trace-list">
            {snapshots.map((snapshot) => (
              <li key={snapshot.id}>
                <strong>
                  v{snapshot.version} · {snapshot.countryCode} · {snapshot.locale}
                </strong>
                <br />
                {snapshot.status}
                <div className="actions">
                  {snapshot.status === "DRAFT" ? (
                    <button
                      disabled={pending}
                      type="button"
                      onClick={() => void transition(snapshot, "submit")}
                    >
                      Soumettre
                    </button>
                  ) : null}
                  {snapshot.status === "CONTENT_REVIEW" ? (
                    <button
                      disabled={pending}
                      type="button"
                      onClick={() => void transition(snapshot, "review")}
                    >
                      Revoir
                    </button>
                  ) : null}
                  {snapshot.status === "RULE_VALIDATION" ? (
                    <button
                      disabled={pending}
                      type="button"
                      onClick={() => void transition(snapshot, "approve")}
                    >
                      Approuver
                    </button>
                  ) : null}
                  {snapshot.status === "PREVIEW" ? (
                    <button
                      disabled={pending}
                      type="button"
                      onClick={() => void transition(snapshot, "publish")}
                    >
                      Publier
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {feedback === null ? null : <p role="status">{feedback}</p>}
    </section>
  );
}
