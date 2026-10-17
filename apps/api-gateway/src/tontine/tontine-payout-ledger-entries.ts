import type { Snapshot } from "./tontine-payout.service.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import { allocateTontineNet } from "./tontine-allocation.js";
import { decodeExactLedgerMagnitude } from "../ledger/exact-ledger-precision.js";

/** Same balanced accounting for original and revised internal distributions. */
export function tontinePayoutLedgerEntries(snapshot: Snapshot, collectionId: string) {
  const amounts = snapshot.amounts;
  if (
    snapshot.version !== 3 &&
    amounts.allocations.some((item) => (item.fractionalAtoms ?? 0) !== 0)
  )
    throw new Error("Legacy payout cannot contain fractional evidence");
  if (
    snapshot.version === 3 &&
    (![amounts.gross, amounts.net, amounts.fee, amounts.tax, amounts.commission].every((value) =>
      /^(0|[1-9]\d*)$/.test(value),
    ) ||
      BigInt(amounts.net) <= 0n ||
      BigInt(amounts.gross) !== BigInt(amounts.net) + BigInt(amounts.fee) + BigInt(amounts.tax) ||
      BigInt(amounts.commission) > BigInt(amounts.fee) ||
      amounts.allocations.length < 1 ||
      amounts.allocations.length > 10000 ||
      amounts.allocations.some(
        (item) =>
          !Number.isInteger(item.allocationBps) ||
          item.allocationBps < 1 ||
          item.allocationBps > 10000,
      ) ||
      amounts.allocations.reduce((sum, item) => sum + item.allocationBps, 0) !== 10000 ||
      new Set(amounts.allocations.map((item) => item.accountId)).size !==
        amounts.allocations.length ||
      new Set(amounts.allocations.map((item) => item.memberId)).size !== amounts.allocations.length)
  )
    throw new Error("Invalid exact payout snapshot");
  return [
    {
      accountId: collectionId,
      direction: "DEBIT" as const,
      amount: amounts.gross,
      label: "Distribution tontine",
    },
    ...amounts.allocations.map((item) => {
      let fraction = 0;
      if (snapshot.version === 3) {
        if (item.fractionalAtoms === undefined) throw new Error("Missing payout fraction");
        fraction = item.fractionalAtoms;
        const exact = decodeExactLedgerMagnitude({
          amount: item.amount,
          fractionalAtoms: item.fractionalAtoms,
        });
        if (
          BigInt(exact.numerator) <= 0n ||
          BigInt(exact.numerator) * 10000n !==
            BigInt(amounts.net) * BigInt(item.allocationBps) * BigInt(exact.denominator)
        )
          throw new Error("Invalid exact payout allocation");
      }
      return {
        accountId: item.accountId,
        direction: "CREDIT" as const,
        amount: item.amount,
        ...(snapshot.version === 3 ? { fractionalAtoms: fraction } : {}),
        label: "Bénéfice du tour tontine",
      };
    }),
    ...(BigInt(amounts.fee) > BigInt(amounts.commission)
      ? [
          {
            accountId: snapshot.feeAccountId,
            direction: "CREDIT" as const,
            amount: (BigInt(amounts.fee) - BigInt(amounts.commission)).toString(),
            label: "Frais distribution tontine",
          },
        ]
      : []),
    ...(BigInt(amounts.commission) > 0n && snapshot.commissionAccountId !== null
      ? [
          {
            accountId: snapshot.commissionAccountId,
            direction: "CREDIT" as const,
            amount: amounts.commission,
            label: "Commission distribution tontine",
          },
        ]
      : []),
    ...(BigInt(amounts.tax) > 0n && snapshot.taxAccountId !== null
      ? [
          {
            accountId: snapshot.taxAccountId,
            direction: "CREDIT" as const,
            amount: amounts.tax,
            label: "Taxe distribution tontine",
          },
        ]
      : []),
  ];
}

export function assertTontinePayoutPosting(
  snapshot: Snapshot,
  collectionId: string,
  transaction: {
    status: string;
    type: string;
    businessReference: string | null;
    createdByUserId: string | null;
    effectiveAt: Date;
    countryCode: string;
    currencyCode: string;
    environment: string;
    precisionVersion?: number;
    entries: {
      accountId: string;
      direction: string;
      amount: bigint;
      status: string;
      currencyCode: string;
      fractionalAtoms?: number;
    }[];
  },
  proof: {
    reference: string;
    actor: string;
    paidAt: Date;
    countryCode: string;
    currencyCode: string;
    environment: string;
  },
) {
  if (![1, 2, 3].includes(snapshot.version)) throw new Error("Invalid payout snapshot version");
  const credits =
    snapshot.version === 3
      ? null
      : allocateTontineNet(
          BigInt(snapshot.amounts.net),
          snapshot.amounts.allocations.map((item) => item.allocationBps),
          snapshot.version === 2,
        );
  if (
    credits !== null &&
    snapshot.amounts.allocations.some((item, index) => item.amount !== credits[index])
  )
    throw new Error("Invalid payout allocation evidence");
  const expected = tontinePayoutLedgerEntries(snapshot, collectionId);
  const shape = (entry: {
    accountId: string;
    direction: string;
    amount: string | bigint;
    fractionalAtoms?: number;
  }) =>
    `${entry.accountId}:${entry.direction}:${entry.amount.toString()}:${String(entry.fractionalAtoms ?? 0)}`;
  if (
    transaction.status !== "POSTED" ||
    (transaction.precisionVersion ?? 1) !== (snapshot.version === 3 ? 2 : 1) ||
    transaction.type !== "TONTINE_PAYOUT" ||
    transaction.businessReference !== proof.reference ||
    transaction.createdByUserId !== proof.actor ||
    transaction.effectiveAt.getTime() !== proof.paidAt.getTime() ||
    transaction.countryCode !== proof.countryCode ||
    transaction.environment !== proof.environment ||
    transaction.currencyCode !== proof.currencyCode ||
    transaction.entries.some(
      (entry) => entry.status !== "POSTED" || entry.currencyCode !== proof.currencyCode,
    ) ||
    transaction.entries.length !== expected.length ||
    payoutSnapshotHash(transaction.entries.map(shape).sort()) !==
      payoutSnapshotHash(expected.map(shape).sort())
  )
    throw new Error("Tontine payout Ledger evidence is inconsistent");
}
