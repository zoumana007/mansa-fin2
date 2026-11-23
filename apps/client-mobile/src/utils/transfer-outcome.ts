import type { PendingMansaTransfer } from "../api/pending-transfer-record";
import type { ClientTransfer } from "../api/transfers";

export function confirmedTransferReceipt(transfer: ClientTransfer) {
  if (
    describeTransferOutcome(transfer).tone !== "success" ||
    typeof transfer.receiptId !== "string" ||
    !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(transfer.receiptId) ||
    typeof transfer.receiptReference !== "string" ||
    !/^trr_[\da-f]{32}$/.test(transfer.receiptReference)
  )
    return null;
  return { id: transfer.receiptId, reference: transfer.receiptReference };
}

export function describeTransferOutcome(transfer: ClientTransfer) {
  const state = transfer.status;
  if (
    state === "COMPLETED" &&
    typeof transfer.completedAt === "string" &&
    Number.isFinite(Date.parse(transfer.completedAt)) &&
    new Date(transfer.completedAt).toISOString() === transfer.completedAt
  )
    return {
      tone: "success",
      title: "Transfert confirmé",
      detail: "Le transfert est terminé.",
      acknowledged: true,
    } as const;
  switch (state) {
    case "UNDER_REVIEW":
      return {
        tone: "waiting",
        title: "Transfert en revue",
        detail:
          "Aucun montant n’a été débité. La décision de conformité apparaîtra dans vos transferts.",
        acknowledged: true,
      } as const;
    case "PENDING_CONFIRMATION":
      return {
        tone: "waiting",
        title: "Transfert à confirmer",
        detail: "Ouvrez l’historique pour consulter la prochaine étape.",
        acknowledged: true,
      } as const;
    case "PENDING":
      return {
        tone: "waiting",
        title: "Transfert en attente",
        detail: "Le transfert n’est pas encore confirmé. Ne le recréez pas.",
        acknowledged: false,
      } as const;
    case "PROCESSING":
      return {
        tone: "waiting",
        title: "Transfert en cours",
        detail: "Mansa traite ce transfert. Ne le recréez pas.",
        acknowledged: false,
      } as const;
    case "FAILED":
      return {
        tone: "error",
        title: "Transfert échoué",
        detail: "Consultez le détail dans l’historique avant de réessayer.",
        acknowledged: true,
      } as const;
    case "REJECTED":
      return {
        tone: "error",
        title: "Transfert refusé",
        detail: "Consultez le détail du transfert dans l’historique.",
        acknowledged: true,
      } as const;
    case "CANCELLED":
      return {
        tone: "error",
        title: "Transfert annulé",
        detail: "L’historique conserve la référence de cette opération.",
        acknowledged: true,
      } as const;
    case "REVERSED":
      return {
        tone: "waiting",
        title: "Transfert contrepassé",
        detail: "Consultez les écritures associées dans votre historique.",
        acknowledged: true,
      } as const;
    default:
      return {
        tone: "waiting",
        title: "Confirmation indisponible",
        detail: "Le résultat n’est pas vérifié. Ne créez pas un nouveau transfert.",
        acknowledged: false,
      } as const;
  }
}

export function assertTransferMatchesIntent(
  transfer: ClientTransfer,
  intent: PendingMansaTransfer,
) {
  if (
    typeof transfer.id !== "string" ||
    transfer.id.length === 0 ||
    typeof transfer.publicReference !== "string" ||
    !/^trf_[0-9a-f]{32}$/.test(transfer.publicReference) ||
    typeof transfer.status !== "string" ||
    transfer.senderWalletId !== intent.senderWalletId ||
    transfer.amount !== intent.amount ||
    transfer.currencyCode !== intent.currencyCode ||
    transfer.recipientHandle !== intent.recipientHandle.toLowerCase()
  ) {
    throw new Error(
      "Le résultat ne correspond pas au transfert à vérifier. Ne créez pas un nouveau transfert.",
    );
  }
}
