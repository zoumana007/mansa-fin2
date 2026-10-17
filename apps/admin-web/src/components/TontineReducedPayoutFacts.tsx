import { formatReducedAmount, type ReducedView } from "../tontine/tontine-reduced-payout";

export function TontineReducedPayoutFacts({ view }: { view: ReducedView }) {
  const proof = view.preparation;
  const settlement = view.settlement;
  return (
    <>
      <dl>
        <dt>Dossier</dt>
        <dd>{proof.publicReference}</dd>
        <dt>État du dossier</dt>
        <dd>
          {proof.status === "APPROVED"
            ? "Deux revues approuvées — pas une preuve de paiement"
            : proof.status === "REJECTED"
              ? "Refusé"
              : "En revue"}
        </dd>
        <dt>Brut initial</dt>
        <dd>{formatReducedAmount(proof.originalGross, proof.currencyCode)}</dd>
        <dt>Principal remboursé</dt>
        <dd>{formatReducedAmount(proof.refundedPrincipal, proof.currencyCode)}</dd>
        <dt>Brut réduit</dt>
        <dd>{formatReducedAmount(proof.amounts.gross, proof.currencyCode)}</dd>
        <dt>Frais</dt>
        <dd>{formatReducedAmount(proof.amounts.fee, proof.currencyCode)}</dd>
        <dt>Taxes</dt>
        <dd>{formatReducedAmount(proof.amounts.tax, proof.currencyCode)}</dd>
        <dt>Commission incluse dans les frais</dt>
        <dd>{formatReducedAmount(proof.amounts.commission, proof.currencyCode)}</dd>
        <dt>Net à répartir</dt>
        <dd>{formatReducedAmount(proof.amounts.net, proof.currencyCode)}</dd>
        <dt>Revue conformité</dt>
        <dd>{proof.complianceReviewed ? "Enregistrée" : "À réaliser"}</dd>
        <dt>Revue fraude</dt>
        <dd>{proof.fraudReviewed ? "Enregistrée" : "À réaliser"}</dd>
        <dt>Préparation initiale conservée</dt>
        <dd>{proof.originalPayoutReference ?? "Aucune préparation initiale"}</dd>
        <dt>Empreinte du dossier affiché</dt>
        <dd>
          <code>{proof.snapshotHash}</code>
        </dd>
      </dl>
      <table>
        <caption>Parts du versement réduit</caption>
        <thead>
          <tr>
            <th scope="col">Membre</th>
            <th scope="col">Part</th>
            <th scope="col">Montant net</th>
          </tr>
        </thead>
        <tbody>
          {proof.amounts.allocations.map((item) => (
            <tr key={item.memberId}>
              <th scope="row">{item.memberId}</th>
              <td>{String(item.allocationBps / 100).replace(".", ",")} %</td>
              <td>{formatReducedAmount(item.amount, proof.currencyCode, item.fractionalAtoms)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {settlement === null ? null : (
        <dl>
          <dt>Règlement confirmé</dt>
          <dd>{settlement.publicReference}</dd>
          <dt>Date du paiement</dt>
          <dd>{new Date(settlement.paidAt).toLocaleString("fr-FR")}</dd>
          <dt>État</dt>
          <dd>Payé — aucune nouvelle exécution</dd>
        </dl>
      )}
    </>
  );
}
