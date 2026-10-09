import type { ClientTontineDetail, ClientTontineParticipationShare } from "../api/tontines";

export const tontineShareEditableStatuses = ["DRAFT", "PENDING_CONFIGURATION", "PENDING_MEMBERS"];
const memberStatuses = new Set([
  "INVITED",
  "PENDING_ACCEPTANCE",
  "PENDING_KYC",
  "PENDING_APPROVAL",
  "ACTIVE",
]);

export function tontineShareCandidates(detail: ClientTontineDetail): string[] {
  return detail.members.flatMap((member) => {
    const handle = member.user.profile?.mansaIdentifier;
    return memberStatuses.has(member.status) &&
      typeof handle === "string" &&
      /^[a-z0-9_.-]{3,30}$/.test(handle)
      ? [handle]
      : [];
  });
}

export function tontinePercentageBps(value: string): number {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(normalized))
    throw new Error("Utilisez un pourcentage avec deux décimales au maximum.");
  const [major = "", decimal = ""] = normalized.split(".");
  const bps = Number(major) * 100 + Number(decimal.padEnd(2, "0"));
  if (bps < 1 || bps > 10000)
    throw new Error("Chaque répartition doit être supérieure à zéro et au plus égale à 100 %.");
  return bps;
}

export function prepareTontineShare(
  detail: ClientTontineDetail,
  shares: ClientTontineParticipationShare[],
  mode: "INDIVIDUAL" | "SHARED",
  handles: string[],
  percentages: string[],
) {
  if (!tontineShareEditableStatuses.includes(detail.status))
    throw new Error("Les parts ne sont plus modifiables dans cet état.");
  if (mode === "SHARED" && detail.sharePolicy?.coOwnedPartsAllowed !== true)
    throw new Error("Cette tontine n’autorise pas les parts partagées.");
  if (
    (mode === "INDIVIDUAL" && handles.length !== 1) ||
    (mode === "SHARED" && (handles.length < 2 || handles.length > 3))
  )
    throw new Error("Choisissez un détenteur ou deux à trois codétenteurs.");
  const candidates = new Set(tontineShareCandidates(detail));
  if (new Set(handles).size !== handles.length || handles.some((handle) => !candidates.has(handle)))
    throw new Error("Choisissez des membres distincts de cette tontine.");
  const allocationBps = mode === "INDIVIDUAL" ? [10000] : percentages.map(tontinePercentageBps);
  if (
    allocationBps.length !== handles.length ||
    allocationBps.reduce((sum, value) => sum + value, 0) !== 10000
  )
    throw new Error("La somme des répartitions doit être exactement 100 %.");
  const max = detail.sharePolicy?.maxPartsPerMember ?? 1;
  if (!Number.isInteger(max) || max < 1 || max > 10)
    throw new Error("La limite des parts doit être vérifiée.");
  for (const handle of handles) {
    const count = shares.filter(
      (share) =>
        share.status !== "CANCELLED" &&
        share.holders.some((holder) => holder.member.user.profile?.mansaIdentifier === handle),
    ).length;
    if (
      count >= max ||
      (mode === "INDIVIDUAL" &&
        detail.sharePolicy?.multipleIndividualPartsAllowed !== true &&
        count > 0)
    )
      throw new Error(`@${handle} a atteint sa limite de parts.`);
  }
  if (!/^\d+$/.test(detail.contributionAmount) || BigInt(detail.contributionAmount) <= 0n)
    throw new Error("Le montant de cotisation doit être vérifié.");
  const base = BigInt(detail.contributionAmount);
  const amounts = allocationBps.map((bps) => {
    const numerator = base * BigInt(bps);
    if (numerator % 10000n !== 0n)
      throw new Error(
        "Cette répartition produit une fraction de la plus petite unité monétaire. Ajustez les pourcentages.",
      );
    return (numerator / 10000n).toString();
  });
  return { input: { payoutMode: mode, holderHandles: handles, allocationBps }, amounts };
}
