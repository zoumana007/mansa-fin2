"use client";

import { useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";
import { bindInternalTransferPricingLedger } from "../pricing/internal-transfer-pricing-client";

export function InternalTransferPricingWorkspace({ session }: { session: ControlSession }) {
  const [operatingContextId, setOperatingContextId] = useState("");
  const [feeRevenueLedgerAccountId, setFeeRevenueLedgerAccountId] = useState("");
  const [taxLedgerAccountId, setTaxLedgerAccountId] = useState("");
  const [commissionLedgerAccountId, setCommissionLedgerAccountId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    try {
      await bindInternalTransferPricingLedger(session, {
        operatingContextId,
        feeRevenueLedgerAccountId,
        ...(taxLedgerAccountId ? { taxLedgerAccountId } : {}),
        ...(commissionLedgerAccountId ? { commissionLedgerAccountId } : {}),
      });
      setMessage("Liaison Ledger P2P enregistrée.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Configuration impossible.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="workspace" aria-labelledby="internal-transfer-pricing-title">
      <h2 id="internal-transfer-pricing-title">Tarification P2P interne</h2>
      <p>Configurez les comptes Ledger correspondant à un contexte P2P déjà activé.</p>
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        <label htmlFor="p2p-context">ID du contexte opérationnel</label>
        <input
          id="p2p-context"
          required
          value={operatingContextId}
          onChange={(event) => {
            setOperatingContextId(event.target.value);
          }}
        />
        <label htmlFor="p2p-fee-account">ID du compte de revenus de frais</label>
        <input
          id="p2p-fee-account"
          required
          value={feeRevenueLedgerAccountId}
          onChange={(event) => {
            setFeeRevenueLedgerAccountId(event.target.value);
          }}
        />
        <label htmlFor="p2p-tax-account">ID du compte de taxe — facultatif</label>
        <input
          id="p2p-tax-account"
          value={taxLedgerAccountId}
          onChange={(event) => {
            setTaxLedgerAccountId(event.target.value);
          }}
        />
        <label htmlFor="p2p-commission-account">ID du compte de commission — facultatif</label>
        <input
          id="p2p-commission-account"
          value={commissionLedgerAccountId}
          onChange={(event) => {
            setCommissionLedgerAccountId(event.target.value);
          }}
        />
        <button type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer la liaison"}
        </button>
      </form>
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}
