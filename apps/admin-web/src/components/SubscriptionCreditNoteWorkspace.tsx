"use client";

import { useCallback, useEffect, useState, type SyntheticEvent } from "react";

import type { ControlSession } from "../auth/control-session";
import {
  canCreateSubscriptionCreditNotes,
  createSubscriptionCreditNote,
  listSubscriptionCreditNotes,
  type SubscriptionCreditNote,
} from "../subscriptions/credit-note-control-client";

export function SubscriptionCreditNoteWorkspace({ session }: { session: ControlSession }) {
  const [items, setItems] = useState<SubscriptionCreditNote[]>([]);
  const [invoicePublicReference, setInvoicePublicReference] = useState("");
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [subtotalAmount, setSubtotalAmount] = useState("");
  const [taxAmount, setTaxAmount] = useState("0");
  const [totalAmount, setTotalAmount] = useState("");
  const [resolution, setResolution] = useState<"NONE" | "NEXT_INVOICE_CREDIT" | "REFUND_PENDING">(
    "NEXT_INVOICE_CREDIT",
  );
  const [resolutionReference, setResolutionReference] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const load = useCallback(async () => {
    setItems(await listSubscriptionCreditNotes(session));
  }, [session]);
  useEffect(() => {
    void load().catch(() => {
      setFeedback("Les avoirs sont indisponibles.");
    });
  }, [load]);

  async function create(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setFeedback(null);
    try {
      await createSubscriptionCreditNote(session, {
        invoicePublicReference: invoicePublicReference.trim(),
        reason: reason.trim(),
        correctedLines: [{ description: description.trim() }],
        subtotalAmount: subtotalAmount.trim(),
        taxAmount: taxAmount.trim(),
        totalAmount: totalAmount.trim(),
        resolution,
        ...(resolutionReference.trim() === ""
          ? {}
          : { resolutionReference: resolutionReference.trim() }),
      });
      await load();
      setFeedback("Avoir créé en brouillon. La facture d’origine reste inchangée.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Création impossible.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="workspace" aria-labelledby="credit-note-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Mansa Control</p>
          <h2 id="credit-note-title">Avoirs d’abonnement</h2>
        </div>
      </div>
      <p>
        Un avoir corrige une facture par un document séparé. Le remboursement et le crédit futur
        nécessitent encore leur confirmation financière dédiée.
      </p>
      <form className="trace-card auth-form" onSubmit={(event) => void create(event)}>
        <label htmlFor="credit-invoice">Référence de facture</label>
        <input
          id="credit-invoice"
          required
          value={invoicePublicReference}
          onChange={(event) => {
            setInvoicePublicReference(event.target.value);
          }}
        />
        <label htmlFor="credit-reason">Motif</label>
        <input
          id="credit-reason"
          minLength={3}
          maxLength={500}
          required
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
          }}
        />
        <label htmlFor="credit-line">Ligne corrigée</label>
        <input
          id="credit-line"
          minLength={1}
          required
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
          }}
        />
        <label htmlFor="credit-subtotal">Montant HT, en unité mineure</label>
        <input
          id="credit-subtotal"
          inputMode="numeric"
          pattern="[0-9]+"
          required
          value={subtotalAmount}
          onChange={(event) => {
            setSubtotalAmount(event.target.value);
          }}
        />
        <label htmlFor="credit-tax">Taxes, en unité mineure</label>
        <input
          id="credit-tax"
          inputMode="numeric"
          pattern="[0-9]+"
          required
          value={taxAmount}
          onChange={(event) => {
            setTaxAmount(event.target.value);
          }}
        />
        <label htmlFor="credit-total">Montant TTC, en unité mineure</label>
        <input
          id="credit-total"
          inputMode="numeric"
          pattern="[0-9]+"
          required
          value={totalAmount}
          onChange={(event) => {
            setTotalAmount(event.target.value);
          }}
        />
        <label htmlFor="credit-resolution">Destination</label>
        <select
          id="credit-resolution"
          value={resolution}
          onChange={(event) => {
            setResolution(event.target.value as typeof resolution);
          }}
        >
          <option value="NEXT_INVOICE_CREDIT">Crédit sur prochaine facture</option>
          <option value="REFUND_PENDING">Remboursement à confirmer</option>
          <option value="NONE">Aucune à ce stade</option>
        </select>
        <label htmlFor="credit-resolution-reference">Référence de remboursement</label>
        <input
          id="credit-resolution-reference"
          required={resolution === "REFUND_PENDING"}
          value={resolutionReference}
          onChange={(event) => {
            setResolutionReference(event.target.value);
          }}
        />
        <button disabled={!canCreateSubscriptionCreditNotes(session) || pending} type="submit">
          {pending ? "Création…" : "Créer le brouillon"}
        </button>
      </form>
      {feedback === null ? null : <p className="status">{feedback}</p>}
      <div className="trace-list">
        {items.map((item) => (
          <article className="trace-card" key={item.id}>
            <h3>
              {item.invoice.publicReference} · {item.status}
            </h3>
            <p>{item.reason}</p>
            <p>
              {item.totalAmount} {item.currencyCode} · {item.resolution}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
