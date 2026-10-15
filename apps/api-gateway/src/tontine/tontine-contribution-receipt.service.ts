import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import { contributionPricingSnapshot } from "./tontine.service.js";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import {
  contributionReceiptSnapshot,
  contributionReceiptHash,
  renderContributionReceiptPdf,
} from "./tontine-contribution-receipt-pdf.js";

@Injectable()
export class TontineContributionReceiptService {
  constructor(private readonly prisma: PrismaService) {}
  async receipt(actor: string, reference: string) {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(reference))
      throw new BadRequestException("Invalid contribution reference");
    return withSerializationRetry(() =>
      this.prisma.$transaction(
        async (db) => {
          const contribution = await db.tontineContribution.findFirst({
            where: {
              publicReference: reference,
              member: { userId: actor, user: { status: "ACTIVE" } },
            },
            include: {
              tontine: true,
              sourceWallet: true,
            },
          });
          if (!contribution) throw new UnauthorizedException("Contribution receipt unavailable");
          const { sourceWallet: wallet, tontine: group } = contribution;
          const transaction =
            contribution.ledgerTransactionId === null
              ? null
              : await db.ledgerTransaction.findUnique({
                  where: { id: contribution.ledgerTransactionId },
                  include: { entries: true },
                });
          if (
            contribution.status !== "CONFIRMED" ||
            !contribution.confirmedAt ||
            !wallet ||
            !transaction ||
            !group.collectionLedgerAccountId
          )
            throw new ConflictException("Confirmed contribution proof required");
          const pricing = contributionPricingSnapshot(contribution.pricingSnapshot);
          if (
            pricing?.feeAmount !== contribution.feeAmount ||
            pricing.taxAmount !== contribution.taxAmount ||
            pricing.commissionAmount > pricing.feeAmount ||
            (pricing.taxAmount > 0n && !pricing.taxLedgerAccountId) ||
            (pricing.commissionAmount > 0n && !pricing.commissionLedgerAccountId)
          )
            throw new ConflictException("Contribution pricing proof invalid");
          const snapshot = contributionReceiptSnapshot({
            contributionReference: reference,
            tontineReference: group.publicReference,
            amountBase: contribution.amountBase.toString(),
            feeAmount: contribution.feeAmount.toString(),
            taxAmount: contribution.taxAmount.toString(),
            totalAmount: contribution.amountDue.toString(),
            ledgerTransactionId: transaction.id,
          });
          const expected = [
            {
              accountId: wallet.ledgerAccountId,
              direction: "DEBIT",
              amount: contribution.amountDue,
            },
            {
              accountId: group.collectionLedgerAccountId,
              direction: "CREDIT",
              amount: contribution.amountBase,
            },
            ...(pricing.feeAmount > pricing.commissionAmount
              ? [
                  {
                    accountId: pricing.feeRevenueLedgerAccountId,
                    direction: "CREDIT",
                    amount: pricing.feeAmount - pricing.commissionAmount,
                  },
                ]
              : []),
            ...(pricing.commissionAmount > 0n
              ? [
                  {
                    accountId: pricing.commissionLedgerAccountId,
                    direction: "CREDIT",
                    amount: pricing.commissionAmount,
                  },
                ]
              : []),
            ...(pricing.taxAmount > 0n
              ? [
                  {
                    accountId: pricing.taxLedgerAccountId,
                    direction: "CREDIT",
                    amount: pricing.taxAmount,
                  },
                ]
              : []),
          ];
          const shape = (entry: { accountId: string | null; direction: string; amount: bigint }) =>
            `${entry.accountId ?? ""}:${entry.direction}:${entry.amount.toString()}`;
          if (
            wallet.ownerUserId !== actor ||
            transaction.status !== "POSTED" ||
            transaction.type !== "TONTINE_CONTRIBUTION" ||
            transaction.businessReference !== reference ||
            transaction.createdByUserId !== actor ||
            transaction.countryCode !== group.countryCode ||
            transaction.currencyCode !== group.currencyCode ||
            transaction.environment !== group.environment ||
            transaction.entries.some(
              (entry) => entry.status !== "POSTED" || entry.currencyCode !== group.currencyCode,
            ) ||
            payoutSnapshotHash(transaction.entries.map(shape).sort()) !==
              payoutSnapshotHash(expected.map(shape).sort())
          )
            throw new ConflictException("Contribution Ledger proof invalid");
          const documents = await db.financialDocument.findMany({
            where: {
              userId: actor,
              documentType: "PAYMENT_RECEIPT",
              sourceSnapshot: { path: ["contributionReference"], equals: reference },
              AND: [{ sourceSnapshot: { path: ["ledgerTransactionId"], equals: transaction.id } }],
            },
            take: 2,
          });
          const document = documents[0];
          const hash = contributionReceiptHash(snapshot);
          if (
            documents.length !== 1 ||
            !document ||
            !["GENERATING", "AVAILABLE", "ISSUED"].includes(document.status) ||
            document.voidedAt !== null ||
            document.walletId !== wallet.id ||
            document.countryCode !== group.countryCode ||
            document.currencyCode !== group.currencyCode ||
            document.sourceSnapshotHash !== hash ||
            payoutSnapshotHash(document.sourceSnapshot) !== payoutSnapshotHash(snapshot)
          )
            throw new ConflictException("Contribution receipt requires reconciliation");
          if (document.status === "GENERATING") {
            const claim = await db.financialDocument.updateMany({
              where: { id: document.id, status: "GENERATING", sourceSnapshotHash: hash },
              data: { status: "AVAILABLE", issuedAt: new Date() },
            });
            if (claim.count !== 1)
              throw new ConflictException("Contribution document changed concurrently");
          }
          await db.financialDocumentAudit.create({
            data: {
              documentId: document.id,
              actorUserId: actor,
              action: "financial_document.tontine_contribution_receipt.viewed",
              details: { contributionReference: reference, ledgerTransactionId: transaction.id },
            },
          });
          return {
            publicReference: document.publicReference,
            status: document.status === "GENERATING" ? "AVAILABLE" : document.status,
            countryCode: group.countryCode,
            currencyCode: group.currencyCode,
            sourceSnapshot: snapshot,
            sourceSnapshotHash: hash,
            confirmedAt: contribution.confirmedAt.toISOString(),
          };
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }
  async pdf(actor: string, reference: string) {
    return renderContributionReceiptPdf(await this.receipt(actor, reference));
  }
}
