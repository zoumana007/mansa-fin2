export type SplitMode = "EQUAL" | "AMOUNT" | "PERCENTAGE";

export interface SplitParticipant {
  id: string;
  displayName: string;
  isMansaUser: boolean;
}

export interface SplitAllocation {
  participantId: string;
  amountMinor: bigint;
  percentageBasisPoints: number;
}

export interface SplitResult {
  totalMinor: bigint;
  allocations: SplitAllocation[];
  remainderMinor: bigint;
}

function assertParticipants(participants: SplitParticipant[]) {
  if (participants.length === 0) throw new Error("Ajoutez au moins un participant.");
  const ids = new Set(participants.map((participant) => participant.id));
  if (ids.size !== participants.length) throw new Error("Un participant apparaît plusieurs fois.");
}

export function splitEqual(totalMinor: bigint, participants: SplitParticipant[]): SplitResult {
  assertParticipants(participants);
  if (totalMinor <= 0n) throw new Error("Le montant à partager doit être positif.");

  const count = BigInt(participants.length);
  const base = totalMinor / count;
  let remainder = totalMinor % count;
  const allocations = participants.map((participant) => {
    const extra = remainder > 0n ? 1n : 0n;
    if (remainder > 0n) remainder -= 1n;
    const amountMinor = base + extra;
    return {
      participantId: participant.id,
      amountMinor,
      percentageBasisPoints: Number((amountMinor * 10_000n) / totalMinor),
    };
  });

  return { totalMinor, allocations, remainderMinor: 0n };
}

export function splitByAmount(
  totalMinor: bigint,
  participants: SplitParticipant[],
  requested: Readonly<Record<string, bigint>>,
): SplitResult {
  assertParticipants(participants);
  if (totalMinor <= 0n) throw new Error("Le montant à partager doit être positif.");

  const allocations = participants.map((participant) => {
    const amountMinor = requested[participant.id] ?? 0n;
    if (amountMinor < 0n) throw new Error("Un montant personnalisé ne peut pas être négatif.");
    return {
      participantId: participant.id,
      amountMinor,
      percentageBasisPoints: Number((amountMinor * 10_000n) / totalMinor),
    };
  });
  const allocated = allocations.reduce((sum, allocation) => sum + allocation.amountMinor, 0n);
  if (allocated > totalMinor) throw new Error("Le partage dépasse le montant de la transaction.");
  return { totalMinor, allocations, remainderMinor: totalMinor - allocated };
}

export function computePercentageAllocation(
  totalMinor: bigint,
  participants: SplitParticipant[],
  percentages: Readonly<Record<string, number>>,
): bigint {
  assertParticipants(participants);
  if (totalMinor <= 0n) throw new Error("Le montant à partager doit être positif.");

  const basisPoints = participants.map((participant) => {
    const percentage = percentages[participant.id] ?? 0;
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100)
      throw new Error("Chaque pourcentage doit être compris entre 0 et 100.");
    return { participantId: participant.id, points: Math.round(percentage * 100) };
  });
  const totalBasisPoints = basisPoints.reduce((sum, entry) => sum + entry.points, 0);
  if (totalBasisPoints > 10_000) throw new Error("Le partage dépasse 100 %.");

  return basisPoints.reduce(
    (sum, { points }) => sum + (totalMinor * BigInt(points)) / 10_000n,
    0n,
  );
}

export function splitByPercentage(
  totalMinor: bigint,
  participants: SplitParticipant[],
  percentages: Readonly<Record<string, number>>,
): SplitResult {
  assertParticipants(participants);
  if (totalMinor <= 0n) throw new Error("Le montant à partager doit être positif.");

  const basisPoints = participants.map((participant) => {
    const percentage = percentages[participant.id] ?? 0;
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100)
      throw new Error("Chaque pourcentage doit être compris entre 0 et 100.");
    const points = Math.round(percentage * 100);
    return { participantId: participant.id, points };
  });
  const totalBasisPoints = basisPoints.reduce((sum, entry) => sum + entry.points, 0);
  if (totalBasisPoints > 10_000) throw new Error("Le partage dépasse 100 %.");

  const allocations = basisPoints.map(({ participantId, points }) => ({
    participantId,
    amountMinor: (totalMinor * BigInt(points)) / 10_000n,
    percentageBasisPoints: points,
  }));
  const allocated = computePercentageAllocation(totalMinor, participants, percentages);
  return { totalMinor, allocations, remainderMinor: totalMinor - allocated };
}

export function splitDeliveryMode(
  participant: SplitParticipant,
): "MANSA_REQUEST" | "PAYMENT_LINK_QR" {
  return participant.isMansaUser ? "MANSA_REQUEST" : "PAYMENT_LINK_QR";
}
