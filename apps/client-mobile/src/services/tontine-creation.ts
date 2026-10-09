import type { CreateClientTontineDraftInput, ClientTontineDeathPolicy } from "../api/tontines";
import type { ClientWalletContext } from "../api/wallet";
import { majorAmountToMinor } from "../api/transfers";

export const tontineTypes = [
  ["ROTATING_STANDARD", "Rotation classique"],
  ["ROTATING_FLEXIBLE", "Rotation flexible"],
  ["SAVINGS_POOL", "Épargne collective"],
  ["GOAL_BASED_GROUP", "Objectif collectif"],
  ["ORGANIZATION_TONTINE", "Organisation"],
  ["FAMILY_TONTINE", "Familiale"],
  ["COMMUNITY_TONTINE", "Communautaire"],
  ["OTHER_ALLOWED", "Autre type autorisé"],
] as const;
export const tontineFrequencies = [
  ["DAILY", "Chaque jour"],
  ["WEEKLY", "Chaque semaine"],
  ["BIWEEKLY", "Toutes les deux semaines"],
  ["MONTHLY", "Chaque mois"],
] as const;
export const tontineRotations = [
  ["FIXED_ORDER", "Ordre fixé"],
  ["RANDOMIZED_BEFORE_START", "Tirage avant démarrage"],
  ["MEMBER_VOTE_BEFORE_START", "Ordre voté"],
  ["ADMIN_PROPOSED_MEMBER_APPROVED", "Ordre proposé, puis approuvé"],
] as const;
export const tontineDeathPolicies = [
  ["FAMILY_PROTECTION", "Protection de la famille"],
  ["SUCCESSION_RESPONSIBILITY", "Responsabilité de la succession"],
  ["GROUP_CONTINUITY", "Continuité du groupe"],
] as const;
export const tontineDeathContributions = [
  ["WAIVE", "Renoncer aux cotisations restantes"],
  ["GROUP_SOLIDARITY", "Solidarité du groupe"],
  ["SUCCESSION_CONTINUES", "Continuité par la succession"],
  ["REPLACEMENT", "Remplacement encadré"],
] as const;

export interface TontineCreationForm {
  name: string;
  description: string;
  type: string;
  amount: string;
  frequency: string;
  minimum: string;
  target: string;
  maximum: string;
  startDate: string;
  dueTime: string;
  graceMinutes: string;
  rotation: string;
  multipleParts: boolean;
  sharedParts: boolean;
  maxParts: string;
  deathPolicy: ClientTontineDeathPolicy["policy"];
  deathContribution: ClientTontineDeathPolicy["contributionAfterDeath"];
  requireBeneficiary: boolean;
  unanimous: boolean;
  creatorMayPropose: boolean;
  reviewed: boolean;
}
export function initialTontineCreationForm(): TontineCreationForm {
  return {
    name: "",
    description: "",
    type: "ROTATING_STANDARD",
    amount: "",
    frequency: "MONTHLY",
    minimum: "2",
    target: "",
    maximum: "",
    startDate: "",
    dueTime: "09:00",
    graceMinutes: "0",
    rotation: "FIXED_ORDER",
    multipleParts: false,
    sharedParts: false,
    maxParts: "1",
    deathPolicy: "FAMILY_PROTECTION",
    deathContribution: "WAIVE",
    requireBeneficiary: true,
    unanimous: true,
    creatorMayPropose: true,
    reviewed: false,
  };
}
const integer = (value: string, min: number, max: number) =>
  /^\d+$/.test(value) &&
  Number.isSafeInteger(Number(value)) &&
  Number(value) >= min &&
  Number(value) <= max;

