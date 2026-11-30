import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import { LedgerService } from "../ledger/ledger.service.js";
import { isPostedLedgerResult } from "../ledger/ledger-policy.js";
import { NotificationService } from "../notification/notification.service.js";
import { TontineReducedPayoutService } from "./tontine-reduced-payout.service.js";
import { TontineRoundReplanService } from "./tontine-round-replan.service.js";
import { TontinePayoutService } from "./tontine-payout.service.js";
import type { RefundContext } from "./tontine-refund.service.js";
import { TONTINE_PERMISSIONS } from "./permissions.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import {
  assertTontinePayoutPosting,
  tontinePayoutLedgerEntries,
} from "./tontine-payout-ledger-entries.js";
import { parseTontineReceipt, renderTontineReceiptPdf } from "./tontine-receipt-pdf.js";
import { tontineAllocationReceiptProof } from "./tontine-allocation.js";
import { requireExactTontineCredits } from "./tontine-exact-credit-guard.js";

type Dossier = Awaited<ReturnType<TontineReducedPayoutService["executionPreparationWithClient"]>>;

@Injectable()
export class TontineReducedPayoutSettlementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly preparations: TontineReducedPayoutService,
    private readonly replans: TontineRoundReplanService,
    private readonly payouts: TontinePayoutService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationService,
  ) {}
  private transaction<T>(run: (database: Prisma.TransactionClient) => Promise<T>) {
    return withSerializationRetry(() =>
      this.prisma.$transaction(run, { isolationLevel: "Serializable" }),
    );
  }
  private async schemaAvailable(database: Pick<Prisma.TransactionClient, "$queryRaw">) {
    const schema = await database.$queryRaw<
      { available: boolean }[]
    >`SELECT to_regprocedure('public.protect_tontine_reduced_settlement()') IS NOT NULL AS available`;
    if (schema.length !== 1 || typeof schema[0]?.available !== "boolean")
      throw new ConflictException("Reduced schema evidence invalid");
    return schema[0].available;
  }
  private async permission(
    database: Prisma.TransactionClient,
    actor: string,
    code: string,
    context: RefundContext,
  ) {
    const now = new Date();
    if (
      (await database.roleAssignment.findFirst({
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
          user: { status: "ACTIVE" },
        },
        select: { id: true },
      })) === null
    )
      throw new UnauthorizedException("Reduced settlement privilege unavailable");
  }
  private async authorize(
    database: Prisma.TransactionClient,
    actor: string,
    reference: string,
    context: RefundContext,
  ) {
    if (
      !actor ||
      !/^tnt_[A-Za-z0-9_-]{1,96}$/.test(reference) ||
      !/^[A-Z]{2}$/.test(context.countryCode) ||
      typeof context.environment !== "string" ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(context.environment)
    )
      throw new BadRequestException("Invalid reduced settlement context");
    if (!(await this.schemaAvailable(database)))
      throw new ConflictException("Reduced settlement migration required");
    await this.permission(database, actor, TONTINE_PERMISSIONS.reducedPayoutExecute, context);
  }
  private async paid(database: Prisma.TransactionClient, dossier: Dossier) {
    const { row, snapshot } = dossier;
    const settlement = await database.tontineReducedPayoutSettlement.findUnique({
      where: { preparationId: row.id },
      include: { ledgerTransaction: { include: { entries: true } } },
    });
    if (settlement === null) return null;
    const transaction = settlement.ledgerTransaction;
    const context = row.round.tontine;
    const collection = await database.tontine.findUnique({
      where: { id: row.round.tontineId },
      select: { collectionLedgerAccountId: true },
    });
    if (
      collection?.collectionLedgerAccountId === null ||
      collection === null ||
      row.status !== "APPROVED" ||
      row.decision.status !== "EXECUTED" ||
      row.round.payoutStatus !== "PAID" ||
      settlement.roundId !== row.roundId ||
      settlement.preparationSnapshotHash !== row.snapshotHash ||
      settlement.paidAt > new Date() ||
      snapshot.excludedUserIds.includes(settlement.executedByUserId) ||
      [row.preparedByUserId, row.complianceReviewerId, row.fraudReviewerId].includes(
        settlement.executedByUserId,
      )
    )
      throw new ConflictException("Reduced payment evidence is inconsistent");
    try {
      assertTontinePayoutPosting(
        snapshot.payout,
        collection.collectionLedgerAccountId,
        transaction,
        {
          reference: settlement.publicReference,
          actor: settlement.executedByUserId,
          paidAt: settlement.paidAt,
          ...context,
        },
      );
    } catch {
      throw new ConflictException("Reduced payment Ledger entries are inconsistent");
    }
    const original = await database.tontinePayout.findUnique({
      where: { roundId: row.roundId },
      select: { publicReference: true, snapshotHash: true, status: true },
    });
    if (payoutSnapshotHash(original) !== payoutSnapshotHash(snapshot.originalPayout))
      throw new ConflictException("Original payout history changed after reduced settlement");
    return {
      publicReference: settlement.publicReference,
      preparationReference: row.publicReference,
      status: "PAID" as const,
      roundNumber: row.round.roundNumber,
      countryCode: snapshot.plan.countryCode,
      environment: snapshot.plan.environment,
      currencyCode: snapshot.plan.currencyCode,
      snapshotHash: row.snapshotHash,
      paidAt: settlement.paidAt,
      moneyMoved: true,
      executionAvailable: false,
    };
  }
  /** Read-only closure proof. Authorization belongs to the completion service. */
  async verifiedRoundCompletionWithClient(
    database: Prisma.TransactionClient,
    reference: string,
    roundId: string,
    context: RefundContext,
  ) {
    const settlement = await database.tontineReducedPayoutSettlement.findUnique({
      where: { roundId },
      select: { preparation: { select: { publicReference: true } } },
    });
    if (settlement === null) return null;
    const dossier = await this.preparations.executionPreparationWithClient(
      database,
      reference,
      settlement.preparation.publicReference,
      context,
    );
    if (dossier.row.roundId !== roundId || !(await this.paid(database, dossier)))
      throw new ConflictException("Reduced round closure evidence unavailable");
    return {
      originalGross: dossier.snapshot.plan.originalGross,
      remainingGross: dossier.snapshot.plan.remainingGross,
      refundedPrincipal: dossier.snapshot.plan.refundedPrincipal,
      decisionId: dossier.row.decisionId,
    };
  }
  async read(
    actor: string,
    reference: string,
    preparationReference: string,
    context: RefundContext,
  ) {
    return this.transaction(async (database) => {
      await this.authorize(database, actor, reference, context);
      const dossier = await this.preparations.executionPreparationWithClient(
        database,
        reference,
        preparationReference,
        context,
      );
      const paid = await this.paid(database, dossier);
      await this.audit(database, dossier, actor, "viewed", {});
      return {
        ...(paid ?? {
          preparationReference,
          status: dossier.row.status,
          snapshotHash: dossier.row.snapshotHash,
          roundNumber: dossier.row.round.roundNumber,
          countryCode: dossier.snapshot.plan.countryCode,
          environment: dossier.snapshot.plan.environment,
          currencyCode: dossier.snapshot.plan.currencyCode,
          executionAvailable: dossier.row.status === "APPROVED",
          moneyMoved: false,
        }),
        preparation: this.preparations.executionView(dossier.row, reference, context),
      };
    });
  }
  async execute(
    actor: string,
    reference: string,
    preparationReference: string,
    input: RefundContext & { expectedSnapshotHash: string; note: string },
  ) {
    if (
      typeof input.note !== "string" ||
      input.note.trim().length < 3 ||
      input.note.length > 500 ||
      !/^[a-f0-9]{64}$/.test(input.expectedSnapshotHash)
    )
      throw new BadRequestException("Reduced settlement confirmation required");
    return this.transaction(async (database) => {
      await this.authorize(database, actor, reference, input);
      const dossier = await this.preparations.executionPreparationWithClient(
        database,
        reference,
        preparationReference,
        input,
      );
      const { row, snapshot } = dossier;
      if (row.snapshotHash !== input.expectedSnapshotHash)
        throw new ConflictException("Displayed reduced preparation changed");
      const replay = await this.paid(database, dossier);
      if (replay !== null) return replay;
      requireExactTontineCredits(snapshot.payout.amounts, snapshot.payout.version);
      if (
        row.status !== "APPROVED" ||
        row.complianceReviewerId === null ||
        row.fraudReviewerId === null ||
        snapshot.excludedUserIds.includes(actor) ||
        [row.preparedByUserId, row.complianceReviewerId, row.fraudReviewerId].includes(actor)
      )
        throw new ConflictException(
          "Reduced settlement requires an independent executor and two new reviews",
        );
      const live = await this.replans.approvedPlanWithClient(
        database,
        actor,
        reference,
        snapshot.decisionReference,
        input,
        TONTINE_PERMISSIONS.reducedPayoutExecute,
      );
      if (live.payload.snapshotHash !== snapshot.plan.snapshotHash)
        throw new ConflictException("Reduced settlement consent changed");
      const quote = await this.payouts.reducedQuoteWithClient(
        database,
        reference,
        snapshot.plan.roundNumber,
        BigInt(snapshot.plan.originalGross),
        BigInt(snapshot.plan.remainingGross),
        snapshot.payout.version,
      );
      if (
        quote.roundId !== row.roundId ||
        payoutSnapshotHash(quote.snapshot) !== payoutSnapshotHash(snapshot.payout) ||
        payoutSnapshotHash(quote.originalPayout) !== payoutSnapshotHash(snapshot.originalPayout)
      )
        throw new ConflictException("Reduced pricing or destinations changed before settlement");
      for (const [phase, reviewer, code] of [
        ["COMPLIANCE", row.complianceReviewerId, TONTINE_PERMISSIONS.complianceReview],
        ["FRAUD", row.fraudReviewerId, TONTINE_PERMISSIONS.fraudReview],
      ] as const) {
        await this.permission(database, reviewer, code, input);
        if (
          (await database.tontineAudit.findFirst({
            where: {
              tontineId: row.round.tontineId,
              actorUserId: reviewer,
              action: "tontine.reduced_payout.reviewed",
              AND: [
                { details: { path: ["preparationReference"], equals: row.publicReference } },
                { details: { path: ["snapshotHash"], equals: row.snapshotHash } },
                { details: { path: ["phase"], equals: phase } },
                { details: { path: ["approve"], equals: true } },
              ],
            },
            select: { id: true },
          })) === null
        )
          throw new ConflictException("New reduced review proof missing");
      }
      const collectionId = live.group.collectionLedgerAccountId;
      if (collectionId === null) throw new ConflictException("Reduced collection unavailable");
      const now = new Date();
      const claim = await database.tontineRound.updateMany({
        where: {
          id: row.roundId,
          payoutStatus: row.round.payoutStatus,
          expectedGrossAmount: BigInt(snapshot.plan.originalGross),
          confirmedGrossAmount: BigInt(snapshot.plan.originalGross),
          dueAt: new Date(snapshot.plan.previousDueAt),
        },
        data: { payoutStatus: "PROCESSING" },
      });
      if (claim.count !== 1) throw new ConflictException("Reduced source round already claimed");
      const settlementReference = `tnrpay_${randomUUID().replaceAll("-", "")}`;
      const transaction = await this.ledger.postTransactionWithClient(
        database,
        {
          journalCode: "GENERAL",
          type: "TONTINE_PAYOUT",
          ...(snapshot.payout.version === 3 ? { precisionVersion: 2 as const } : {}),
          businessReference: settlementReference,
          idempotencyKey: `tontine-reduced-payout:${row.publicReference}`,
          currencyCode: snapshot.plan.currencyCode,
          countryCode: input.countryCode,
          environment: input.environment,
          description: `Distribution réduite tontine ${reference}, tour ${String(snapshot.plan.roundNumber)}`,
          correlationId: row.id,
          source: "tontine-reduced-payout",
          effectiveAt: now.toISOString(),
          entries: tontinePayoutLedgerEntries(snapshot.payout, collectionId),
        },
        actor,
      );
      if (!isPostedLedgerResult(transaction))
        throw new ConflictException("Reduced Ledger posting unconfirmed");
      const confirmed = await database.tontineRound.updateMany({
        where: { id: row.roundId, payoutStatus: "PROCESSING" },
        data: { payoutStatus: "PAID" },
      });
      if (confirmed.count !== 1) throw new ConflictException("Reduced round confirmation changed");
      await database.tontineReducedPayoutSettlement.create({
        data: {
          publicReference: settlementReference,
          preparationId: row.id,
          roundId: row.roundId,
          ledgerTransactionId: transaction.id,
          executedByUserId: actor,
          preparationSnapshotHash: row.snapshotHash,
          paidAt: now,
        },
      });
      const consumed = await database.tontineDecision.updateMany({
        where: { id: row.decisionId, status: "APPROVED" },
        data: { status: "EXECUTED" },
      });
      if (consumed.count !== 1) throw new ConflictException("Reduced consent consumption changed");
      for (const recipient of snapshot.payout.amounts.allocations) {
        const member = await database.tontineMember.findFirst({
          where: { id: recipient.memberId, tontineId: live.group.id, status: "ACTIVE" },
          select: { receivedTurnAt: true },
        });
        if (member === null) throw new ConflictException("Reduced beneficiary membership changed");
        if (
          member.receivedTurnAt === null &&
          (
            await database.tontineMember.updateMany({
              where: {
                id: recipient.memberId,
                tontineId: live.group.id,
                status: "ACTIVE",
                receivedTurnAt: null,
              },
              data: { receivedTurnAt: now },
            })
          ).count !== 1
        )
          throw new ConflictException("Reduced beneficiary confirmation changed");
        const amounts = snapshot.payout.amounts;
        const receipt = {
          payoutReference: settlementReference,
          tontineReference: reference,
          roundNumber: snapshot.plan.roundNumber,
          grossAmount: amounts.gross,
          feeAmount: amounts.fee,
          taxAmount: amounts.tax,
          netAmount: amounts.net,
          allocationBps: recipient.allocationBps,
          amountReceived: recipient.amount,
          ...tontineAllocationReceiptProof(
            snapshot.payout.version,
            amounts.allocations,
            recipient.memberId,
          ),
          ledgerTransactionId: transaction.id,
          paidAt: now.toISOString(),
          preparationReference: row.publicReference,
          preparationSnapshotHash: row.snapshotHash,
          originalGross: snapshot.plan.originalGross,
          refundedPrincipal: snapshot.plan.refundedPrincipal,
        };
        const document = await database.financialDocument.create({
          data: {
            publicReference: `fnd_${randomUUID().replaceAll("-", "")}`,
            userId: recipient.userId,
            walletId: recipient.walletId,
            documentType: "PAYMENT_RECEIPT",
            status: "GENERATING",
            countryCode: input.countryCode,
            currencyCode: snapshot.plan.currencyCode,
            periodStart: now,
            periodEnd: now,
            sourceSnapshot: receipt,
            sourceSnapshotHash: payoutSnapshotHash(receipt),
          },
          select: { id: true, publicReference: true },
        });
        await database.financialDocumentAudit.create({
          data: {
            documentId: document.id,
            actorUserId: actor,
            action: "financial_document.tontine_reduced_payout_receipt.requested",
            details: { preparationReference: row.publicReference, settlementReference },
          },
        });
        await this.notifications.createWithClient(
          database,
          {
            recipientUserId: recipient.userId,
            type: "tontine.payout.paid",
            category: "TRANSACTION",
            priority: "HIGH",
            sensitivity: "PRIVATE",
            title: "Tour reçu",
            body: "Votre part du versement réduit consenti a été créditée sur votre wallet Mansa.",
            locale: "fr-FR",
            countryCode: input.countryCode,
            environment: input.environment,
            idempotencyKey: `tontine-reduced-paid-${settlementReference}-${recipient.userId}`,
            source: "tontine-reduced-payout",
            businessReference: settlementReference,
            correlationId: transaction.id,
            metadata: { receiptReference: document.publicReference },
          },
          actor,
        );
      }
      await this.audit(database, dossier, actor, "paid", {
        settlementReference,
        ledgerTransactionId: transaction.id,
        note: input.note.trim(),
      });
      const fresh = await this.preparations.executionPreparationWithClient(
        database,
        reference,
        preparationReference,
        input,
      );
      const paid = await this.paid(database, fresh);
      if (paid === null) throw new ConflictException("Reduced payment cannot be confirmed");
      return paid;
    });
  }
  private async audit(
    database: Prisma.TransactionClient,
    dossier: Dossier,
    actor: string,
    action: string,
    details: Prisma.InputJsonObject,
  ) {
    await database.tontineAudit.create({
      data: {
        tontineId: dossier.row.round.tontineId,
        actorUserId: actor,
        action: `tontine.reduced_settlement.${action}`,
        details: {
          preparationReference: dossier.row.publicReference,
          snapshotHash: dossier.row.snapshotHash,
          ...details,
        },
      },
    });
  }
  async beneficiaryReceipt(actor: string, reference: string, preparationReference: string) {
    if (!actor || !/^tnt_[A-Za-z0-9_-]{1,96}$/.test(reference))
      throw new BadRequestException("Invalid reduced receipt context");
    return this.transaction(async (database) => {
      const source = await database.tontineReducedPayoutPreparation.findFirst({
        where: {
          publicReference: preparationReference,
          round: { tontine: { publicReference: reference } },
        },
        select: {
          round: { select: { tontine: { select: { countryCode: true, environment: true } } } },
        },
      });
      if (source === null) throw new UnauthorizedException("Reduced receipt unavailable");
      const dossier = await this.preparations.executionPreparationWithClient(
        database,
        reference,
        preparationReference,
        source.round.tontine,
      );
      const paid = await this.paid(database, dossier);
      const recipient = dossier.snapshot.payout.amounts.allocations.find(
        (item) => item.userId === actor,
      );
      if (paid === null || recipient === undefined)
        throw new UnauthorizedException("Reduced receipt unavailable");
      const document = await database.financialDocument.findFirst({
        where: {
          userId: actor,
          walletId: recipient.walletId,
          documentType: "PAYMENT_RECEIPT",
          sourceSnapshot: { path: ["payoutReference"], equals: paid.publicReference },
        },
        select: {
          publicReference: true,
          status: true,
          sourceSnapshot: true,
          sourceSnapshotHash: true,
          countryCode: true,
          currencyCode: true,
        },
      });
      if (
        document === null ||
        !["GENERATING", "ISSUED", "AVAILABLE"].includes(document.status) ||
        document.countryCode !== dossier.snapshot.plan.countryCode ||
        document.currencyCode !== dossier.snapshot.plan.currencyCode ||
        document.sourceSnapshotHash !== payoutSnapshotHash(document.sourceSnapshot)
      )
        throw new ConflictException("Reduced receipt proof invalid");
      const receipt = parseTontineReceipt(document.sourceSnapshot);
      const expected = {
        payoutReference: paid.publicReference,
        tontineReference: reference,
        roundNumber: dossier.snapshot.plan.roundNumber,
        grossAmount: dossier.snapshot.payout.amounts.gross,
        feeAmount: dossier.snapshot.payout.amounts.fee,
        taxAmount: dossier.snapshot.payout.amounts.tax,
        netAmount: dossier.snapshot.payout.amounts.net,
        allocationBps: recipient.allocationBps,
        amountReceived: recipient.amount,
        ...tontineAllocationReceiptProof(
          dossier.snapshot.payout.version,
          dossier.snapshot.payout.amounts.allocations,
          recipient.memberId,
        ),
        ledgerTransactionId: (
          await database.tontineReducedPayoutSettlement.findUniqueOrThrow({
            where: { preparationId: dossier.row.id },
            select: { ledgerTransactionId: true },
          })
        ).ledgerTransactionId,
        paidAt: paid.paidAt.toISOString(),
      };
      if (
        payoutSnapshotHash(receipt) !==
        payoutSnapshotHash({
          ...expected,
          preparationReference: dossier.row.publicReference,
          preparationSnapshotHash: dossier.row.snapshotHash,
          originalGross: dossier.snapshot.plan.originalGross,
          refundedPrincipal: dossier.snapshot.plan.refundedPrincipal,
        })
      )
        throw new ConflictException("Reduced receipt differs from paid allocation");
      await this.audit(database, dossier, actor, "receipt_viewed", {
        documentReference: document.publicReference,
      });
      return {
        ...document,
        currencyCode: dossier.snapshot.plan.currencyCode,
        sourceSnapshotHash: payoutSnapshotHash(document.sourceSnapshot),
      };
    });
  }
  async beneficiaryReceiptPdf(actor: string, reference: string, preparationReference: string) {
    return renderTontineReceiptPdf(
      await this.beneficiaryReceipt(actor, reference, preparationReference),
    );
  }
  async receiptForRound(actor: string, reference: string, number: number) {
    if (!Number.isSafeInteger(number) || number < 1)
      throw new BadRequestException("Invalid reduced receipt round");
    if (!(await this.schemaAvailable(this.prisma))) return null;
    const payment = await this.prisma.tontineReducedPayoutSettlement.findFirst({
      where: { round: { roundNumber: number, tontine: { publicReference: reference } } },
      select: { preparation: { select: { publicReference: true } } },
    });
    return payment === null
      ? null
      : this.beneficiaryReceipt(actor, reference, payment.preparation.publicReference);
  }
  async history(actor: string, reference: string) {
    return this.transaction(async (database) => {
      if (!(await this.schemaAvailable(database))) return [];
      const member = await database.tontineMember.findFirst({
        where: {
          userId: actor,
          status: { notIn: ["INVITED", "REMOVED", "REJECTED"] },
          tontine: { publicReference: reference },
        },
        select: { id: true },
      });
      if (member === null) return [];
      const payments = await database.tontineReducedPayoutSettlement.findMany({
        where: { round: { tontine: { publicReference: reference } } },
        orderBy: { paidAt: "desc" },
        take: 100,
        include: {
          preparation: { select: { publicReference: true } },
          round: { select: { tontine: { select: { countryCode: true, environment: true } } } },
        },
      });
      const results = [];
      for (const payment of payments) {
        const dossier = await this.preparations.executionPreparationWithClient(
          database,
          reference,
          payment.preparation.publicReference,
          payment.round.tontine,
        );
        const paid = await this.paid(database, dossier);
        if (paid === null) throw new ConflictException("Reduced history financial proof missing");
        const amounts = dossier.snapshot.payout.amounts;
        results.push({
          ...paid,
          ledgerTransactionId: payment.ledgerTransactionId,
          createdAt: payment.createdAt,
          ...(dossier.snapshot.payout.version === 3
            ? { allocationPolicy: "EXACT_FRACTIONAL_V1" as const }
            : {}),
          amounts: {
            gross: amounts.gross,
            fee: amounts.fee,
            tax: amounts.tax,
            net: amounts.net,
            allocations: amounts.allocations.map((item) => ({
              memberId: item.memberId,
              allocationBps: item.allocationBps,
              amount: item.amount,
              ...(dossier.snapshot.payout.version === 3
                ? { fractionalAtoms: item.fractionalAtoms }
                : {}),
            })),
          },
        });
      }
      return results;
    });
  }
}
