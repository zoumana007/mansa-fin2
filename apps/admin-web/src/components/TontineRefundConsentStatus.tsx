import type { RefundInstruction } from "../tontine/tontine-refund-instructions";

export function TontineRefundConsentStatus({ instruction }: { instruction: RefundInstruction }) {
  if (instruction.status !== "APPROVED") return null;
  const consent = instruction.collectiveConsent;
  const status =
    consent === undefined
      ? "Consentement non fourni par cette version de l’API"
      : consent === null
        ? "Aucune proposition collective enregistrée"
        : consent.expired
          ? "Vote expiré"
          : consent.status === "APPROVED"
            ? "Consentement unanime enregistré — consultez le règlement pour connaître le paiement"
            : consent.status === "REJECTED"
              ? "Proposition refusée"
              : "Votes du groupe en cours";
  return (
    <section aria-label="Consentement collectif au remboursement">
      <h3>Consentement du groupe</h3>
      <p role="status">{status}.</p>
      <p>
        Référence du dossier approuvé : <code>{instruction.publicReference}</code>. Le créateur
        actif peut utiliser cette référence dans les décisions de sa tontine pour vérifier le
        dossier et le proposer au groupe.
      </p>
      {consent ? (
        <dl>
          <dt>Décision</dt>
          <dd>{consent.publicReference}</dd>
          <dt>Tour d’origine</dt>
          <dd>{consent.sourceRoundNumber}</dd>
          <dt>Approbations</dt>
          <dd>
            {consent.approvals} / {consent.votesRequired}
          </dd>
          <dt>Votes enregistrés</dt>
          <dd>
            {consent.votesReceived} / {consent.votesRequired}
          </dd>
          <dt>Fin du vote (UTC)</dt>
          <dd>{consent.expiresAt}</dd>
        </dl>
      ) : null}
      <p>
        Consultation uniquement : Control ne vote pas à la place des membres. Le consentement ne
        constitue ni une réserve réelle, ni une libération des fonds, ni un remboursement Ledger.
      </p>
    </section>
  );
}