export function tontineCreationIssues(
  form: TontineCreationForm,
  now = new Date(),
): { step: number; message: string }[] {
  const issues: { step: number; message: string }[] = [];
  if (form.name.trim().length < 2 || form.name.trim().length > 120)
    issues.push({ step: 0, message: "Le nom doit contenir entre 2 et 120 caractères." });
  if (form.description.trim().length > 1000)
    issues.push({ step: 0, message: "La description est limitée à 1 000 caractères." });
  if (!tontineTypes.some(([value]) => value === form.type))
    issues.push({ step: 0, message: "Choisissez un type de tontine." });
  if (
    ![form.minimum, form.target, form.maximum].every((value) => integer(value, 2, 10_000)) ||
    Number(form.minimum) > Number(form.target) ||
    Number(form.target) > Number(form.maximum)
  )
    issues.push({
      step: 0,
      message:
        "Prévoyez au moins 2 membres, avec minimum ≤ objectif ≤ maximum, jusqu’à 10 000 membres.",
    });
  if (!tontineFrequencies.some(([value]) => value === form.frequency))
    issues.push({ step: 1, message: "Choisissez une fréquence prise en charge." });
  if (!/^\d+(?:[.,]\d+)?$/.test(form.amount.trim()))
    issues.push({ step: 1, message: "Indiquez une cotisation positive par part." });
  const date = new Date(`${form.startDate.slice(0, 10)}T${form.dueTime}:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(form.startDate) ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(form.dueTime) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== form.startDate ||
    date <= now
  )
    issues.push({ step: 2, message: "Choisissez une date et une heure futures (UTC)." });
  if (!integer(form.graceMinutes, 0, 10_080))
    issues.push({
      step: 2,
      message: "Le délai de grâce doit être compris entre 0 et 10 080 minutes.",
    });
  if (!tontineRotations.some(([value]) => value === form.rotation))
    issues.push({ step: 2, message: "Choisissez la règle d’ordre de passage." });
  if (!integer(form.maxParts, 1, 10))
    issues.push({
      step: 3,
      message: "Le plafond doit être compris entre 1 et 10 parts par membre.",
    });
  if (
    !tontineDeathPolicies.some(([value]) => value === form.deathPolicy) ||
    !tontineDeathContributions.some(([value]) => value === form.deathContribution)
  )
    issues.push({ step: 4, message: "Choisissez les règles de protection et de cotisation." });
  if (!form.reviewed)
    issues.push({ step: 5, message: "Vérifiez le récapitulatif avant de créer le brouillon." });
  return issues;
}
export function buildTontineDraft(
  form: TontineCreationForm,
  wallet: ClientWalletContext,
  key: string,
  now = new Date(),
): CreateClientTontineDraftInput {
  const issue = tontineCreationIssues(form, now)[0];
  if (issue !== undefined) throw new Error(issue.message);
  if (
    wallet.status !== "ACTIVE" ||
    !/^[A-Z]{2}$/.test(wallet.countryCode) ||
    !/^[A-Z]{3}$/.test(wallet.currencyCode) ||
    wallet.environment.length < 2
  )
    throw new Error("Le portefeuille doit être actif et son contexte vérifié.");
  const amount = majorAmountToMinor(form.amount, wallet.currencyCode);
  if (amount === null)
    throw new Error("Le montant doit être positif et respecter la précision de la devise.");
  // PostgreSQL stores this amount as a signed 64-bit integer, not a floating point value.
  if (BigInt(amount) > 9_223_372_036_854_775_807n)
    throw new Error("Le montant dépasse la capacité de stockage autorisée.");
  return {
    idempotencyKey: key,
    name: form.name.trim(),
    ...(form.description.trim() === "" ? {} : { description: form.description.trim() }),
    type: form.type,
    countryCode: wallet.countryCode,
    currencyCode: wallet.currencyCode,
    environment: wallet.environment,
    contributionAmount: amount,
    frequency: form.frequency,
    minMemberCount: Number(form.minimum),
    memberTargetCount: Number(form.target),
    maxMemberCount: Number(form.maximum),
    startDate: `${form.startDate}T${form.dueTime}:00.000Z`,
    contributionDueTime: form.dueTime,
    gracePeriodMinutes: Number(form.graceMinutes),
    rotationMethod: form.rotation,
    termsVersion: "group-rules-v1",
    sharePolicy: {
      multipleIndividualPartsAllowed: form.multipleParts,
      coOwnedPartsAllowed: form.sharedParts,
      maxPartsPerMember: Number(form.maxParts),
    },
    deathPolicy: {
      policy: form.deathPolicy,
      contributionAfterDeath: form.deathContribution,
      requireBeneficiary: form.requireBeneficiary,
    },
    governancePolicy: {
      requireUnanimousAcceptance: form.unanimous,
      creatorMayProposeChanges: form.creatorMayPropose,
      memberApprovalRequiredForMaterialChanges: true,
    },
  };
}

export function verifyTontineDraftResponse(
  value: unknown,
): asserts value is { publicReference: string; status: string; createdAt: string } {
  if (typeof value !== "object" || value === null)
    throw new Error("Le brouillon n’a pas été confirmé par le serveur.");
  const item = value as Record<string, unknown>;
  if (
    typeof item.publicReference !== "string" ||
    !/^tnt_[A-Za-z0-9_-]+$/.test(item.publicReference) ||
    typeof item.status !== "string" ||
    item.status.length === 0 ||
    typeof item.createdAt !== "string" ||
    !Number.isFinite(new Date(item.createdAt).getTime())
  )
    throw new Error("Le brouillon n’a pas été confirmé par le serveur.");
}
