import type { ClientSession } from "../api/client-session";
import { currentTontinePayouts } from "./tontine-payout-history";
import {
  getClientTontine,
  getClientTontineRounds,
  getClientTontineContributionSchedule,
  listClientTontineParticipationShares,
  getClientTontinePayoutHistory,
  getClientTontineTerms,
} from "../api/tontines";

export async function loadTontineJourney(
  session: ClientSession,
  reference: string,
  fetcher?: typeof fetch,
) {
  const [detail, rounds, contributions, shares, payouts, terms] = await Promise.all([
    getClientTontine(session, reference, fetcher),
    getClientTontineRounds(session, reference, fetcher),
    getClientTontineContributionSchedule(session, reference, fetcher),
    listClientTontineParticipationShares(session, reference, fetcher),
    getClientTontinePayoutHistory(session, reference, fetcher),
    getClientTontineTerms(session, reference, fetcher),
  ]);
  return { detail, rounds, contributions, shares, payouts: currentTontinePayouts(payouts), terms };
}
export type TontineJourney = Awaited<ReturnType<typeof loadTontineJourney>>;

export function verifyTontineConfirmation(
  value: unknown,
  reference: string,
  status: "PAID" | "CONFIRMED",
): void {
  if (typeof value !== "object" || value === null) throw new Error("Confirmation unavailable");
  const result = value as Record<string, unknown>;
  const date = result[status === "PAID" ? "paidAt" : "confirmedAt"];
  if (
    result.publicReference !== reference ||
    result.status !== status ||
    typeof date !== "string" ||
    !Number.isFinite(new Date(date).getTime()) ||
    (status === "PAID" &&
      (typeof result.ledgerTransactionId !== "string" || result.ledgerTransactionId.length === 0))
  ) {
    throw new Error("Confirmation unavailable");
  }
}

export function tontineLabel(value: string): string {
  return (
    (
      {
        ACTIVE: "En cours",
        DRAFT: "Brouillon",
        PENDING_CONFIGURATION: "Configuration en cours",
        PENDING_ACCEPTANCE: "À accepter",
        PENDING_MEMBERS: "Membres attendus",
        PENDING_KYC: "Identité à vérifier",
        PENDING_APPROVAL: "Validation attendue",
        READY_TO_START: "Prête à démarrer",
        PAUSED: "En pause",
        SUSPENDED_RISK: "Suspendue",
        COMPLETING: "Clôture en cours",
        CANCEL_PENDING: "Annulation en cours",
        COMPLETED: "Terminée",
        CANCELLED: "Annulée",
        ARCHIVED: "Archivée",
        DISPUTED: "Litige en cours",
        EXPECTED: "À régler",
        INITIATED: "Préparée, à confirmer",
        CONFIRMED: "Réglée",
        LATE: "En retard",
        GRACE_PERIOD: "Délai de grâce",
        NOT_READY: "Collecte en cours",
        PENDING_REVIEW: "Contrôles en cours",
        APPROVED: "Approuvée",
        PROCESSING: "En traitement",
        PAID: "Versée",
        BLOCKED: "Bloquée",
        FAILED: "Échouée",
        REVERSED: "Contrepassée",
        REPLACED: "Remplacée",
        REJECTED: "Refusée",
        VOTING: "Vote en cours",
        EXECUTED: "Décision appliquée",
        EXPIRED: "Expirée",
        PENDING_CONSENT: "Accord attendu",
        PENDING: "Demande en attente",
        REPORTED: "Signalé",
        EVIDENCE_REQUIRED: "Justificatifs requis",
        EVIDENCE_REQUESTED: "Justificatifs demandés",
        UNDER_REVIEW: "En cours d’examen",
        CLOSED: "Clos",
        OPEN: "Ouvert",
        TRIAGED: "Pris en charge",
        RESOLVED: "Résolu",
        APPEAL_ALLOWED: "Recours autorisé",
        FINAL: "Décision définitive",
        DAILY: "Chaque jour",
        WEEKLY: "Chaque semaine",
        BIWEEKLY: "Toutes les deux semaines",
        MONTHLY: "Chaque mois",
        FIXED_ORDER: "Ordre fixé",
        RANDOMIZED_BEFORE_START: "Tirage avant démarrage",
        MEMBER_VOTE_BEFORE_START: "Ordre voté par les membres",
        ADMIN_PROPOSED_MEMBER_APPROVED: "Ordre proposé, approuvé par les membres",
      } as Record<string, string>
    )[value] ?? "Statut à vérifier"
  );
}
export function tontineDate(value: string | null): string {
  if (value === null) return "À définir";
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : "Date indisponible";
}
export function tontineCollectionProgress(expected: string, collected: string): number {
  if (!/^\d+$/.test(expected) || !/^\d+$/.test(collected) || BigInt(expected) === 0n) return 0;
  const percent = (BigInt(collected) * 100n) / BigInt(expected);
  return Number(percent > 100n ? 100n : percent);
}
export function contributionAction(
  status: string,
  groupStatus: string,
  online: boolean,
): "quote" | "settle" | null {
  if (!online || groupStatus !== "ACTIVE") return null;
  if (["EXPECTED", "LATE", "GRACE_PERIOD"].includes(status)) return "quote";
  return status === "INITIATED" ? "settle" : null;
}
export function createTontineActionGate() {
  let running = false;
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (running) throw new Error("Une action est déjà en cours.");
    running = true;
    try {
      return await task();
    } finally {
      running = false;
    }
  };
}
