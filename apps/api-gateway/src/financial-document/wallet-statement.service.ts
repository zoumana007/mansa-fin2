import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import {
  renderRefinedWalletStatementPdf,
  WALLET_REFINED_PDF_TEMPLATE,
} from "./wallet-statement-refined-pdf.js";
import {
  renderPortraitWalletStatementPdf,
  WALLET_PORTRAIT_PDF_TEMPLATE,
} from "./wallet-statement-portrait-pdf.js";
import {
  renderWalletStatementPdf,
  renderCalendarWalletStatementPdf,
  WALLET_PDF_TEMPLATE,
  WALLET_CALENDAR_PDF_TEMPLATE,
} from "./wallet-statement-pdf.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import type { Prisma } from "../generated/prisma/client.js";
import { exactLedgerAggregateAtoms, EXACT_LEDGER_SCALE } from "../ledger/exact-ledger-precision.js";
import {
  renderStatementCsv,
  STATEMENT_KIND,
  STATEMENT_MAX_LINES,
  statementContentHash,
  statementHash,
  statementPeriod,
  validateStatement,
  type WalletStatementSnapshot,
} from "./wallet-statement-policy.js";
import { PRIVATE_WALLET_ARCHIVE_REASONS } from "./wallet-statement-archive-policy.js";
import {
  resolveStatementCalendar,
  type CalendarPeriodRequest,
  type StatementCalendarContext,
} from "./wallet-statement-calendar.js";

