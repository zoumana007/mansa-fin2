"use client";
import { useEffect, useState } from "react";
import type { ControlSession } from "../auth/control-session";
import {
  canManageReports,
  listBeneficiaryReports,
  updateBeneficiaryReport,
  type BeneficiaryReport,
} from "../risk/beneficiary-report-client";
export function BeneficiaryReportsWorkspace({ session }: { session: ControlSession }) {
  const [items, setItems] = useState<BeneficiaryReport[]>([]);
  const [selected, setSelected] = useState<BeneficiaryReport | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const manage = canManageReports(session);
  const load = () =>
    listBeneficiaryReports(session)
      .then(setItems)
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : "Chargement impossible.");
      });
  useEffect(() => {
    void load();
  }, [session]);
  async function update(status: Exclude<BeneficiaryReport["status"], "OPEN">) {
    if (!selected || !manage) return;
    try {
      await updateBeneficiaryReport(session, selected.id, {
        status,
        ...(note.trim() ? { resolutionNote: note.trim() } : {}),
      });
      setSelected(null);
      setNote("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mise à jour impossible.");
    }
  }
  return (
    <section className="workspace" aria-labelledby="beneficiary-reports-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Risk / Fraud</p>
          <h2 id="beneficiary-reports-title">Signalements bénéficiaires</h2>
        </div>
        <span className="count">{items.length} dossier(s)</span>
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="ticket-list">
        {items.map((item) => (
          <button
            className={selected?.id === item.id ? "ticket active" : "ticket"}
            type="button"
            key={item.id}
            onClick={() => {
              setSelected(item);
            }}
          >
            <strong>{item.publicReference}</strong>
            <span>{item.status}</span>
            <span>{item.reason}</span>
          </button>
        ))}
      </div>
      {selected ? (
        <article className="conversation">
          <h3>{selected.publicReference}</h3>
          <p>{selected.reason}</p>
          <label htmlFor="resolution-note">Note de résolution</label>
          <textarea
            id="resolution-note"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
            }}
            maxLength={1000}
          />
          {manage ? (
            <div className="actions">
              <button type="button" onClick={() => void update("IN_REVIEW")}>
                Prendre en revue
              </button>
              <button type="button" onClick={() => void update("RESOLVED")}>
                Résoudre
              </button>
              <button className="secondary" type="button" onClick={() => void update("DISMISSED")}>
                Rejeter
              </button>
            </div>
          ) : (
            <p className="empty">Permission de traitement non accordée.</p>
          )}
        </article>
      ) : null}
    </section>
  );
}
