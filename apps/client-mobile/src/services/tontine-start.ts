import type { ClientSession } from "../api/client-session";
import {
  getClientTontineStartReadiness,
  startClientTontine,
  type ClientTontineStartReadiness,
} from "../api/tontines";

export const tontineStartRequirements = [
  ["permittedStatus", "État autorisant le démarrage"],
  ["minimumActiveMembersReached", "Nombre minimum de membres actifs"],
  ["startDateConfigured", "Date de départ définie"],
  ["rotationWorkflowReady", "Ordre des tours validé"],
  ["participationShareSchedulingReady", "Parts et bénéficiaires prêts"],
  ["pricingAvailable", "Tarifs disponibles"],
  ["currentMemberConsentReady", "Règles acceptées par tous les membres actifs"],
  ["currentMemberKycReady", "Identités des membres actifs vérifiées"],
] as const;

export function tontineRequirementReady(value: unknown, key: string): boolean {
  return (
    typeof value === "object" && value !== null && key in value && Reflect.get(value, key) === true
  );
}

export function tontineCanStart(value: ClientTontineStartReadiness, reference: string): boolean {
  return (
    value.tontineReference === reference &&
    (value.status === "DRAFT" || value.status === "READY_TO_START") &&
    tontineStartRequirements.every(([key]) => tontineRequirementReady(value.requirements, key))
  );
}

export async function confirmTontineStart(
  session: ClientSession,
  reference: string,
  api = { readiness: getClientTontineStartReadiness, start: startClientTontine },
  expected?: ClientTontineStartReadiness,
) {
  const current = await api.readiness(session, reference);
  if (!tontineCanStart(current, reference)) throw new Error("Tontine prerequisites changed");
  if (expected !== undefined && startSnapshot(current) !== startSnapshot(expected))
    throw new Error("Tontine configuration changed; review again");
  const result: { publicReference: string; status: string; startDate: string } = await api.start(
    session,
    reference,
  );
  if (
    result.publicReference !== reference ||
    result.status !== "ACTIVE" ||
    !Number.isFinite(Date.parse(result.startDate))
  ) {
    throw new Error("Tontine activation confirmation is invalid");
  }
  return result;
}

function startSnapshot(value: ClientTontineStartReadiness): string {
  return JSON.stringify([
    value.currencyCode,
    value.contributionAmount,
    value.activeMemberCount,
    value.estimatedRoundCount,
    value.expectedGrossAmountPerRound,
    value.startDate,
    value.rotationMethod,
    value.participationShares.configuredCount,
    value.participationShares.activeCount,
    value.pricing.feeAmount,
    value.pricing.taxAmount,
    value.pricing.totalPerContribution,
  ]);
}
