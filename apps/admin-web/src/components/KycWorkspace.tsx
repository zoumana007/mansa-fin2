import { useEffect, useRef, useState, type SyntheticEvent } from "react";

import type { ControlSession } from "../auth/control-session";
import { canReadKycAudit, canReviewKyc } from "../kyc/kyc-access";
import {
  listKycAudit,
  listKycReviewDocuments,
  downloadKycReviewDocument,
  listKycProfiles,
  reviewKycProfile,
  type ControlKycAuditEntry,
  type ControlKycProfile,
  type ControlKycDocument,
  type KycReviewDecision,
} from "../kyc/kyc-client";

interface KycWorkspaceProps {
  session: ControlSession;
}

const decisions: { value: KycReviewDecision; label: string }[] = [
  { value: "APPROVED", label: "Approuver" },
  { value: "ADDITIONAL_INFORMATION_REQUIRED", label: "Demander des informations" },
  { value: "REJECTED", label: "Rejeter" },
  { value: "SUSPENDED", label: "Suspendre" },
];

const reviewableStatuses = new Set(["SUBMITTED", "AUTOMATIC_REVIEW", "MANUAL_REVIEW"]);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "La file KYC ne peut pas être chargée.";
}

export function KycWorkspace({ session }: KycWorkspaceProps) {
  const [profiles, setProfiles] = useState<ControlKycProfile[]>([]);
  const [audit, setAudit] = useState<ControlKycAuditEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [decision, setDecision] = useState<KycReviewDecision>("APPROVED");
  const [reason, setReason] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<{
    profileId: string;
    documents: ControlKycDocument[];
  } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const reviewGeneration = useRef(0);

  const mayReview = canReviewKyc(session.access);
  const mayReadAudit = canReadKycAudit(session.access);
  const selected = profiles.find((profile) => profile.id === selectedId) ?? null;
  const selectedAudit = selectedId ? audit.filter((entry) => entry.profileId === selectedId) : [];
  const selectedVersion = selected?.version;

  useEffect(() => {
    const generation = ++reviewGeneration.current;
    if (selectedId !== null && mayReview) {
      void listKycReviewDocuments(session, selectedId)
        .then((documents) => {
          if (reviewGeneration.current === generation)
            setEvidence({ profileId: selectedId, documents });
        })
        .catch(() => {
          if (reviewGeneration.current === generation) {
            setEvidence(null);
            setError("Impossible de charger les pièces du dossier.");
          }
        });
    }
    return () => {
      reviewGeneration.current++;
    };
  }, [mayReview, selectedId, selectedVersion, session]);

  async function openDocument(id: string) {
    if (selectedId === null || downloading) return;
    const generation = reviewGeneration.current;
    setDownloading(true);
    setError(null);
    try {
      const result = await downloadKycReviewDocument(session, selectedId, id);
      if (reviewGeneration.current !== generation) return;
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = result.filename;
      try {
        document.body.append(link);
        link.click();
      } finally {
        link.remove();
        setTimeout(() => {
          URL.revokeObjectURL(url);
        }, 1000);
      }
    } catch (caught) {
      if (reviewGeneration.current === generation) setError(errorMessage(caught));
    } finally {
      setDownloading(false);
    }
  }

  useEffect(() => {
    let active = true;
    const profilesRequest = listKycProfiles(session);
    const auditRequest = mayReadAudit ? listKycAudit(session) : Promise.resolve([]);
    void Promise.all([profilesRequest, auditRequest])
      .then(([nextProfiles, nextAudit]) => {
        if (!active) return;
        setProfiles(nextProfiles);
        setAudit(nextAudit);
      })
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mayReadAudit, session]);

  async function submitDecision(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !mayReview) return;
    setSending(true);
    setError(null);
    try {
      const updated = await reviewKycProfile(session, selected.id, {
        decision,
        reason,
        expectedVersion: selected.version,
        ...(expiresAt === "" ? {} : { expiresAt: new Date(expiresAt).toISOString() }),
      });
      const nextAudit = mayReadAudit ? await listKycAudit(session) : audit;
      setProfiles((current) =>
        current.map((profile) => (profile.id === updated.id ? updated : profile)),
      );
      setAudit(nextAudit);
      setReason("");
      setExpiresAt("");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="workspace" aria-labelledby="kyc-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Workspace</p>
          <h2 id="kyc-title">Conformité KYC</h2>
        </div>
        <span className="count">{profiles.length} dossier(s)</span>
      </div>

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="kyc-layout">
        <div className="profile-list" aria-label="Dossiers KYC">
          {loading ? <p className="empty">Chargement…</p> : null}
          {!loading && profiles.length === 0 ? <p className="empty">Aucun dossier KYC.</p> : null}
          {profiles.map((profile) => (
            <button
              className={selectedId === profile.id ? "profile active" : "profile"}
              type="button"
              key={profile.id}
              aria-pressed={selectedId === profile.id}
              onClick={() => {
                setSelectedId(profile.id);
                setError(null);
              }}
            >
              <strong>{profile.countryCode}</strong>
              <span>{profile.userId}</span>
              <span>
                {profile.requestedLevel} · {profile.status}
              </span>
            </button>
          ))}
        </div>

        <article className="kyc-review" aria-live="polite">
          {selected ? (
            <>
              <header>
                <div>
                  <p className="eyebrow">Dossier version {selected.version}</p>
                  <h3>{selected.requestedLevel}</h3>
                </div>
                <span className="status-chip">{selected.status}</span>
              </header>
              <dl className="details">
                <div>
                  <dt>Pays</dt>
                  <dd>{selected.countryCode}</dd>
                </div>
                <div>
                  <dt>Niveau actuel</dt>
                  <dd>{selected.level}</dd>
                </div>
                <div>
                  <dt>Soumis le</dt>
                  <dd>
                    {selected.submittedAt
                      ? new Date(selected.submittedAt).toLocaleString("fr-FR")
                      : "Non soumis"}
                  </dd>
                </div>
                <div>
                  <dt>Motif actuel</dt>
                  <dd>{selected.decisionReason ?? "Aucun"}</dd>
                </div>
              </dl>
              {mayReview && evidence?.profileId === selected.id ? (
                <section aria-label="Pièces du dossier">
                  <h4>Pièces du dossier</h4>
                  {evidence.documents.length === 0 ? (
                    <p>Aucune pièce soumise à la revue.</p>
                  ) : (
                    <ul>
                      {evidence.documents.map((entry) => (
                        <li key={entry.id}>
                          <button
                            type="button"
                            disabled={downloading}
                            onClick={() => void openDocument(entry.id)}
                          >
                            Télécharger{" "}
                            {entry.kind === "PASSPORT"
                              ? "le passeport"
                              : entry.kind === "IDENTITY_FRONT"
                                ? "le recto"
                                : entry.kind === "IDENTITY_BACK"
                                  ? "le verso"
                                  : "la pièce"}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ) : null}

              {mayReview && reviewableStatuses.has(selected.status) ? (
                <form
                  className="review-form"
                  onSubmit={(event) => {
                    void submitDecision(event);
                  }}
                >
                  <label htmlFor="kyc-decision">Décision</label>
                  <select
                    id="kyc-decision"
                    value={decision}
                    onChange={(event) => {
                      setDecision(event.target.value as KycReviewDecision);
                    }}
                  >
                    {decisions.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <label htmlFor="kyc-reason">Motif obligatoire</label>
                  <textarea
                    id="kyc-reason"
                    required
                    minLength={3}
                    maxLength={500}
                    value={reason}
                    onChange={(event) => {
                      setReason(event.target.value);
                    }}
                  />
                  <label htmlFor="kyc-expiration">Expiration éventuelle</label>
                  <input
                    id="kyc-expiration"
                    type="datetime-local"
                    value={expiresAt}
                    onChange={(event) => {
                      setExpiresAt(event.target.value);
                    }}
                  />
                  <button type="submit" disabled={sending || reason.trim().length < 3}>
                    {sending ? "Décision en cours…" : "Confirmer la décision"}
                  </button>
                </form>
              ) : (
                <p className="empty">
                  {mayReview
                    ? "Ce dossier n’est pas dans un état révisable."
                    : "Permission de revue non accordée."}
                </p>
              )}

              {mayReadAudit ? (
                <div className="audit-list">
                  <h4>Journal du dossier</h4>
                  {selectedAudit.length === 0 ? <p className="empty">Aucun événement.</p> : null}
                  <ol>
                    {selectedAudit.map((entry) => (
                      <li key={entry.id}>
                        <strong>{entry.action}</strong>
                        <span>{new Date(entry.createdAt).toLocaleString("fr-FR")}</span>
                        {entry.reason ? <p>{entry.reason}</p> : null}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
            </>
          ) : (
            <p className="empty">Sélectionnez un dossier pour consulter sa situation.</p>
          )}
        </article>
      </div>
    </section>
  );
}
