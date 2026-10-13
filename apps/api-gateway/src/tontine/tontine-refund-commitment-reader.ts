import type { Prisma } from "../generated/prisma/client.js";
import type { ProtectedRound } from "./tontine-fund-protection.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import { projectTontineRefundCommitments } from "./tontine-refund-commitments.js";
import { parseReducedPayoutSnapshot } from "./tontine-reduced-payout-policy.js";
import { assertTontinePayoutPosting } from "./tontine-payout-ledger-entries.js";

/** Runs inside the caller's serializable transaction; never catches missing-table
 * errors inside an already-aborted PostgreSQL transaction. */
export async function readTontineRefundCommitments(
  database: Prisma.TransactionClient,
  rounds: ProtectedRound[],
  context: {
    tontineId: string;
    collectionAccountId: string;
    countryCode: string;
    environment: string;
    currencyCode: string;
  },
) {
  const schema = await database.$queryRaw<{ available: boolean }[]>`
    SELECT to_regclass('public.tontine_refund_settlements') IS NOT NULL AS available
  `;
  if (schema.length !== 1 || typeof schema[0]?.available !== "boolean")
    throw new Error("Refund settlement schema cannot be verified");
  if (!schema[0].available) return rounds;
  const rows = await database.tontineRefundSettlement.findMany({
    where: { instruction: { tontineId: context.tontineId } },
    take: 10_001,
    include: {
      instruction: { include: { contribution: { include: { round: true } } } },
      reserveAccount: true,
      reservationLedgerTransaction: { include: { entries: true } },
    },
  });
  const evidence = rows.map((row) => {
    const instruction = row.instruction;
    const contribution = instruction.contribution;
    const reserve = row.reserveAccount;
    if (
      instruction.status !== "APPROVED" ||
      row.reservationLedgerTransaction.postedAt === null ||
      row.reservationLedgerTransaction.createdByUserId !== row.reservedByUserId ||
      [
        instruction.makerUserId,
        instruction.beneficiaryUserId,
        instruction.complianceReviewerId,
        instruction.fraudReviewerId,
      ].includes(row.reservedByUserId) ||
      instruction.amount !== row.amount ||
      instruction.snapshotHash !== row.snapshotHash ||
      payoutSnapshotHash(instruction.snapshot) !== row.snapshotHash ||
      instruction.tontineId !== context.tontineId ||
      contribution.tontineId !== context.tontineId ||
      contribution.round.tontineId !== context.tontineId ||
      contribution.ledgerTransactionId === null ||
      reserve.ownerType !== "TECHNICAL" ||
      reserve.ownerId !== instruction.id ||
      reserve.type !== "RESERVE" ||
      reserve.subtype !== "TONTINE_REFUND_RESERVE" ||
      reserve.normalBalance !== "CREDIT" ||
      reserve.countryCode !== context.countryCode ||
      reserve.environment !== context.environment ||
      reserve.currencyCode !== context.currencyCode
    )
      throw new Error("Refund settlement requires reconciliation");
    return {
      instructionId: instruction.id,
      refundReference: instruction.publicReference,
      roundNumber: contribution.round.roundNumber,
      amount: row.amount,
      status: row.status,
      originalTransactionId: contribution.ledgerTransactionId,
      reserveAccountId: row.reserveAccountId,
      reservation: row.reservationLedgerTransaction,
    };
  });
  const paidReducedRounds: number[] = [];
  const paidSources = rounds.filter(
    (round) =>
      round.payoutStatus === "PAID" &&
      evidence.some((item) => item.roundNumber === round.roundNumber),
  );
  if (paidSources.length > 0) {
    const schema = await database.$queryRaw<
      { available: boolean }[]
    >`SELECT to_regprocedure('public.protect_tontine_reduced_settlement()') IS NOT NULL AS available`;
    if (schema.length !== 1 || schema[0]?.available !== true)
      throw new Error("Paid refund source requires reduced settlement proof");
    for (const round of paidSources) {
      const payment = await database.tontineReducedPayoutSettlement.findFirst({
        where: { round: { tontineId: context.tontineId, roundNumber: round.roundNumber } },
        include: {
          preparation: { include: { decision: true } },
          ledgerTransaction: { include: { entries: true } },
        },
      });
      if (payment === null) throw new Error("Paid refund source lacks reduced settlement");
      const prep = payment.preparation;
      const snapshot = parseReducedPayoutSnapshot(prep.snapshot, prep.snapshotHash);
      if (
        prep.status !== "APPROVED" ||
        payment.paidAt > new Date() ||
        round.expectedGrossAmount !== round.confirmedGrossAmount ||
        payment.preparationSnapshotHash !== prep.snapshotHash ||
        prep.roundId !== payment.roundId ||
        prep.decision.status !== "EXECUTED" ||
        prep.decision.type !== "REFUND_ROUND_REPLAN" ||
        prep.decision.tontineId !== context.tontineId ||
        payoutSnapshotHash(prep.decision.payload) !== payoutSnapshotHash(snapshot.plan) ||
        snapshot.plan.roundNumber !== round.roundNumber ||
        snapshot.plan.originalGross !== round.confirmedGrossAmount.toString() ||
        snapshot.plan.countryCode !== context.countryCode ||
        snapshot.plan.environment !== context.environment ||
        snapshot.plan.currencyCode !== context.currencyCode ||
        BigInt(snapshot.plan.refundedPrincipal) !==
          evidence
            .filter((item) => item.roundNumber === round.roundNumber)
            .reduce((sum, item) => sum + item.amount, 0n) ||
        prep.complianceReviewerId === null ||
        prep.fraudReviewerId === null ||
        prep.complianceReviewerId === prep.fraudReviewerId ||
        [prep.complianceReviewerId, prep.fraudReviewerId].some(
          (id) => id === prep.preparedByUserId || snapshot.excludedUserIds.includes(id),
        ) ||
        snapshot.excludedUserIds.includes(payment.executedByUserId) ||
        [prep.preparedByUserId, prep.complianceReviewerId, prep.fraudReviewerId].includes(
          payment.executedByUserId,
        )
      )
        throw new Error("Paid reduced commitment evidence is invalid");
      assertTontinePayoutPosting(
        snapshot.payout,
        context.collectionAccountId,
        payment.ledgerTransaction,
        {
          reference: payment.publicReference,
          actor: payment.executedByUserId,
          paidAt: payment.paidAt,
          ...context,
        },
      );
      paidReducedRounds.push(round.roundNumber);
    }
  }
  return projectTontineRefundCommitments(rounds, evidence, { ...context, paidReducedRounds });
}
