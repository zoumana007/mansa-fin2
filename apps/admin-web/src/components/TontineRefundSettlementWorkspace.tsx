import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";
import {
  canExecuteRefund,
  requestRefundSettlement,
  type RefundSettlement,
} from "../tontine/tontine-refund-settlement";

export function TontineRefundSettlementWorkspace({ session }: { session: ControlSession }) {
  const [reference, setReference] = useState("");
  const [refund, setRefund] = useState("");
  const [country, setCountry] = useState("");
  const [environment, setEnvironment] = useState("development");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [message, setMessage] = useState("");
  const [paid, setPaid] = useState<RefundSettlement | null>(null);
  const running = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function act(event: SyntheticEvent, execute: boolean) {
    event.preventDefault();
    if (
      running.current ||
      !canExecuteRefund(session) ||
      (execute && (!confirmed || uncertain || paid !== null))
    )
      return;
    running.current = true;
    setBusy(true);
    setMessage("");
    setConfirmed(false);
    if (execute) setUncertain(true);
    try {
      const row = await requestRefundSettlement(
        session,
        { reference: reference.trim(), countryCode: country, environment },
        refund.trim(),
        execute ? note : null,
      );
      if (!alive.current) return;
      setPaid(row);
      setUncertain(false);
      setMessage(
        row === null
          ? "Aucun règlement enregistré. Les validations seront revérifiées lors de l’exécution."
          : "Remboursement crédité et preuve Ledger vérifiée.",
      );
    } catch {
      if (alive.current)
        setMessage(
          "Résultat non confirmé. Consultez le règlement avant de réessayer ; ne supposez pas que le paiement a échoué.",
        );
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }
  if (!canExecuteRefund(session)) return null;
  const locked = busy || uncertain || paid !== null;
  return (
    <section className="control-workspace" aria-label="Règlement manuel des remboursements tontine">
      <h2>Règlement manuel Tontine</h2>
      <p>
        Opérateur indépendant, deux validations et consentement unanime obligatoires. Le principal
        autorisé retourne uniquement au wallet d’origine, sans restitution des frais.
      </p>
      <form
        onSubmit={(event) => {
          void act(event, false);
        }}
      >
        <label>
          Tontine
          <input
            value={reference}
            disabled={locked}
            onChange={(event) => {
              setReference(event.target.value);
              setConfirmed(false);
              setMessage("");
            }}
            required
          />
        </label>
        <label>
          Dossier approuvé
          <input
            value={refund}
            disabled={locked}
            onChange={(event) => {
              setRefund(event.target.value);
              setConfirmed(false);
              setMessage("");
            }}
            required
          />
        </label>
        <label>
          Pays
          <input
            value={country}
            disabled={locked}
            maxLength={2}
            onChange={(event) => {
              setCountry(event.target.value.toUpperCase());
              setConfirmed(false);
              setMessage("");
            }}
            required
          />
        </label>
        <label>
          Environnement
          <input
            value={environment}
            disabled={locked}
            onChange={(event) => {
              setEnvironment(event.target.value);
              setConfirmed(false);
              setMessage("");
            }}
            required
          />
        </label>
        <button type="submit" disabled={busy}>
          Consulter le règlement
        </button>
        <label>
          Justification
          <textarea
            value={note}
            disabled={locked}
            maxLength={500}
            onChange={(event) => {
              setNote(event.target.value);
              setConfirmed(false);
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={confirmed}
            disabled={locked}
            onChange={(event) => {
              setConfirmed(event.target.checked);
            }}
          />
          Je confirme l’exécution du remboursement approuvé vers le wallet d’origine.
        </label>
        <button
          type="button"
          disabled={locked || !confirmed || note.trim().length < 3}
          onClick={(event) => {
            void act(event, true);
          }}
        >
          Exécuter le remboursement manuel
        </button>
      </form>
      <p role="status">{message}</p>
      {paid ? (
        <dl>
          <dt>Règlement</dt>
          <dd>{paid.publicReference}</dd>
          <dt>Crédit confirmé</dt>
          <dd>
            {paid.amount} {paid.currencyCode}
          </dd>
          <dt>Date</dt>
          <dd>{paid.paidAt}</dd>
        </dl>
      ) : null}
    </section>
  );
}
