"use client";

import { useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";
import { getControlTransferTrace, type ControlTransferTrace } from "../transfer/transfer-client";

export function TransferTraceWorkspace({ session }: { session: ControlSession }) {
  const [transferId, setTransferId] = useState("");
  const [trace, setTrace] = useState<ControlTransferTrace | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      setTrace(await getControlTransferTrace(session, transferId.trim()));
    } catch (caught) {
      setTrace(null);
      setError(
        caught instanceof Error ? caught.message : "Le transfert ne peut pas être consulté.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="workspace" aria-labelledby="transfer-trace-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Support</p>
          <h2 id="transfer-trace-title">Traçabilité des transferts</h2>
        </div>
        <span className="count">Lecture seule</span>
      </div>
      <form
        className="trace-form"
        onSubmit={(event) => {
          void submit(event);
        }}
      >
        <label htmlFor="transfer-id">UUID ou référence publique du transfert</label>
        <input
          id="transfer-id"
          required
          value={transferId}
          onChange={(event) => {
            setTransferId(event.target.value);
          }}
        />
        <button type="submit" disabled={loading}>
          {loading ? "Recherche…" : "Consulter"}
        </button>
      </form>
      {error === null ? null : (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {trace === null ? null : (
        <div className="trace-layout">
          <article className="trace-card">
            <h3>{trace.publicReference}</h3>
            <p>{trace.status}</p>
            <p>
              {trace.amount} {trace.currencyCode}
            </p>
            <p>Émetteur : {trace.senderWallet.publicReference}</p>
            <p>
              Destinataire : {trace.recipientUser.profile?.mansaIdentifier ?? trace.recipientHandle}
            </p>
            {trace.failureCode === null ? null : <p>Motif : {trace.failureCode}</p>}
          </article>
          <article className="trace-card">
            <h3>Ledger</h3>
            {trace.payment?.ledgerTransaction === null || trace.payment === null ? (
              <p>Aucune écriture Ledger associée.</p>
            ) : (
              <ul className="trace-list">
                {trace.payment.ledgerTransaction.entries.map((entry) => (
                  <li key={entry.sequence}>
                    {entry.direction} · {entry.amount} {entry.currencyCode} · {entry.label}
                  </li>
                ))}
              </ul>
            )}
          </article>
          <article className="trace-card">
            <h3>Reçu</h3>
            {trace.receipt === null ? (
              <p>Aucun reçu émis pour ce transfert.</p>
            ) : (
              <>
                <p>{trace.receipt.publicReference}</p>
                <p>
                  {trace.receipt.totalAmount} {trace.receipt.currencyCode} · {trace.receipt.status}
                </p>
                <p>Émis le {new Date(trace.receipt.issuedAt).toLocaleString("fr-FR")}</p>
              </>
            )}
          </article>
          <article className="trace-card">
            <h3>Revue de conformité</h3>
            {trace.reviewedTransfer === null && trace.reviewReplacement === null ? (
              <p>Aucune reprise de transfert associée.</p>
            ) : (
              <ul className="trace-list">
                {trace.reviewedTransfer === null ? null : (
                  <li>
                    Reprise de {trace.reviewedTransfer.publicReference} ·{" "}
                    {trace.reviewedTransfer.status}
                  </li>
                )}
                {trace.reviewReplacement === null ? null : (
                  <li>
                    Remplacé par {trace.reviewReplacement.publicReference} ·{" "}
                    {trace.reviewReplacement.status}
                  </li>
                )}
              </ul>
            )}
          </article>
          <article className="trace-card">
            <h3>Notifications</h3>
            {trace.notifications.length === 0 ? (
              <p>Aucune notification associée.</p>
            ) : (
              <ul className="trace-list">
                {trace.notifications.map((notification) => (
                  <li key={`${notification.type}:${notification.recipientUserId}`}>
                    {notification.type} · {notification.status} ·{" "}
                    {new Date(notification.createdAt).toLocaleString("fr-FR")}
                  </li>
                ))}
              </ul>
            )}
          </article>
          <article className="trace-card">
            <h3>Audit</h3>
            <ul className="trace-list">
              {trace.auditEntries.map((entry) => (
                <li key={`${entry.action}:${entry.createdAt}`}>
                  {entry.action} · {new Date(entry.createdAt).toLocaleString("fr-FR")}
                </li>
              ))}
            </ul>
          </article>
        </div>
      )}
    </section>
  );
}
