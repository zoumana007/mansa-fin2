import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import type { Prisma } from "../generated/prisma/client.js";
import { LedgerService } from "../ledger/ledger.service.js";
import { NotificationService } from "../notification/notification.service.js";
import { TontineRefundService, type RefundContext } from "./tontine-refund.service.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import { TONTINE_PERMISSIONS } from "./permissions.js";

const include = {
  instruction: {
    include: { contribution: { include: { sourceWallet: true, round: true, tontine: true } } },
  },
  reserveAccount: true,
  reservationLedgerTransaction: { include: { entries: true } },
  paymentLedgerTransaction: { include: { entries: true } },
} as const;
type Settlement = Prisma.TontineRefundSettlementGetPayload<{ include: typeof include }>;
type Posting = Settlement["reservationLedgerTransaction"];

/** Manual Control execution only; no automatic worker activates this engine. */
@Injectable()
export class TontineRefundSettlementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly refunds: TontineRefundService,
    private readonly notifications: NotificationService,
  ) {}
  private async requireSettlementSchema(database: Prisma.TransactionClient) {
    const rows = await database.$queryRaw<{ available: boolean }[]>`
      SELECT to_regclass('public.tontine_refund_settlements') IS NOT NULL AS available
    `;
    if (rows.length !== 1 || rows[0]?.available !== true)
      throw new ConflictException("Refund settlement migration is required before execution");
  }
  async readManual(
    actor: string,
    reference: string,
    refundReference: string,
    context: RefundContext,
  ) {
    if (
      !actor ||
      !/^tnt_[A-Za-z0-9_-]{1,96}$/.test(reference) ||
      !/^tnrf_[A-Za-z0-9_-]{1,45}$/.test(refundReference) ||
      !/^[A-Z]{2}$/.test(context.countryCode) ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(context.environment)
    )
      throw new BadRequestException("Invalid refund settlement context");
    return withSerializationRetry(() =>
      this.prisma.$transaction(
        async (database) => {
          await this.permission(
            database,
            actor,
            TONTINE_PERMISSIONS.refundExecute,
            context,
            new Date(),
          );
          await this.requireSettlementSchema(database);
          if (
            (await database.user.findFirst({
              where: { id: actor, status: "ACTIVE" },
              select: { id: true },
            })) === null
          )
            throw new UnauthorizedException("Refund settlement operator is unavailable");
          const instruction = await database.tontineRefundInstruction.findFirst({
            where: {
              publicReference: refundReference,
              tontine: { publicReference: reference, ...context },
            },
            select: { id: true, tontineId: true },
          });
          if (instruction === null)
            throw new UnauthorizedException("Refund instruction is unavailable");
          const row = await database.tontineRefundSettlement.findFirst({
            where: { instructionId: instruction.id },
            include,
          });
          const result = row === null ? null : this.paid(row, context);
          await database.tontineAudit.create({
            data: {
              tontineId: instruction.tontineId,
              actorUserId: actor,
              action: "tontine.refund.settlement_viewed",
              details: { refundReference, ...context, paid: result !== null },
            },
          });
          return result;
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }
  private async permission(
    database: Prisma.TransactionClient,
    actor: string,
    code: string,
    context: RefundContext,
    now: Date,
  ) {
    const assignment = await database.roleAssignment.findFirst({
      where: {
        userId: actor,
        scopeType: "GLOBAL",
        revokedAt: null,
        validFrom: { lte: now },
        AND: [
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
          { OR: [{ countryCode: null }, { countryCode: context.countryCode }] },
          { OR: [{ environment: null }, { environment: context.environment }] },
        ],
        role: { status: "ACTIVE", permissions: { some: { permission: { code } } } },
      },
      select: { id: true },
    });
    if (assignment === null)
      throw new UnauthorizedException("Refund settlement permission is unavailable");
  }
  private posting(
    posting: Posting | null,
    context: RefundContext,
    currencyCode: string,
    type: string,
    reference: string,
    parent: string,
    actor: string,
    source: string,
    target: string,
    amount: bigint,
  ) {
    if (
      posting?.status !== "POSTED" ||
      posting.postedAt === null ||
      posting.type !== type ||
      posting.businessReference !== reference ||
      posting.parentId !== parent ||
      posting.createdByUserId !== actor ||
      posting.countryCode !== context.countryCode ||
      posting.environment !== context.environment ||
      posting.currencyCode !== currencyCode ||
      posting.entries.length !== 2 ||
      source === target ||
      posting.entries.some(
        (entry) =>
          entry.status !== "POSTED" ||
          entry.amount !== amount ||
          entry.currencyCode !== currencyCode,
      ) ||
      posting.entries.filter((entry) => entry.direction === "DEBIT" && entry.accountId === source)
        .length !== 1 ||
      posting.entries.filter((entry) => entry.direction === "CREDIT" && entry.accountId === target)
        .length !== 1
    )
      throw new ConflictException("Refund settlement Ledger proof is invalid");
  }
  private paid(row: Settlement, context: RefundContext) {
    const original = row.instruction.contribution;
    const group = original.tontine;
    const wallet = original.sourceWallet;
    const account = row.reserveAccount;
    if (
      row.status !== "PAID" ||
      row.amount <= 0n ||
      row.instructionId !== row.instruction.id ||
      original.id !== row.instruction.contributionId ||
      group.id !== row.instruction.tontineId ||
      [
        row.instruction.makerUserId,
        row.instruction.beneficiaryUserId,
        row.instruction.complianceReviewerId,
        row.instruction.fraudReviewerId,
      ].includes(row.reservedByUserId) ||
      [
        row.instruction.makerUserId,
        row.instruction.beneficiaryUserId,
        row.instruction.complianceReviewerId,
        row.instruction.fraudReviewerId,
      ].includes(row.paidByUserId ?? "") ||
      row.paidAt === null ||
      row.paidByUserId === null ||
      row.instruction.status !== "APPROVED" ||
      row.amount !== row.instruction.amount ||
      row.snapshotHash !== row.instruction.snapshotHash ||
      payoutSnapshotHash(row.instruction.snapshot) !== row.snapshotHash ||
      wallet?.ownerUserId !== row.instruction.beneficiaryUserId ||
      original.ledgerTransactionId === null ||
      group.collectionLedgerAccountId === null ||
      group.countryCode !== context.countryCode ||
      group.environment !== context.environment ||
      account.ownerType !== "TECHNICAL" ||
      account.ownerId !== row.instructionId ||
      account.type !== "RESERVE" ||
      account.subtype !== "TONTINE_REFUND_RESERVE" ||
      account.normalBalance !== "CREDIT" ||
      account.countryCode !== group.countryCode ||
      account.environment !== group.environment ||
      account.currencyCode !== group.currencyCode
    )
      throw new ConflictException("Refund settlement evidence requires reconciliation");
    this.posting(
      row.reservationLedgerTransaction,
      context,
      group.currencyCode,
      "TONTINE_REFUND_RESERVE",
      row.instruction.publicReference,
      original.ledgerTransactionId,
      row.reservedByUserId,
      group.collectionLedgerAccountId,
      row.reserveAccountId,
      row.amount,
    );
    this.posting(
      row.paymentLedgerTransaction,
      context,
      group.currencyCode,
      "TONTINE_REFUND",
      original.publicReference,
      row.reservationLedgerTransactionId,
      row.paidByUserId,
      row.reserveAccountId,
      wallet.ledgerAccountId,
      row.amount,
    );
    return {
      publicReference: row.publicReference,
      refundReference: row.instruction.publicReference,
      contributionReference: original.publicReference,
      status: "PAID" as const,
      amount: row.amount.toString(),
      currencyCode: group.currencyCode,
      paidAt: row.paidAt.toISOString(),
    };
  }
  async executeManual(
    actor: string,
    reference: string,
    refundReference: string,
    input: RefundContext & { note: string },
  ) {
    if (
      typeof actor !== "string" ||
      actor.length === 0 ||
      typeof reference !== "string" ||
      !/^tnt_[A-Za-z0-9_-]{1,96}$/.test(reference) ||
      typeof refundReference !== "string" ||
      !/^tnrf_[A-Za-z0-9_-]{1,45}$/.test(refundReference) ||
      typeof input.countryCode !== "string" ||
      typeof input.environment !== "string" ||
      !/^[A-Z]{2}$/.test(input.countryCode) ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(input.environment) ||
      typeof input.note !== "string" ||
      input.note.trim().length < 3 ||
      input.note.length > 500
    )
      throw new BadRequestException("Refund settlement context and reason are required");
    const context = { countryCode: input.countryCode, environment: input.environment };
    return withSerializationRetry(() =>
      this.prisma.$transaction(
        async (database) => {
          const now = new Date();
          await this.permission(database, actor, TONTINE_PERMISSIONS.refundExecute, context, now);
          await this.requireSettlementSchema(database);
          if (
            (await database.user.findFirst({
              where: { id: actor, status: "ACTIVE" },
              select: { id: true },
            })) === null
          )
            throw new UnauthorizedException("Refund settlement operator is unavailable");
          const existing = await database.tontineRefundSettlement.findFirst({
            where: {
              instruction: {
                publicReference: refundReference,
                tontine: { publicReference: reference, ...context },
              },
            },
            include,
          });
          if (existing !== null) return this.paid(existing, context);
          const evidence = await this.refunds.verifySettlementEvidence(
            database,
            actor,
            reference,
            refundReference,
            context,
          );
          const instruction = evidence.instruction;
          if (
            [
              instruction.makerUserId,
              instruction.beneficiaryUserId,
              instruction.complianceReviewerId,
              instruction.fraudReviewerId,
            ].includes(actor)
          )
            throw new UnauthorizedException("Refund settlement requires an independent operator");
          if (
            instruction.complianceReviewerId === null ||
            instruction.fraudReviewerId === null ||
            instruction.complianceReviewerId === instruction.fraudReviewerId ||
            (await database.user.count({
              where: {
                id: { in: [instruction.complianceReviewerId, instruction.fraudReviewerId] },
                status: "ACTIVE",
              },
            })) !== 2
          )
            throw new ConflictException("Refund reviewers are no longer eligible");
          for (const [phase, reviewer, permission] of [
            ["COMPLIANCE", instruction.complianceReviewerId, "tontine.compliance.review"],
            ["FRAUD", instruction.fraudReviewerId, "tontine.fraud.review"],
          ] as const) {
            await this.permission(database, reviewer, permission, context, now);
            const audit = await database.tontineAudit.findFirst({
              where: {
                tontineId: instruction.tontineId,
                actorUserId: reviewer,
                action: "tontine.refund.reviewed",
                AND: [
                  { details: { path: ["refundReference"], equals: refundReference } },
                  { details: { path: ["snapshotHash"], equals: instruction.snapshotHash } },
                  { details: { path: ["phase"], equals: phase } },
                  { details: { path: ["approve"], equals: true } },
                ],
              },
              select: { id: true },
            });
            if (audit === null) throw new ConflictException("Refund reviewer evidence is missing");
          }
          if (
            evidence.assessment.hasReceivedTurn ||
            Object.values(evidence.assessment.checks).some((value) => value !== 0) ||
            evidence.assessment.blockers.some(
              (value) =>
                ![
                  "REFUND_EXECUTION_NOT_IMPLEMENTED",
                  "FUND_RELEASE_AUTHORIZATION_REQUIRED",
                ].includes(value),
            )
          )
            throw new ConflictException("Refund settlement requires manual reconciliation");
          const original = await database.tontineContribution.findFirst({
            where: { id: instruction.contributionId, tontineId: instruction.tontineId },
            include: {
              sourceWallet: { include: { ledgerAccount: true } },
              member: { include: { user: { include: { kycProfile: true } } } },
              tontine: {
                include: { members: { where: { status: "ACTIVE" }, select: { userId: true } } },
              },
            },
          });
          if (original === null) throw new ConflictException("Refund origin is unavailable");
          const group = original.tontine;
          const policy = group.governancePolicy;
          const operations =
            policy !== null && typeof policy === "object" && !Array.isArray(policy)
              ? policy.refundOperations
              : undefined;
          if (
            operations !== undefined &&
            (operations === null ||
              typeof operations !== "object" ||
              Array.isArray(operations) ||
              operations.version !== 1 ||
              operations.mode !== "MANUAL" ||
              operations.automaticExecutionEnabled !== false)
          )
            throw new ConflictException("Manual refund settlement policy is unavailable");
          const wallet = original.sourceWallet;
          const kyc = original.member.user.kycProfile;
          if (
            original.ledgerTransactionId === null ||
            group.collectionLedgerAccountId === null ||
            original.member.userId !== instruction.beneficiaryUserId ||
            original.member.status !== "ACTIVE" ||
            original.member.user.status !== "ACTIVE" ||
            wallet?.status !== "ACTIVE" ||
            wallet.ownerUserId !== instruction.beneficiaryUserId ||
            wallet.countryCode !== context.countryCode ||
            wallet.environment !== context.environment ||
            wallet.currencyCode !== group.currencyCode ||
            wallet.ledgerAccount.status !== "ACTIVE" ||
            wallet.ledgerAccount.ownerType !== "USER" ||
            wallet.ledgerAccount.ownerId !== instruction.beneficiaryUserId ||
            wallet.ledgerAccount.normalBalance !== "CREDIT" ||
            wallet.ledgerAccount.countryCode !== context.countryCode ||
            wallet.ledgerAccount.environment !== context.environment ||
            wallet.ledgerAccount.currencyCode !== group.currencyCode ||
            kyc?.status !== "APPROVED" ||
            kyc.countryCode !== context.countryCode ||
            (kyc.expiresAt !== null && kyc.expiresAt <= now)
          )
            throw new ConflictException("Refund beneficiary or original wallet is ineligible");
          const decision = await database.tontineDecision.findFirst({
            where: {
              tontineId: instruction.tontineId,
              type: "REFUND_FUND_RELEASE",
              status: "APPROVED",
              payload: { path: ["refundReference"], equals: refundReference },
            },
            include: { votes: true },
          });
          if (
            decision === null ||
            payoutSnapshotHash(decision.payload) !== payoutSnapshotHash(evidence.payload)
          )
            throw new ConflictException("Refund consent evidence changed");
          const quorum = decision.quorumRule;
          if (
            quorum === null ||
            typeof quorum !== "object" ||
            Array.isArray(quorum) ||
            quorum.mode !== "UNANIMOUS_ACTIVE_MEMBERS" ||
            !Array.isArray(quorum.eligibleVoterUserIds)
          )
            throw new ConflictException("Refund consent electorate is invalid");
          const voters = quorum.eligibleVoterUserIds;
          if (
            voters.length === 0 ||
            new Set(voters).size !== voters.length ||
            voters.length !== group.members.length ||
            quorum.requiredApprovals !== voters.length ||
            decision.votes.length !== voters.length ||
            !group.members.every((member) => voters.includes(member.userId)) ||
            !voters.every((voter) =>
              decision.votes.some(
                (vote) => vote.voterUserId === voter && vote.choice === "APPROVE",
              ),
            )
          )
            throw new ConflictException("Refund requires current unanimous consent");
          const reserve = await database.ledgerAccount.create({
            data: {
              publicReference: `tnrr_${randomUUID().replaceAll("-", "")}`,
              ownerType: "TECHNICAL",
              ownerId: instruction.id,
              type: "RESERVE",
              subtype: "TONTINE_REFUND_RESERVE",
              status: "ACTIVE",
              normalBalance: "CREDIT",
              currencyCode: group.currencyCode,
              ...context,
            },
            select: { id: true },
          });
          await database.ledgerAudit.create({
            data: {
              actorUserId: actor,
              action: "ledger.account.tontine_refund_reserve",
              reason: input.note.trim(),
              details: { refundReference, accountId: reserve.id },
            },
          });
          const base = {
            journalCode: "GENERAL",
            currencyCode: group.currencyCode,
            ...context,
            source: "tontine-refund",
            effectiveAt: now.toISOString(),
            metadata: { refundReference, sourceRoundNumber: evidence.payload.sourceRoundNumber },
          };
          const reservation = await this.ledger.postTransactionWithClient(
            database,
            {
              ...base,
              type: "TONTINE_REFUND_RESERVE",
              businessReference: refundReference,
              idempotencyKey: `tontine-refund-reserve:${refundReference}`,
              parentId: original.ledgerTransactionId,
              description: "Réservation du principal de cotisation",
              entries: [
                {
                  accountId: group.collectionLedgerAccountId,
                  direction: "DEBIT",
                  amount: instruction.amount.toString(),
                  label: "Libération autorisée pour remboursement",
                },
                {
                  accountId: reserve.id,
                  direction: "CREDIT",
                  amount: instruction.amount.toString(),
                  label: "Principal réservé pour remboursement",
                },
              ],
            },
            actor,
          );
          if (reservation?.status !== "POSTED")
            throw new ConflictException("Refund reservation was not posted");
          const settlement = await database.tontineRefundSettlement.create({
            data: {
              publicReference: `tnrs_${randomUUID().replaceAll("-", "")}`,
              instructionId: instruction.id,
              decisionId: decision.id,
              reserveAccountId: reserve.id,
              reservationLedgerTransactionId: reservation.id,
              amount: instruction.amount,
              snapshotHash: instruction.snapshotHash,
              reservedByUserId: actor,
              createdAt: now,
            },
            select: { id: true, publicReference: true },
          });
          const payment = await this.ledger.postTransactionWithClient(
            database,
            {
              ...base,
              type: "TONTINE_REFUND",
              businessReference: original.publicReference,
              idempotencyKey: `tontine-refund-pay:${refundReference}`,
              parentId: reservation.id,
              description: "Remboursement du principal de cotisation",
              entries: [
                {
                  accountId: reserve.id,
                  direction: "DEBIT",
                  amount: instruction.amount.toString(),
                  label: "Règlement du principal réservé",
                },
                {
                  accountId: wallet.ledgerAccountId,
                  direction: "CREDIT",
                  amount: instruction.amount.toString(),
                  label: "Remboursement de cotisation",
                },
              ],
            },
            actor,
          );
          if (payment?.status !== "POSTED")
            throw new ConflictException("Refund payment was not posted");
          const paidAt = new Date(Math.max(Date.now(), now.getTime()));
          const claim = await database.tontineRefundSettlement.updateMany({
            where: {
              id: settlement.id,
              status: "RESERVED",
              snapshotHash: instruction.snapshotHash,
              paymentLedgerTransactionId: null,
            },
            data: {
              status: "PAID",
              paymentLedgerTransactionId: payment.id,
              paidByUserId: actor,
              paidAt,
            },
          });
          if (claim.count !== 1)
            throw new ConflictException("Refund settlement changed concurrently");
          await database.tontineAudit.create({
            data: {
              tontineId: instruction.tontineId,
              actorUserId: actor,
              action: "tontine.refund.paid",
              details: {
                refundReference,
                settlementReference: settlement.publicReference,
                reservationLedgerTransactionId: reservation.id,
                paymentLedgerTransactionId: payment.id,
                note: input.note.trim(),
              },
            },
          });
          await this.notifications.createWithClient(
            database,
            {
              recipientUserId: instruction.beneficiaryUserId,
              type: "tontine.refund.paid",
              category: "TRANSACTION",
              priority: "HIGH",
              sensitivity: "PRIVATE",
              title: "Remboursement crédité",
              body: "Le principal approuvé de votre cotisation a été crédité sur votre wallet Mansa.",
              locale: "fr-FR",
              ...context,
              idempotencyKey: `tontine-refund-paid-${refundReference}`,
              source: "tontine-refund",
              businessReference: refundReference,
            },
            actor,
          );
          const result = await database.tontineRefundSettlement.findUnique({
            where: { id: settlement.id },
            include,
          });
          if (result === null)
            throw new ConflictException("Refund settlement proof is unavailable");
          return this.paid(result, context);
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }
}