export interface StatementRequest {
  periodStart: string;
  periodEnd: string;
  requestKey: string;
  calendar?: { expectedVersion: number; period: CalendarPeriodRequest };
}
@Injectable()
export class WalletStatementService {
  constructor(private readonly prisma: PrismaService) {}
  private async schema(database: Prisma.TransactionClient) {
    const rows = await database.$queryRaw<
      { available: boolean }[]
    >`SELECT to_regprocedure('public.protect_wallet_statement_snapshot()') IS NOT NULL
      AND to_regprocedure('public.validate_wallet_statement_decision()') IS NOT NULL AS available`;
    if (rows.length !== 1 || rows[0]?.available !== true)
      throw new ConflictException("Wallet statement migration required");
  }
  private intent(actor: string, walletId: string, input: StatementRequest) {
    const calendar: unknown = input.calendar;
    if (calendar !== undefined) {
      if (typeof calendar !== "object" || calendar === null || Array.isArray(calendar))
        throw new BadRequestException("Invalid calendar request");
      const value = calendar as Record<string, unknown>;
      if (
        typeof value.expectedVersion !== "number" ||
        !Number.isSafeInteger(value.expectedVersion) ||
        value.expectedVersion < 1 ||
        typeof value.period !== "object" ||
        value.period === null ||
        Array.isArray(value.period)
      )
        throw new BadRequestException("Invalid calendar request");
    }
    if (
      ![actor, walletId, input.requestKey].every(
        (value) =>
          typeof value === "string" &&
          /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value),
      )
    )
      throw new BadRequestException("Invalid statement identity");
    try {
      statementPeriod(input.periodStart, input.periodEnd);
    } catch {
      throw new BadRequestException(
        "Invalid statement UTC period; maximum synchronous interval is 366 days",
      );
    }
    const requestHash = statementHash({
      actor,
      walletId,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      version: 1,
      ...(input.calendar === undefined ? {} : { calendar: input.calendar }),
    });
    const reference = `fnd_${statementHash({ actor, requestKey: input.requestKey, kind: STATEMENT_KIND }).slice(0, 40)}`;
    return { requestHash, reference };
  }
  private async readWithClient(
    database: Prisma.TransactionClient,
    actor: string,
    reference: string,
  ) {
    if (!/^fnd_[a-f0-9]{40}$/.test(reference))
      throw new BadRequestException("Invalid statement reference");
    await this.schema(database);
    const document = await database.financialDocument.findFirst({
      where: {
        publicReference: reference,
        userId: actor,
        documentType: "WALLET_ACTIVITY_STATEMENT",
        status: "GENERATING",
        wallet: { ownerUserId: actor },
      },
      include: { versions: { where: { reason: { in: PRIVATE_WALLET_ARCHIVE_REASONS } }, take: 1 } },
    });
    if (document === null) throw new NotFoundException("Wallet statement not found");
    let snapshot: WalletStatementSnapshot;
    try {
      snapshot = validateStatement(document.sourceSnapshot, document.sourceSnapshotHash ?? "");
    } catch {
      throw new ConflictException("Wallet statement integrity check failed");
    }
    if (
      snapshot.userId !== actor ||
      snapshot.walletId !== document.walletId ||
      snapshot.countryCode !== document.countryCode ||
      snapshot.currencyCode !== document.currencyCode ||
      snapshot.periodStart !== document.periodStart?.toISOString() ||
      snapshot.periodEnd !== document.periodEnd?.toISOString()
    )
      throw new ConflictException("Wallet statement scope differs");
    return { document, snapshot };
  }
  private present(
    document: {
      id: string;
      publicReference: string;
      sourceSnapshotHash: string | null;
      versions?: { reason: string | null }[];
    },
    snapshot: WalletStatementSnapshot,
  ) {
    return {
      documentId: document.id,
      publicReference: document.publicReference,
      sourceSnapshotHash: document.sourceSnapshotHash,
      status: "GENERATING" as const,
      officiallyIssued: false,
      artifactArchived: (document.versions?.length ?? 0) > 0,
      ...snapshot,
    };
  }
  private async decide(
    database: Prisma.TransactionClient,
    actor: string,
    walletId: string,
    reference: string,
    requestHash: string,
    outcome: "CREATED" | "ABANDONED",
  ) {
    // Concurrent inserts serialize on the primary key; RepeatableRead retries a
    // losing snapshot rather than interpreting an invisible decision as absence.
    await database.walletStatementDecision.createMany({
      data: [{ publicReference: reference, userId: actor, walletId, requestHash, outcome }],
      skipDuplicates: true,
    });
    const decision = await database.walletStatementDecision.findUniqueOrThrow({
      where: { publicReference: reference },
    });
    if (
      decision.userId !== actor ||
      decision.walletId !== walletId ||
      decision.requestHash !== requestHash
    )
      throw new ConflictException("Statement key was used for another request");
    return decision.outcome;
  }
  /** Terminal only after commit. If creation won, return its confirmation instead. */
  async abandon(actor: string, walletId: string, input: StatementRequest) {
    const { requestHash, reference } = this.intent(actor, walletId, input);
    return withSerializationRetry(() =>
      this.prisma.$transaction(
        async (database) => {
          await this.schema(database);
          const wallet = await database.wallet.findFirst({
            where: { id: walletId, ownerUserId: actor },
          });
          if (wallet === null) throw new NotFoundException("Wallet not found");
          const previous = await database.financialDocument.findUnique({
            where: { publicReference: reference },
            select: { id: true },
          });
          if (previous !== null) {
            const { document, snapshot } = await this.readWithClient(database, actor, reference);
            if (snapshot.requestHash !== requestHash)
              throw new ConflictException("Statement key was used for another request");
            return { outcome: "CREATED" as const, statement: this.present(document, snapshot) };
          }
          const outcome = await this.decide(
            database,
            actor,
            walletId,
            reference,
            requestHash,
            "ABANDONED",
          );
          if (outcome !== "ABANDONED")
            throw new ConflictException("Statement decision requires reconciliation");
          return {
            outcome: "ABANDONED" as const,
            walletId,
            request: {
              periodStart: input.periodStart,
              periodEnd: input.periodEnd,
              requestKey: input.requestKey,
              ...(input.calendar === undefined ? {} : { calendar: input.calendar }),
            },
          };
        },
        { isolationLevel: "RepeatableRead", timeout: 15000 },
      ),
    );
  }
  async request(actor: string, walletId: string, input: StatementRequest) {
    const { requestHash, reference } = this.intent(actor, walletId, input);
    try {
      return await withSerializationRetry(() =>
        this.prisma.$transaction(
          async (database) => {
            await this.schema(database);
            const previous = await database.financialDocument.findUnique({
              where: { publicReference: reference },
              select: { id: true },
            });
            if (previous !== null) {
              const { document, snapshot } = await this.readWithClient(database, actor, reference);
              if (snapshot.requestHash !== requestHash)
                throw new ConflictException("Statement key was used for another request");
              return this.present(document, snapshot);
            }
            const presentationSchema = await database.$queryRaw<{ available: boolean }[]>`
              SELECT to_regprocedure('public.protect_refined_wallet_statement_model()') IS NOT NULL AS available`;
            if (presentationSchema.length !== 1 || presentationSchema[0]?.available !== true)
              throw new ConflictException("Refined export migration required");
            if (input.calendar !== undefined)
              await database.$queryRaw`SELECT id FROM wallets WHERE id=${walletId}::uuid AND owner_user_id=${actor}::uuid FOR SHARE`;
            const wallet = await database.wallet.findFirst({
              where: { id: walletId, ownerUserId: actor },
              include: { ledgerAccount: true },
            });
            if (wallet === null) throw new NotFoundException("Wallet not found");
            if (
              (await this.decide(database, actor, walletId, reference, requestHash, "CREATED")) !==
              "CREATED"
            )
              throw new ConflictException("Statement request was explicitly abandoned");
            let calendarPeriod: StatementCalendarContext | undefined;
            if (input.calendar !== undefined) {
              const model = await database.$queryRaw<
                { available: boolean }[]
              >`SELECT to_regprocedure('public.protect_calendar_wallet_statement_model()') IS NOT NULL AS available`;
              if (model[0]?.available !== true)
                throw new ConflictException("Calendar export migration required");
              if (input.calendar.expectedVersion !== wallet.statementTimeZoneVersion)
                throw new ConflictException(
                  "Account calendar policy changed; resolve the period again",
                );
              try {
                const resolved = resolveStatementCalendar(
                  input.calendar.period,
                  wallet.statementTimeZone,
                  wallet.statementTimeZoneVersion,
                );
                if (
                  resolved.periodStart !== input.periodStart ||
                  resolved.periodEnd !== input.periodEnd
                )
                  throw new Error("Calendar bounds differ");
                calendarPeriod = resolved.calendarPeriod;
              } catch {
                throw new BadRequestException(
                  "UTC bounds do not match the account calendar period",
                );
              }
            }
            if (
              wallet.ledgerAccount.currencyCode !== wallet.currencyCode ||
              wallet.ledgerAccount.countryCode !== wallet.countryCode ||
              wallet.ledgerAccount.environment !== wallet.environment
            )
              throw new ConflictException("Wallet accounting context differs");
            const capturedAt = new Date(),
              { start, end } = statementPeriod(input.periodStart, input.periodEnd, capturedAt);
            const posting = {
              status: "POSTED" as const,
              postedAt: { lte: capturedAt },
              currencyCode: wallet.currencyCode,
              countryCode: wallet.countryCode,
              environment: wallet.environment,
            };
            const where = {
              accountId: wallet.ledgerAccountId,
              status: "POSTED" as const,
              currencyCode: wallet.currencyCode,
            };
            const aggregate = async (before: Date) => {
              const sums = await database.ledgerEntry.groupBy({
                by: ["direction"],
                where: { ...where, transaction: { ...posting, effectiveAt: { lt: before } } },
                _sum: { amount: true, fractionalAtoms: true },
              });
              return (
                exactLedgerAggregateAtoms(sums.find((row) => row.direction === "CREDIT")?._sum) -
                exactLedgerAggregateAtoms(sums.find((row) => row.direction === "DEBIT")?._sum)
              );
            };
            const opening = await aggregate(start);
            const entries = await database.ledgerEntry.findMany({
              where: {
                ...where,
                transaction: { ...posting, effectiveAt: { gte: start, lt: end } },
              },
              orderBy: [{ transaction: { effectiveAt: "asc" } }, { id: "asc" }],
              take: STATEMENT_MAX_LINES + 1,
              select: {
                id: true,
                direction: true,
                amount: true,
                fractionalAtoms: true,
                transaction: { select: { effectiveAt: true, postedAt: true } },
              },
            });
            if (entries.length > STATEMENT_MAX_LINES)
              throw new ConflictException(
                "Statement exceeds synchronous capacity; no partial document was created",
              );
            let balance = opening,
              credits = 0n,
              debits = 0n;
            const lines = entries.map((entry) => {
              if (entry.transaction.postedAt === null)
                throw new ConflictException("Posting date is missing");
              const atoms = entry.amount * EXACT_LEDGER_SCALE + BigInt(entry.fractionalAtoms);
              if (entry.direction === "CREDIT") {
                credits += atoms;
                balance += atoms;
              } else {
                debits += atoms;
                balance -= atoms;
              }
              return {
                entryId: entry.id,
                direction: entry.direction,
                amountAtoms: atoms.toString(),
                balanceAtoms: balance.toString(),
                effectiveAt: entry.transaction.effectiveAt.toISOString(),
                postedAt: entry.transaction.postedAt.toISOString(),
              };
            });
            if (balance !== (await aggregate(end)))
              throw new ConflictException("Statement closing balance differs");
            const snapshot: WalletStatementSnapshot = {
              kind: STATEMENT_KIND,
              version: 1,
              templateVersion: calendarPeriod === undefined ? "wallet-csv-v1" : "wallet-csv-v2",
              pdfPresentation: WALLET_REFINED_PDF_TEMPLATE,
              requestHash,
              userId: actor,
              walletId,
              countryCode: wallet.countryCode,
              currencyCode: wallet.currencyCode,
              environment: wallet.environment,
              currencyDigits:
                new Intl.NumberFormat("en", {
                  style: "currency",
                  currency: wallet.currencyCode,
                }).resolvedOptions().maximumFractionDigits ?? 2,
              periodStart: input.periodStart,
              periodEnd: input.periodEnd,
              capturedAt: capturedAt.toISOString(),
              openingAtoms: opening.toString(),
              closingAtoms: balance.toString(),
              creditAtoms: credits.toString(),
              debitAtoms: debits.toString(),
              lines,
              ...(calendarPeriod === undefined ? {} : { calendarPeriod }),
            };
            const hash = statementHash(snapshot);
            validateStatement(snapshot, hash);
            const document = await database.financialDocument.create({
              data: {
                publicReference: reference,
                userId: actor,
                walletId,
                documentType: "WALLET_ACTIVITY_STATEMENT",
                status: "GENERATING",
                countryCode: wallet.countryCode,
                currencyCode: wallet.currencyCode,
                periodStart: start,
                periodEnd: end,
                sourceSnapshot: JSON.parse(JSON.stringify(snapshot)) as Prisma.InputJsonObject,
                sourceSnapshotHash: hash,
              },
            });
            await database.financialDocumentAudit.create({
              data: {
                documentId: document.id,
                actorUserId: actor,
                action: "wallet_statement.snapshot_created",
                details: { sourceSnapshotHash: hash, lineCount: lines.length },
              },
            });
            return this.present(document, snapshot);
          },
          { isolationLevel: "RepeatableRead", timeout: 15000 },
        ),
      );
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        const result = await this.read(actor, reference);
        if (result.requestHash !== requestHash)
          throw new ConflictException("Statement key was used for another request");
        return result;
      }
      throw error;
    }
  }
  async read(actor: string, reference: string) {
    return this.prisma.$transaction(
      async (database) => {
        const { document, snapshot } = await this.readWithClient(database, actor, reference);
        await database.financialDocumentAudit.create({
          data: {
            documentId: document.id,
            actorUserId: actor,
            action: "wallet_statement.viewed",
            details: { sourceSnapshotHash: document.sourceSnapshotHash },
          },
        });
        return this.present(document, snapshot);
      },
      { isolationLevel: "RepeatableRead" },
    );
  }
  async csv(actor: string, reference: string) {
    return this.download(actor, reference, "csv");
  }
  privateArchiveSource(actor: string, reference: string, database?: Prisma.TransactionClient) {
    return database === undefined
      ? this.prisma.$transaction((client) => this.readWithClient(client, actor, reference))
      : this.readWithClient(database, actor, reference);
  }
  async pdf(actor: string, reference: string) {
    return this.download(actor, reference, "pdf");
  }
  private download(
    actor: string,
    reference: string,
    format: "csv",
  ): Promise<{ bytes: Buffer; fileName: string }>;
  private download(
    actor: string,
    reference: string,
    format: "pdf",
  ): Promise<{ bytes: Buffer; fileName: string } | null>;
  private async download(actor: string, reference: string, format: "csv" | "pdf") {
    return this.prisma.$transaction(
      async (database) => {
        let { document, snapshot } = await this.readWithClient(database, actor, reference);
        if (format === "pdf") {
          // Serialize the transient-v1 choice with archive finalization and revocation.
          // This transaction uses READ COMMITTED so the reread sees a concurrent commit.
          await database.$queryRaw`SELECT id FROM financial_documents WHERE id=${document.id}::uuid FOR UPDATE`;
          ({ document, snapshot } = await this.readWithClient(database, actor, reference));
          if (document.versions.length > 0) return null;
        }
        const bytes =
          format === "csv"
            ? renderStatementCsv(snapshot, reference)
            : await (
                snapshot.pdfPresentation === WALLET_REFINED_PDF_TEMPLATE
                  ? renderRefinedWalletStatementPdf
                  : snapshot.pdfPresentation !== undefined
                    ? renderPortraitWalletStatementPdf
                    : snapshot.templateVersion === "wallet-csv-v2"
                      ? renderCalendarWalletStatementPdf
                      : renderWalletStatementPdf
              )(snapshot, document.sourceSnapshotHash ?? "", reference);
        await database.financialDocumentAudit.create({
          data: {
            documentId: document.id,
            actorUserId: actor,
            action: `wallet_statement.${format}_downloaded`,
            details: {
              sourceSnapshotHash: document.sourceSnapshotHash,
              contentHash: statementContentHash(bytes),
              byteSize: bytes.length,
              templateVersion:
                format === "pdf"
                  ? snapshot.pdfPresentation === WALLET_REFINED_PDF_TEMPLATE
                    ? WALLET_REFINED_PDF_TEMPLATE
                    : snapshot.pdfPresentation !== undefined
                      ? WALLET_PORTRAIT_PDF_TEMPLATE
                      : snapshot.templateVersion === "wallet-csv-v2"
                        ? WALLET_CALENDAR_PDF_TEMPLATE
                        : WALLET_PDF_TEMPLATE
                  : snapshot.templateVersion,
            },
          },
        });
        return { bytes, fileName: `mansa-wallet-${reference}.${format}` };
      },
      { isolationLevel: format === "pdf" ? "ReadCommitted" : "RepeatableRead", timeout: 15000 },
    );
  }
}
