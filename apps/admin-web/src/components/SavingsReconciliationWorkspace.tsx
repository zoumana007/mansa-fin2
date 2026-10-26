"use client";

import { useEffect, useRef, useState } from "react";
import type { ControlSession } from "../auth/control-session";
import {
  canReconcileSavings,
  readSavingsDiagnosis,
  readSavingsReview,
  readSavingsResolution,
  proposeSavingsReview,
  decideSavingsReview,
  repairSavingsReview,
  type SavingsDiagnosis,
  type SavingsReview,
  type SavingsResolution,
  type SavingsKind,
} from "../savings/savings-reconciliation-client";

function displayDate(value: string | null) {
  return value === null
    ? "—"
    : `${new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(value))} UTC`;
}

export function SavingsReconciliationWorkspace({ session }: { session: ControlSession }) {
  const [kind, setKind] = useState<SavingsKind>("WITHDRAWAL");
  const [operationId, setOperationId] = useState("");
  const [reviewId, setReviewId] = useState("");
  const [diagnosis, setDiagnosis] = useState<SavingsDiagnosis | null>(null);
  const [review, setReview] = useState<SavingsReview | null>(null);
  const [receipt, setReceipt] = useState<SavingsResolution | null>(null);
  const [checked, setChecked] = useState(false);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const running = useRef(false),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function run<T>(
    task: () => Promise<T>,
    apply: (value: T) => void,
    mutation: boolean | "proposal" = false,
  ) {
    if (running.current || !canReconcileSavings(session)) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    setConfirmed(false);
    if (mutation === true) setUncertain(true);
    try {
      const value = await task();
      if (alive.current) {
        apply(value);
        if (mutation) setUncertain(false);
      }
    } catch {
      if (alive.current)
        setMessage(
          mutation === "proposal"
            ? "Création non confirmée. Revérifiez l’opération et réutilisez la même justification pour retrouver une proposition identique, sans duplication."
            : mutation
              ? "Résultat non confirmé. Ne considérez pas l’action comme échouée : rechargez le dossier et son reçu avant toute nouvelle action."
              : "Chargement impossible. Vérifiez la référence, vos droits et la connexion.",
        );
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }
  function clearReview() {
    setReview(null);
    setReceipt(null);
    setConfirmed(false);
    setChecked(false);
  }
  const ready =
    confirmed && reason.trim().length >= 5 && reason.trim().length <= 1000 && !busy && !uncertain;
  async function loadReview() {
    if (running.current) return;
    setDiagnosis(null);
    clearReview();
    await run(
      async () => {
        const [next, resolution] = await Promise.all([
          readSavingsReview(session, reviewId.trim()),
          readSavingsResolution(session, reviewId.trim()),
        ]);
        if (
          resolution !== null &&
          (resolution.outcome.id !== next.diagnosis.id ||
            resolution.outcome.kind !== next.diagnosis.kind)
        )
          throw new Error("Receipt mismatch");
        return { next, resolution };
      },
      ({ next, resolution }) => {
        setReview(next);
        setReceipt(resolution);
        setChecked(true);
        setUncertain(false);
        setMessage("Dossier et reçu revérifiés.");
      },
    );
  }
  function decide(approved: boolean) {
    if (!ready || review?.status !== "OPEN" || !canReconcileSavings(session, "decide")) return;
    void run(
      () => decideSavingsReview(session, review.id, approved, reason),
      (next) => {
        setReview(next);
        setChecked(false);
        setMessage(
          approved
            ? "Revue approuvée. Rechargez le dossier et le reçu avant réparation."
            : "Revue rejetée. Aucun mouvement modifié.",
        );
      },
      true,
    );
  }

  if (!canReconcileSavings(session)) return null;
  return (
    <section className="workspace" aria-labelledby="savings-reconciliation-title" aria-busy={busy}>
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Mansa Control · Épargne</p>
          <h2 id="savings-reconciliation-title">Réconciliation</h2>
        </div>
      </div>
      <p>
        Vérifier une preuve, la faire valider par un autre opérateur, puis réparer les métadonnées.
        Aucun nouveau débit. Une approbation n’est pas une résolution.
      </p>
      <form
        className="trace-card auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (running.current) return;
          clearReview();
          setReviewId("");
          setDiagnosis(null);
          void run(() => readSavingsDiagnosis(session, kind, operationId.trim()), setDiagnosis);
        }}
      >
        <h3>1. Examiner une opération</h3>
        <label htmlFor="savings-kind">Type d’opération</label>
        <select
          id="savings-kind"
          disabled={busy || uncertain}
          value={kind}
          onChange={(event) => {
            setKind(event.target.value === "WITHDRAWAL" ? "WITHDRAWAL" : "RULE_RUN");
            setDiagnosis(null);
            clearReview();
            setReviewId("");
            setConfirmed(false);
          }}
        >
          <option value="WITHDRAWAL">Retrait partagé</option>
          <option value="RULE_RUN">Échéance automatique</option>
        </select>
        <label htmlFor="savings-operation">Référence UUID de l’opération</label>
        <input
          id="savings-operation"
          required
          disabled={busy || uncertain}
          value={operationId}
          onChange={(event) => {
            setOperationId(event.target.value);
            setDiagnosis(null);
            clearReview();
            setReviewId("");
            setConfirmed(false);
          }}
        />
        <button type="submit" disabled={busy || uncertain}>
          Vérifier la preuve
        </button>
        {diagnosis === null ? null : (
          <>
            <p>
              Montant en unités mineures :{" "}
              <strong>
                {diagnosis.amount} {diagnosis.currencyCode}
              </strong>
            </p>
            <p>
              État : {diagnosis.status} · Preuve :{" "}
              {diagnosis.proof === "CONFIRMED"
                ? "confirmée"
                : diagnosis.proof === "ABSENT"
                  ? "absente"
                  : "incohérente"}
            </p>
            <p>
              {diagnosis.requiresReview
                ? "Une revue est nécessaire. Ce constat n’autorise pas une réparation."
                : "Aucun écart identifié dans ce diagnostic ciblé."}
            </p>
            <button
              type="button"
              disabled={
                !ready || !diagnosis.requiresReview || !canReconcileSavings(session, "propose")
              }
              onClick={() => {
                if (!ready || !canReconcileSavings(session, "propose")) return;
                void run(
                  () => proposeSavingsReview(session, diagnosis.kind, diagnosis.id, reason),
                  (next) => {
                    setReview(next);
                    setReviewId(next.id);
                    setReceipt(null);
                    setChecked(false);
                    setMessage(
                      "Référence du dossier disponible ci-dessous. Une validation distincte est requise.",
                    );
                  },
                  "proposal",
                );
              }}
            >
              Créer la revue de preuve
            </button>
          </>
        )}
      </form>
      <form
        className="trace-card auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          void loadReview();
        }}
      >
        <h3>2. Charger un dossier</h3>
        <label htmlFor="savings-review">Référence UUID de la revue</label>
        <input
          id="savings-review"
          required
          disabled={busy || uncertain}
          value={reviewId}
          onChange={(event) => {
            setReviewId(event.target.value);
            setDiagnosis(null);
            clearReview();
          }}
        />
        <button type="submit" disabled={busy}>
          Charger / revérifier le dossier et le reçu
        </button>
      </form>
      <div className="trace-card auth-form">
        <label htmlFor="savings-note">Justification de l’action (audit)</label>
        <textarea
          id="savings-note"
          minLength={5}
          maxLength={1000}
          disabled={busy || uncertain}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setConfirmed(false);
          }}
        />
        <label>
          <input
            type="checkbox"
            checked={confirmed}
            disabled={busy || uncertain}
            onChange={(event) => {
              setConfirmed(event.target.checked);
            }}
          />{" "}
          Je confirme la référence, les preuves présentées et la justification avant cette action.
        </label>
        <p>
          Le serveur interdit l’auto-validation et l’exécution par le proposant. Un refus ne peut
          pas être contourné ici.
        </p>
      </div>
      {review === null ? null : (
        <article className="trace-card">
          <h3>
            3. Revue{" "}
            {review.status === "OPEN"
              ? "ouverte"
              : review.status === "APPROVED"
                ? "approuvée"
                : "rejetée"}
          </h3>
          <p className="breakable">
            Référence : {review.id} · Opération : {review.diagnosis.id}
          </p>
          <p>
            Montant en unités mineures : {review.diagnosis.amount} {review.diagnosis.currencyCode}
          </p>
          <p>Motif proposé : {review.proposalReason}</p>
          <p className="breakable">
            Proposant : {review.proposedByUserId} · {displayDate(review.proposedAt)}
          </p>
          {review.reviewedByUserId === null ? null : (
            <p className="breakable">
              Vérificateur : {review.reviewedByUserId} · {displayDate(review.reviewedAt)} ·{" "}
              {review.reviewReason}
            </p>
          )}
          <div className="actions">
            <button
              type="button"
              disabled={
                !ready || review.status !== "OPEN" || !canReconcileSavings(session, "decide")
              }
              onClick={() => {
                decide(true);
              }}
            >
              Approuver la preuve
            </button>
            <button
              type="button"
              disabled={
                !ready || review.status !== "OPEN" || !canReconcileSavings(session, "decide")
              }
              onClick={() => {
                decide(false);
              }}
            >
              Rejeter la revue
            </button>
            <button
              type="button"
              disabled={
                !ready ||
                !checked ||
                receipt !== null ||
                review.status !== "APPROVED" ||
                !canReconcileSavings(session, "execute")
              }
              onClick={() => {
                if (
                  !ready ||
                  !checked ||
                  receipt !== null ||
                  review.status !== "APPROVED" ||
                  !canReconcileSavings(session, "execute")
                )
                  return;
                void run(
                  async () => {
                    const result = await repairSavingsReview(session, review.id, reason);
                    if (
                      result.outcome.id !== review.diagnosis.id ||
                      result.outcome.kind !== review.diagnosis.kind
                    )
                      throw new Error("Receipt mismatch");
                    return result;
                  },
                  (next) => {
                    setReceipt(next);
                    setMessage(
                      "Métadonnées réparées et reçu enregistré. Aucun argent déplacé ; aucune règle reprise automatiquement.",
                    );
                  },
                  true,
                );
              }}
            >
              Réparer sur preuve approuvée
            </button>
          </div>
        </article>
      )}
      {receipt === null ? null : (
        <article className="trace-card">
          <h3>Résolution enregistrée</h3>
          <p className="breakable">
            Reçu : {receipt.id} · Ledger : {receipt.ledgerTransactionId}
          </p>
          <p>
            État après réparation : {receipt.outcome.status} · {displayDate(receipt.executedAt)}
          </p>
          <p>{receipt.reason}</p>
          <p>
            Ce reçu est historique et immuable. Il ne remplace pas un nouveau diagnostic de
            l’opération.
          </p>
        </article>
      )}
      <p role="status" aria-live="polite">
        {message}
      </p>
      <p>
        Les preuves absentes, écarts de montant, compteurs inexpliqués ou mouvements liés restent à
        investiguer. Aucun bouton ne force une correction de solde.
      </p>
    </section>
  );
}
