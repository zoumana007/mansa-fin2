import type { Prisma } from "../generated/prisma/client.js";
import type { ProtectedRound } from "./tontine-fund-protection.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import { projectTontineRefundCommitments } from "./tontine-refund-commitments.js";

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
  return projectTontineRefundCommitments(rounds, evidence, context);
}
