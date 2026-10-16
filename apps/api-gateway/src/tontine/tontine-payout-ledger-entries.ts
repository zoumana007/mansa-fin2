import type { Snapshot } from "./tontine-payout.service.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import { allocateTontineNet } from "./tontine-allocation.js";

/** Same balanced accounting for original and revised internal distributions. */
export function tontinePayoutLedgerEntries(snapshot: Snapshot, collectionId: string) {
  const amounts = snapshot.amounts;
  return [
    {
      accountId: collectionId,
      direction: "DEBIT" as const,
      amount: amounts.gross,
      label: "Distribution tontine",
    },
    ...amounts.allocations.map((item) => ({
      accountId: item.accountId,
      direction: "CREDIT" as const,
      amount: item.amount,
      label: "Bénéfice du tour tontine",
    })),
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
    entries: {
      accountId: string;
      direction: string;
      amount: bigint;
      status: string;
      currencyCode: string;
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
  if (![1, 2].includes(snapshot.version)) throw new Error("Invalid payout snapshot version");
  const credits = allocateTontineNet(
    BigInt(snapshot.amounts.net),
    snapshot.amounts.allocations.map((item) => item.allocationBps),
    snapshot.version === 2,
  );
  if (snapshot.amounts.allocations.some((item, index) => item.amount !== credits[index]))
    throw new Error("Invalid payout allocation evidence");
  const expected = tontinePayoutLedgerEntries(snapshot, collectionId);
  const shape = (entry: { accountId: string; direction: string; amount: string | bigint }) =>
    `${entry.accountId}:${entry.direction}:${entry.amount.toString()}`;
  if (
    transaction.status !== "POSTED" ||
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
