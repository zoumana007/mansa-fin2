import { ConflictException, Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import type { CapabilityDecision } from "../capability/capability-decision.js";
import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { BUDGET_EXPORT_MAX_TRANSACTIONS, renderBudgetCsv } from "./budget-csv.js";
import { BUDGET_PDF_TEMPLATE, renderBudgetPdf } from "./budget-pdf.js";
import { calculateBudgetForecast } from "./budget-forecast.js";
import { compareBudgetPeriods } from "./budget-comparison.js";
import {
  budgetHistoryActions,
  budgetHistoryState,
  type BudgetHistoryAction,
} from "./budget-history.js";
import { NotificationService } from "../notification/notification.service.js";
import {
  EXACT_LEDGER_SCALE,
  decodeExactLedgerMagnitude,
  exactLedgerAmountFromAtoms,
  wholeLedgerUnitsFromAtoms,
} from "../ledger/exact-ledger-precision.js";

const normalizeBudgetCategory = (value: string) =>
  value.normalize("NFC").trim().toLocaleLowerCase("fr-FR");
const budgetSourceIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function budgetTimeWindow(periodStart: Date, periodEnd: Date) {
  // API/Prisma Dates have millisecond precision; Ledger timestamps have six
  // fractional digits. Include the complete last represented millisecond,
  // consistently with the final Date-based eligibility check below.
  const next = new Date(periodEnd.getTime() + 1);
  if (!Number.isFinite(next.getTime())) throw new ConflictException("Invalid budget period");
  return { gte: periodStart, lt: next };
}
function postedMerchantPaymentFrom(walletId: string) {
  return {
    payerWalletId: walletId,
    status: "COMPLETED" as const,
    ledgerTransaction: {
      status: "POSTED" as const,
      entries: {
        some: {
          status: "POSTED" as const,
          direction: "DEBIT" as const,
          account: { wallet: { id: walletId } },
        },
      },
    },
  };
}
function budgetEntryAtoms(entry: { amount: bigint; fractionalAtoms?: number }): bigint {
  const fractionalAtoms = entry.fractionalAtoms ?? 0;
  const magnitude = decodeExactLedgerMagnitude({
    amount: entry.amount.toString(),
    fractionalAtoms,
  });
  if (magnitude.numerator === "0") throw new ConflictException("Invalid zero Ledger debit");
  return entry.amount * EXACT_LEDGER_SCALE + BigInt(fractionalAtoms);
}

const budgetPublicSelection = {
  id: true,
  walletId: true,
  title: true,
  scope: true,
  scopeValue: true,
  currencyCode: true,
  limitAmount: true,
  periodStart: true,
  periodEnd: true,
  status: true,
} as const;
const budgetSettingsSelection = {
  id: true,
  title: true,
  limitAmount: true,
  currencyCode: true,
  status: true,
  settingsRevision: true,
  alertRevision: true,
  periodStart: true,
  periodEnd: true,
  walletId: true,
  scope: true,
  scopeValue: true,
} as const;
interface BudgetUsageInput {
  id: string;
  ownerUserId: string;
  walletId: string | null;
  scope: "CATEGORY" | "PERIOD" | "MERCHANT" | "CARD" | "PROJECT" | "GROUP" | "COUNTRY";
  scopeValue: string | null;
  currencyCode: string;
  limitAmount: bigint;
  periodStart: Date;
  periodEnd: Date;
  status: "ACTIVE" | "PAUSED" | "ARCHIVED";
}

export function budgetAlertThreshold(
  spentAmount: bigint,
  limitAmount: bigint,
  preferences = { thresholds: [50, 75, 90, 100], exceeded: true },
): string | null {
  if (spentAmount > limitAmount && preferences.exceeded) return "EXCEEDED";
  for (const threshold of preferences.thresholds.toSorted((a, b) => b - a))
    if (spentAmount * 100n >= limitAmount * BigInt(threshold)) return String(threshold);
  return null;
}

@Injectable()
export class BudgetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capabilities: CapabilityDecisionService,
    private readonly notifications?: NotificationService,
  ) {}
  async merchants(userId: string, walletId: string, after?: string) {
    if (after !== undefined && (typeof after !== "string" || !budgetSourceIdPattern.test(after)))
      throw new ConflictException("Budget merchant cursor is invalid");
    await this.guard(userId, false);
    const wallet = await this.prisma.wallet.findFirst({
      where: { id: walletId, ownerUserId: userId, status: "ACTIVE" },
      select: { id: true },
    });
    if (wallet === null) throw new ConflictException("Budget wallet is not available");
    const rows = await this.prisma.merchantProfile.findMany({
      where: {
        ...(after === undefined ? {} : { id: { gt: after } }),
        settlementWallet: {
          incomingPayments: {
            some: postedMerchantPaymentFrom(wallet.id),
          },
        },
      },
      select: { id: true, tradeName: true },
      orderBy: { id: "asc" },
      take: 101,
    });
    const items = rows.slice(0, 100).map((row) => ({ id: row.id, name: row.tradeName }));
    return {
      walletId: wallet.id,
      items,
      nextCursor: rows.length > 100 ? (items.at(-1)?.id ?? null) : null,
    };
  }
  async list(userId: string) {
    await this.guard(userId, false);
    return this.prisma.clientBudget.findMany({
      where: { ownerUserId: userId },
      orderBy: { createdAt: "desc" },
      select: budgetPublicSelection,
    });
  }
  async access(userId: string) {
    const decision = await this.guard(userId, false);
    return {
      canCreate: this.permitsOperation(decision, "NEW"),
      canService: this.permitsOperation(decision, "SERVICE"),
    };
  }
  async history(userId: string, budgetId: string, after?: string) {
    if (after !== undefined && !budgetSourceIdPattern.test(after))
      throw new ConflictException("Invalid budget history cursor");
    await this.guard(userId, false);
    return this.prisma.$transaction(
      async (database) => {
        await database.$executeRaw`SET TRANSACTION READ ONLY`;
        const budget = await database.clientBudget.findFirst({
          where: { id: budgetId, ownerUserId: userId },
          select: { id: true, currencyCode: true },
        });
        if (budget === null) throw new ConflictException("Budget is not available");
        const where = {
          targetType: "client_budget",
          targetId: budgetId,
          action: { in: [...budgetHistoryActions] },
        };
        const cursor =
          after === undefined
            ? null
            : await database.accessAudit.findFirst({
                where: { ...where, id: after },
                select: { id: true },
              });
        if (after !== undefined && cursor === null)
          throw new ConflictException("Budget history cursor is not available");
        const rows = await database.accessAudit.findMany({
          where,
          ...(cursor === null ? {} : { cursor: { id: cursor.id }, skip: 1 }),
          select: { id: true, action: true, createdAt: true, previousValue: true, newValue: true },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 51,
        });
        const items = rows.slice(0, 50).map((row) => ({
          id: row.id,
          action: row.action as BudgetHistoryAction,
          occurredAt: row.createdAt.toISOString(),
          previous: budgetHistoryState(row.previousValue),
          current: budgetHistoryState(row.newValue),
        }));
        return {
          budgetId: budget.id,
          currencyCode: budget.currencyCode,
          calculatedAt: new Date().toISOString(),
          items,
          nextCursor: rows.length > 50 ? (items.at(-1)?.id ?? null) : null,
        };
      },
      { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 15000 },
    );
  }
  async csv(userId: string, budgetId: string) {
    return this.exportReport(userId, budgetId, "CSV");
  }
  async pdf(userId: string, budgetId: string) {
    return this.exportReport(userId, budgetId, "PDF");
  }
  private async exportReport(userId: string, budgetId: string, format: "CSV" | "PDF") {
    await this.guard(userId, false);
    const projectDecision = await this.capabilities.evaluateForClient(userId, "projects");
    return this.prisma.$transaction(
      async (database) => {
        await this.requireAuditProtection(database);
        const budget = await database.clientBudget.findFirst({
          where: { id: budgetId, ownerUserId: userId },
          select: { ...budgetPublicSelection, settingsRevision: true },
        });
        if (
          !budget?.walletId ||
          !["CATEGORY", "PERIOD", "MERCHANT", "GROUP", "PROJECT"].includes(budget.scope)
        )
          throw new ConflictException("Budget export source is not available");
        if (budget.scope === "PROJECT" && !this.permitsOperation(projectDecision, false))
          throw new ConflictException("Budget project capability is not available");
        const wallet = await database.wallet.findFirst({
          where: { id: budget.walletId, ownerUserId: userId, currencyCode: budget.currencyCode },
          select: { id: true, environment: true },
        });
        if (wallet === null) throw new ConflictException("Budget wallet is not available");
        await this.validateScopeSource(
          database,
          userId,
          wallet,
          budget.currencyCode,
          budget.scope,
          budget.scopeValue,
        );
        const transactions = await database.ledgerTransaction.findMany({
          where: this.projectTransactionWhere(userId, { ...budget, walletId: wallet.id }),
          orderBy: [{ effectiveAt: "desc" }, { id: "desc" }],
          take: BUDGET_EXPORT_MAX_TRANSACTIONS + 1,
          select: { id: true, effectiveAt: true, description: true },
        });
        if (transactions.length > BUDGET_EXPORT_MAX_TRANSACTIONS)
          throw new ConflictException(
            "Budget export exceeds its transaction limit; choose a shorter budget period",
          );
        const amounts = new Map<string, bigint>();
        const usage = await this.usageInSnapshot(userId, database, [budgetId], {
          transactionIds: transactions.map((item) => item.id),
          includeArchived: true,
          record: (id, atoms) => {
            amounts.set(id, (amounts.get(id) ?? 0n) + atoms);
          },
        });
        if (usage.length !== 1)
          throw new ConflictException("Budget export source is not available");
        const items = transactions.flatMap((item) => {
          const atoms = amounts.get(item.id) ?? 0n;
          return atoms > 0n
            ? [
                {
                  transactionId: item.id,
                  effectiveAt: item.effectiveAt.toISOString(),
                  description: item.description,
                  atoms: atoms.toString(),
                },
              ]
            : [];
        });
        const snapshot = {
          budgetId,
          title: budget.title,
          currencyCode: budget.currencyCode,
          scope: budget.scope,
          periodStart: budget.periodStart.toISOString(),
          periodEnd: budget.periodEnd.toISOString(),
          calculatedAt: new Date().toISOString(),
          limitAmount: budget.limitAmount.toString(),
          spentAtoms: items.reduce((sum, item) => sum + BigInt(item.atoms), 0n).toString(),
          items,
        };
        const bytes =
          format === "CSV" ? renderBudgetCsv(snapshot) : await renderBudgetPdf(snapshot);
        await database.accessAudit.create({
          data: {
            actorUserId: userId,
            action: "budget.exported",
            targetType: "client_budget",
            targetId: budgetId,
            newValue: {
              format,
              version: 1,
              ...(format === "PDF" ? { templateVersion: BUDGET_PDF_TEMPLATE } : {}),
              settingsRevision: budget.settingsRevision,
              periodStart: snapshot.periodStart,
              periodEnd: snapshot.periodEnd,
              calculatedAt: snapshot.calculatedAt,
              transactionCount: items.length,
              sha256: createHash("sha256").update(bytes).digest("hex"),
            },
          },
        });
        return { bytes, fileName: `mansa-budget-${budgetId}.${format.toLowerCase()}` };
      },
      { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 15000 },
    );
  }
  async groups(userId: string, walletId: string, after?: string) {
    if (after !== undefined && (typeof after !== "string" || !budgetSourceIdPattern.test(after)))
      throw new ConflictException("Budget group cursor is invalid");
    await this.guard(userId, false);
    const wallet = await this.prisma.wallet.findFirst({
      where: { id: walletId, ownerUserId: userId, status: "ACTIVE" },
      select: { id: true, environment: true },
    });
    if (wallet === null) throw new ConflictException("Budget wallet is not available");
    const rows = await this.prisma.expenseGroup.findMany({
      where: {
        ...(after === undefined ? {} : { id: { gt: after } }),
        environment: wallet.environment,
        memberships: { some: { userId } },
      },
      select: { id: true, name: true },
      orderBy: { id: "asc" },
      take: 101,
    });
    const items = rows.slice(0, 100).map((row) => ({ id: row.id, name: row.name }));
    return {
      walletId: wallet.id,
      items,
      nextCursor: rows.length > 100 ? (items.at(-1)?.id ?? null) : null,
    };
  }
  private async validateScopeSource(
    database: Pick<Prisma.TransactionClient, "clientProject" | "expenseGroup" | "merchantProfile">,
    userId: string,
    wallet: { id: string; environment: string },
    currencyCode: string,
    scope: string,
    scopeValue: string | null,
  ) {
    if (
      scope === "PROJECT" &&
      (await database.clientProject.findFirst({
        where: { id: scopeValue ?? "", ownerUserId: userId, currencyCode },
        select: { id: true },
      })) === null
    )
      throw new ConflictException("Budget project is not available");
    if (
      scope === "GROUP" &&
      (await database.expenseGroup.findFirst({
        where: {
          id: scopeValue ?? "",
          environment: wallet.environment,
          memberships: { some: { userId } },
        },
        select: { id: true },
      })) === null
    )
      throw new ConflictException("Budget group is not available");
    if (
      scope === "MERCHANT" &&
      (await database.merchantProfile.findFirst({
        where: {
          id: scopeValue ?? "",
          settlementWallet: { incomingPayments: { some: postedMerchantPaymentFrom(wallet.id) } },
        },
        select: { id: true },
      })) === null
    )
      throw new ConflictException("Budget merchant is not available");
  }
  async create(
    userId: string,
    input: {
      title: string;
      scope: "CATEGORY" | "PERIOD" | "MERCHANT" | "CARD" | "PROJECT" | "GROUP" | "COUNTRY";
      scopeValue?: string;
      walletId: string;
      currencyCode: string;
      limitAmount: string;
      periodStart: string;
      periodEnd: string;
      countryCode?: string;
      idempotencyKey?: string;
    },
  ) {
    void input.countryCode;
    const start = new Date(input.periodStart);
    const end = new Date(input.periodEnd);
    const normalizedScope = input.scopeValue?.trim();
    const scopeValue =
      normalizedScope === undefined || normalizedScope === "" ? null : normalizedScope;
    if (
      !/^[1-9]\d{0,18}$/.test(input.limitAmount) ||
      BigInt(input.limitAmount) > 9223372036854775807n ||
      (input.idempotencyKey !== undefined &&
        (typeof input.idempotencyKey !== "string" ||
          input.idempotencyKey.length < 8 ||
          input.idempotencyKey.length > 100)) ||
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start ||
      (input.scope === "CATEGORY" && (input.scopeValue?.trim() ?? "") === "")
    )
      throw new ConflictException("Budget inputs are invalid");
    const requestHash = createHash("sha256")
      .update(
        JSON.stringify([
          input.walletId,
          input.title.trim(),
          input.scope,
          scopeValue,
          input.currencyCode,
          input.limitAmount,
          start.toISOString(),
          end.toISOString(),
        ]),
      )
      .digest("hex");
    const replay = async () => {
      if (input.idempotencyKey === undefined) return null;
      const existing = await this.prisma.clientBudget.findUnique({
        where: {
          ownerUserId_idempotencyKey: { ownerUserId: userId, idempotencyKey: input.idempotencyKey },
        },
        select: { ...budgetPublicSelection, requestHash: true, settingsRevision: true },
      });
      if (existing === null) return null;
      if (existing.requestHash !== requestHash)
        throw new ConflictException("Idempotency key was already used with another budget request");
      const { requestHash: _hash, settingsRevision, ...publicBudget } = existing;
      void _hash;
      // A creation retry confirms its original hash-bound intent, not a later
      // edited name/limit. Normal reads still expose the current settings.
      return settingsRevision > 0
        ? {
            ...publicBudget,
            title: input.title.trim(),
            limitAmount: BigInt(input.limitAmount),
            periodStart: start,
            periodEnd: end,
            scope: input.scope,
            scopeValue,
          }
        : publicBudget;
    };
    const existing = await replay();
    if (existing !== null) return existing;
    if (
      ["MERCHANT", "GROUP", "PROJECT"].includes(input.scope) &&
      !budgetSourceIdPattern.test(scopeValue ?? "")
    )
      throw new ConflictException("Budget inputs are invalid");
    await this.guard(userId, "NEW");
    const wallet = await this.prisma.wallet.findFirst({
      where: { id: input.walletId, ownerUserId: userId, status: "ACTIVE" },
      select: { id: true, currencyCode: true, environment: true },
    });
    if (wallet?.currencyCode !== input.currencyCode)
      throw new ConflictException("Budget wallet is not available");
    if (input.scope === "PROJECT") await this.guardProjectAccess(userId, "NEW");
    await this.validateScopeSource(
      this.prisma,
      userId,
      wallet,
      input.currencyCode,
      input.scope,
      scopeValue,
    );
    try {
      return await this.prisma.$transaction(
        async (database) => {
          await this.requireAuditProtection(database);
          const created = await database.clientBudget.create({
            select: budgetPublicSelection,
            data: {
              ownerUserId: userId,
              walletId: wallet.id,
              title: input.title.trim(),
              scope: input.scope,
              scopeValue,
              currencyCode: input.currencyCode,
              limitAmount: BigInt(input.limitAmount),
              periodStart: start,
              periodEnd: end,
              ...(input.idempotencyKey === undefined
                ? {}
                : { idempotencyKey: input.idempotencyKey, requestHash }),
            },
          });
          await database.accessAudit.create({
            data: {
              actorUserId: userId,
              action: "budget.created",
              targetType: "client_budget",
              targetId: created.id,
              newValue: {
                status: created.status,
                scope: input.scope,
                currencyCode: input.currencyCode,
                limitAmount: input.limitAmount,
                periodStart: start.toISOString(),
                periodEnd: end.toISOString(),
              },
            },
          });
          return created;
        },
        { maxWait: 5_000, timeout: 15_000 },
      );
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      ) {
        const committed = await replay();
        if (committed !== null) return committed;
      }
      throw error;
    }
  }
  async updateStatus(userId: string, budgetId: string, status: "ACTIVE" | "PAUSED" | "ARCHIVED") {
    if (!["ACTIVE", "PAUSED", "ARCHIVED"].includes(status))
      throw new ConflictException("Budget status is invalid");
    const budget = await this.prisma.clientBudget.findFirst({
      where: { id: budgetId, ownerUserId: userId },
      select: budgetPublicSelection,
    });
    if (budget === null) throw new ConflictException("Budget status cannot transition");
    await this.guard(userId, false);
    // A retry verifies the current state without touching updatedAt or replay metadata.
    if (budget.status === status) return budget;
    if (budget.status === "ARCHIVED")
      throw new ConflictException("Budget status cannot transition");
    await this.guard(userId, "SERVICE");
    return this.prisma.$transaction(
      async (database) => {
        await this.requireAuditProtection(database);
        const changed = await database.clientBudget.updateMany({
          where: { id: budget.id, ownerUserId: userId, status: budget.status },
          data: { status },
        });
        const current = await database.clientBudget.findFirst({
          where: { id: budgetId, ownerUserId: userId },
          select: budgetPublicSelection,
        });
        if (current?.status !== status)
          throw new ConflictException("Budget changed concurrently; refresh before retrying");
        if (changed.count === 1)
          await database.accessAudit.create({
            data: {
              actorUserId: userId,
              action: "budget.status.changed",
              targetType: "client_budget",
              targetId: budget.id,
              previousValue: { status: budget.status },
              newValue: { status },
            },
          });
        return current;
      },
      { maxWait: 5_000, timeout: 15_000 },
    );
  }
  private async requireAuditProtection(database: Prisma.TransactionClient) {
    const rows = await database.$queryRaw<{ ready: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM pg_trigger t
        JOIN pg_class c ON c.oid = t.tgrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_proc p ON p.oid = t.tgfoid
        WHERE n.nspname = current_schema() AND c.relname = 'access_audit'
          AND t.tgname = 'client_budget_access_audit_immutable'
          AND p.proname = 'preserve_client_budget_access_audit'
          AND NOT t.tgisinternal AND t.tgenabled IN ('O', 'A') AND t.tgtype = 27
      ) AS ready
    `;
    if (rows[0]?.ready !== true)
      throw new ConflictException("Budget audit protection is not available");
  }
  private async guardProjectAccess(userId: string, operation: "NEW" | "SERVICE" | false = false) {
    const decision = await this.capabilities.evaluateForClient(userId, "projects");
    if (!this.permitsOperation(decision, operation))
      throw new ConflictException("Budget project capability is not available");
    return decision;
  }
  async projects(userId: string, walletId: string, after?: string) {
    if (after !== undefined && !budgetSourceIdPattern.test(after))
      throw new ConflictException("Invalid project cursor");
    await this.guard(userId, false);
    await this.guardProjectAccess(userId);
    const wallet = await this.prisma.wallet.findFirst({
      where: { id: walletId, ownerUserId: userId, status: "ACTIVE" },
      select: { id: true, currencyCode: true },
    });
    if (wallet === null) throw new ConflictException("Budget wallet is not available");
    const rows = await this.prisma.clientProject.findMany({
      where: {
        ownerUserId: userId,
        currencyCode: wallet.currencyCode,
        ...(after === undefined ? {} : { id: { gt: after } }),
      },
      select: { id: true, title: true },
      orderBy: { id: "asc" },
      take: 101,
    });
    const items = rows.slice(0, 100).map((row) => ({ id: row.id, name: row.title }));
    return { walletId, items, nextCursor: rows.length > 100 ? (items.at(-1)?.id ?? null) : null };
  }
  private async ownedProjectBudget(
    database: Prisma.TransactionClient,
    userId: string,
    budgetId: string,
  ) {
    const budget = await database.clientBudget.findFirst({
      where: { id: budgetId, ownerUserId: userId },
      select: budgetPublicSelection,
    });
    if (
      budget?.scope !== "PROJECT" ||
      budget.walletId === null ||
      !budgetSourceIdPattern.test(budget.scopeValue ?? "")
    )
      throw new ConflictException("Project budget is not available");
    const [wallet, project] = await Promise.all([
      database.wallet.findFirst({
        where: { id: budget.walletId, ownerUserId: userId, currencyCode: budget.currencyCode },
        select: { id: true },
      }),
      database.clientProject.findFirst({
        where: {
          id: budget.scopeValue ?? "",
          ownerUserId: userId,
          currencyCode: budget.currencyCode,
        },
        select: { id: true },
      }),
    ]);
    if (wallet === null || project === null)
      throw new ConflictException("Project budget is not available");
    return { ...budget, walletId: wallet.id };
  }
  private projectDebitWhere(userId: string, budget: { walletId: string; currencyCode: string }) {
    return {
      status: "POSTED" as const,
      direction: "DEBIT" as const,
      currencyCode: budget.currencyCode,
      account: { wallet: { id: budget.walletId, ownerUserId: userId } },
    };
  }
  private projectTransactionWhere(
    userId: string,
    budget: { walletId: string; currencyCode: string; periodStart: Date; periodEnd: Date },
  ) {
    return {
      status: "POSTED" as const,
      currencyCode: budget.currencyCode,
      effectiveAt: budgetTimeWindow(budget.periodStart, budget.periodEnd),
      entries: { some: this.projectDebitWhere(userId, budget) },
    };
  }
  async projectTransactions(userId: string, budgetId: string, after?: string) {
    if (after !== undefined && !budgetSourceIdPattern.test(after))
      throw new ConflictException("Invalid transaction cursor");
    const budgetDecision = await this.guard(userId, false);
    const projectDecision = await this.guardProjectAccess(userId);
    return this.prisma.$transaction(
      async (database) => {
        await database.$executeRaw`SET TRANSACTION READ ONLY`;
        const budget = await this.ownedProjectBudget(database, userId, budgetId);
        const where = this.projectTransactionWhere(userId, budget);
        const cursor =
          after === undefined
            ? null
            : await database.ledgerTransaction.findFirst({
                where: { ...where, id: after },
                select: { id: true },
              });
        if (after !== undefined && cursor === null)
          throw new ConflictException("Transaction cursor is not available");
        const rows = await database.ledgerTransaction.findMany({
          where,
          // Keep the exact database timestamp in Prisma's ordered cursor
          // subquery. A JS Date would discard Ledger microseconds and skip rows.
          ...(cursor === null ? {} : { cursor: { id: cursor.id }, skip: 1 }),
          select: {
            id: true,
            description: true,
            effectiveAt: true,
            entries: {
              where: this.projectDebitWhere(userId, budget),
              select: { amount: true, fractionalAtoms: true },
            },
            budgetTransactionLinks: { where: { budgetId: budget.id }, select: { id: true } },
          },
          orderBy: [{ effectiveAt: "desc" }, { id: "desc" }],
          take: 51,
        });
        const items = rows.slice(0, 50).map((row) => {
          const atoms = row.entries.reduce((sum, entry) => sum + budgetEntryAtoms(entry), 0n);
          if (atoms <= 0n) throw new ConflictException("Invalid project transaction debit");
          return {
            transactionId: row.id,
            description: row.description,
            effectiveAt: row.effectiveAt.toISOString(),
            amount: wholeLedgerUnitsFromAtoms(atoms).toString(),
            exactAmount: exactLedgerAmountFromAtoms(atoms),
            selected: row.budgetTransactionLinks.length > 0,
          };
        });
        return {
          budgetId: budget.id,
          walletId: budget.walletId,
          currencyCode: budget.currencyCode,
          editable:
            budget.status !== "ARCHIVED" &&
            ((this.permitsOperation(budgetDecision, "NEW") &&
              this.permitsOperation(projectDecision, "NEW")) ||
              (this.permitsOperation(budgetDecision, "SERVICE") &&
                this.permitsOperation(projectDecision, "SERVICE"))),
          canAttach:
            budget.status !== "ARCHIVED" &&
            this.permitsOperation(budgetDecision, "NEW") &&
            this.permitsOperation(projectDecision, "NEW"),
          canDetach:
            budget.status !== "ARCHIVED" &&
            this.permitsOperation(budgetDecision, "SERVICE") &&
            this.permitsOperation(projectDecision, "SERVICE"),
          items,
          nextCursor: rows.length > 50 ? (items.at(-1)?.transactionId ?? null) : null,
        };
      },
      { isolationLevel: "RepeatableRead", maxWait: 5_000, timeout: 15_000 },
    );
  }
  async setProjectTransaction(
    userId: string,
    budgetId: string,
    transactionId: string,
    selected: boolean,
  ) {
    if (typeof selected !== "boolean")
      throw new ConflictException("Invalid project transaction selection");
    const budgetDecision = await this.guard(userId, false);
    const projectDecision = await this.guardProjectAccess(userId);
    return this.prisma.$transaction(
      async (database) => {
        await this.requireAuditProtection(database);
        const locked = await database.$queryRaw<
          { id: string }[]
        >`SELECT "id" FROM "client_budgets" WHERE "id" = ${budgetId}::uuid AND "owner_user_id" = ${userId}::uuid FOR UPDATE`;
        if (locked.length !== 1) throw new ConflictException("Project budget is not available");
        const budget = await this.ownedProjectBudget(database, userId, budgetId);
        if (budget.status === "ARCHIVED")
          throw new ConflictException("Archived project budget cannot be changed");
        const existing = await database.clientBudgetTransactionLink.findUnique({
          where: { budgetId_transactionId: { budgetId, transactionId } },
          select: { id: true },
        });
        if ((existing !== null) === selected) return { budgetId, transactionId, selected };
        const operation = selected ? "NEW" : "SERVICE";
        if (!this.permitsOperation(budgetDecision, operation))
          throw new ConflictException("Budget capability is not available");
        if (!this.permitsOperation(projectDecision, operation))
          throw new ConflictException("Budget project capability is not available");
        if (selected) {
          const transaction = await database.ledgerTransaction.findFirst({
            where: { ...this.projectTransactionWhere(userId, budget), id: transactionId },
            select: { id: true },
          });
          if (transaction === null)
            throw new ConflictException("Project transaction is not available");
          await database.clientBudgetTransactionLink.create({
            data: { budgetId, transactionId, linkedByUserId: userId },
          });
        } else {
          await database.clientBudgetTransactionLink.deleteMany({
            where: { budgetId, transactionId },
          });
        }
        await database.accessAudit.create({
          data: {
            actorUserId: userId,
            targetType: "client_budget",
            targetId: budgetId,
            action: selected ? "budget.transaction.linked" : "budget.transaction.unlinked",
            previousValue: { transactionId, selected: !selected },
            newValue: { transactionId, selected },
          },
        });
        return { budgetId, transactionId, selected };
      },
      { maxWait: 5_000, timeout: 15_000 },
    );
  }
  async usage(userId: string) {
    await this.guard(userId, false);
    return this.prisma.$transaction(
      async (database) => {
        await database.$executeRaw`SET TRANSACTION READ ONLY`;
        return this.usageInSnapshot(userId, database);
      },
      { isolationLevel: "RepeatableRead", maxWait: 5_000, timeout: 15_000 },
    );
  }
  /** A private descriptive estimate, intentionally separate from Ledger balances. */
  async forecast(userId: string, budgetId: string) {
    await this.guard(userId, false);
    return this.prisma.$transaction(
      async (database) => {
        await database.$executeRaw`SET TRANSACTION READ ONLY`;
        const budget = await database.clientBudget.findFirst({
          where: { id: budgetId, ownerUserId: userId, status: { not: "ARCHIVED" } },
          select: {
            id: true,
            currencyCode: true,
            periodStart: true,
            periodEnd: true,
            limitAmount: true,
          },
        });
        if (budget === null) throw new ConflictException("Budget forecast is not available");
        const usage = await this.usageInSnapshot(userId, database, [budget.id]);
        if (usage.length !== 1) throw new ConflictException("Budget forecast is not available");
        const item = usage[0];
        if (item === undefined) throw new ConflictException("Budget forecast is not available");
        const spentAtoms =
          item.exactSpentAmount === undefined
            ? BigInt(item.spentAmount) * EXACT_LEDGER_SCALE
            : (BigInt(item.exactSpentAmount.numerator) * EXACT_LEDGER_SCALE) /
              BigInt(item.exactSpentAmount.denominator);
        const calculatedAt = new Date();
        return {
          budgetId: budget.id,
          currencyCode: budget.currencyCode,
          calculatedAt: calculatedAt.toISOString(),
          historicalSpentAtoms: spentAtoms.toString(),
          ...calculateBudgetForecast({
            periodStart: budget.periodStart,
            periodEnd: budget.periodEnd,
            calculatedAt,
            spentAtoms,
            limitAtoms: budget.limitAmount * EXACT_LEDGER_SCALE,
          }),
        };
      },
      { isolationLevel: "RepeatableRead", maxWait: 5_000, timeout: 15_000 },
    );
  }
  async comparison(userId: string, budgetId: string) {
    await this.guard(userId, false);
    return this.prisma.$transaction(
      async (database) => {
        await database.$executeRaw`SET TRANSACTION READ ONLY`;
        const budget = await database.clientBudget.findFirst({
          where: { id: budgetId, ownerUserId: userId, status: { not: "ARCHIVED" } },
        });
        if (budget === null) throw new ConflictException("Budget comparison is not available");
        const span = budget.periodEnd.getTime() - budget.periodStart.getTime() + 1;
        const previousEnd = new Date(budget.periodStart.getTime() - 1);
        const previousStart = new Date(previousEnd.getTime() - span + 1);
        if (!Number.isFinite(span) || span <= 0 || previousStart.getTime() < 0)
          throw new ConflictException("Budget period cannot be compared");
        const previous: BudgetUsageInput = {
          ...budget,
          periodStart: previousStart,
          periodEnd: previousEnd,
        };
        const [currentUsage, previousUsage] = await Promise.all([
          this.usageInSnapshot(userId, database, [budget.id]),
          this.usageInSnapshot(userId, database, undefined, undefined, [previous]),
        ]);
        const current = currentUsage.at(0);
        const prior = previousUsage.at(0);
        if (current === undefined || prior === undefined)
          throw new ConflictException("Budget comparison is not available");
        const atoms = (item: (typeof currentUsage)[number]) =>
          item.exactSpentAmount === undefined
            ? BigInt(item.spentAmount) * EXACT_LEDGER_SCALE
            : (BigInt(item.exactSpentAmount.numerator) * EXACT_LEDGER_SCALE) /
              BigInt(item.exactSpentAmount.denominator);
        return {
          budgetId: budget.id,
          currencyCode: budget.currencyCode,
          calculatedAt: new Date().toISOString(),
          currentPeriod: {
            start: budget.periodStart.toISOString(),
            end: budget.periodEnd.toISOString(),
            ...current,
          },
          previousPeriod: {
            start: previousStart.toISOString(),
            end: previousEnd.toISOString(),
            ...prior,
          },
          comparison: compareBudgetPeriods(atoms(current), atoms(prior)),
        };
      },
      { isolationLevel: "RepeatableRead", maxWait: 5_000, timeout: 15_000 },
    );
  }
  async expenseTransactions(userId: string, budgetId: string, after?: string, revision?: string) {
    if (
      (after !== undefined && !budgetSourceIdPattern.test(after)) ||
      (revision !== undefined &&
        (!/^(0|[1-9]\d{0,9})$/.test(revision) || Number(revision) > 2147483647)) ||
      (after !== undefined && revision === undefined)
    )
      throw new ConflictException("Invalid budget page");
    await this.guard(userId, false);
    const projectDecision = await this.capabilities.evaluateForClient(userId, "projects");
    return this.prisma.$transaction(
      async (database) => {
        await database.$executeRaw`SET TRANSACTION READ ONLY`;
        const budget = await database.clientBudget.findFirst({
          where: { id: budgetId, ownerUserId: userId },
          select: { ...budgetPublicSelection, settingsRevision: true },
        });
        if (!budget?.walletId) throw new ConflictException("Budget is not available");
        if (revision !== undefined && budget.settingsRevision !== Number(revision))
          throw new ConflictException("Budget changed; refresh before continuing");
        if (
          !(["PERIOD", "CATEGORY", "MERCHANT", "GROUP", "PROJECT"] as readonly string[]).includes(
            budget.scope,
          )
        )
          throw new ConflictException("Budget source is not available");
        if (budget.scope === "PROJECT" && !this.permitsOperation(projectDecision, false))
          throw new ConflictException("Budget project capability is not available");
        const wallet = await database.wallet.findFirst({
          where: { id: budget.walletId, ownerUserId: userId, currencyCode: budget.currencyCode },
          select: { id: true, environment: true },
        });
        if (wallet === null) throw new ConflictException("Budget wallet is not available");
        await this.validateScopeSource(
          database,
          userId,
          wallet,
          budget.currencyCode,
          budget.scope,
          budget.scopeValue,
        );
        const where = this.projectTransactionWhere(userId, { ...budget, walletId: wallet.id });
        const cursor =
          after === undefined
            ? null
            : await database.ledgerTransaction.findFirst({
                where: { ...where, id: after },
                select: { id: true },
              });
        if (after !== undefined && cursor === null)
          throw new ConflictException("Transaction cursor is not available");
        const rows = await database.ledgerTransaction.findMany({
          where,
          ...(cursor === null ? {} : { cursor: { id: cursor.id }, skip: 1 }),
          select: { id: true, description: true, effectiveAt: true },
          orderBy: [{ effectiveAt: "desc" }, { id: "desc" }],
          take: 51,
        });
        const scanned = rows.slice(0, 50);
        const amounts = new Map<string, bigint>();
        const result = await this.usageInSnapshot(userId, database, [budgetId], {
          transactionIds: scanned.map((row) => row.id),
          includeArchived: true,
          record: (id, atoms) => amounts.set(id, (amounts.get(id) ?? 0n) + atoms),
        });
        if (result.length !== 1) throw new ConflictException("Budget source is not available");
        return {
          budgetId,
          walletId: wallet.id,
          currencyCode: budget.currencyCode,
          scope: budget.scope,
          scopeValue: budget.scopeValue,
          periodStart: budget.periodStart.toISOString(),
          periodEnd: budget.periodEnd.toISOString(),
          revision: budget.settingsRevision,
          calculatedAt: new Date().toISOString(),
          scannedCount: scanned.length,
          items: scanned.flatMap((row) => {
            const atoms = amounts.get(row.id) ?? 0n;
            return atoms <= 0n
              ? []
              : [
                  {
                    transactionId: row.id,
                    description: row.description,
                    effectiveAt: row.effectiveAt.toISOString(),
                    amount: wholeLedgerUnitsFromAtoms(atoms).toString(),
                    exactAmount: exactLedgerAmountFromAtoms(atoms),
                  },
                ];
          }),
          nextCursor: rows.length > 50 ? (scanned.at(-1)?.id ?? null) : null,
        };
      },
      { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 15000 },
    );
  }
  private async usageInSnapshot(
    userId: string,
    database: Prisma.TransactionClient,
    budgetIds?: string[],
    details?: {
      transactionIds: string[];
      includeArchived: boolean;
      record: (id: string, atoms: bigint) => void;
    },
    suppliedBudgets?: BudgetUsageInput[],
  ) {
    const budgets: BudgetUsageInput[] =
      suppliedBudgets ??
      (await database.clientBudget.findMany({
        where: {
          ownerUserId: userId,
          ...(details?.includeArchived === true ? {} : { status: { not: "ARCHIVED" as const } }),
          ...(budgetIds === undefined ? {} : { id: { in: budgetIds } }),
        },
      }));
    const groupIds = [
      ...new Set(
        budgets.flatMap((budget) =>
          budget.scope === "GROUP" && budgetSourceIdPattern.test(budget.scopeValue ?? "")
            ? [(budget.scopeValue ?? "").toLowerCase()]
            : [],
        ),
      ),
    ];
    const groups =
      groupIds.length === 0
        ? []
        : await database.expenseGroup.findMany({
            where: { id: { in: groupIds }, memberships: { some: { userId } } },
            select: { id: true, environment: true },
          });
    const groupEnvironment = new Map(groups.map((group) => [group.id, group.environment]));
    const projectIds = budgets.flatMap((budget) =>
      budget.scope === "PROJECT" && budgetSourceIdPattern.test(budget.scopeValue ?? "")
        ? [(budget.scopeValue ?? "").toLowerCase()]
        : [],
    );
    const projects =
      projectIds.length === 0
        ? []
        : await database.clientProject.findMany({
            where: { id: { in: [...new Set(projectIds)] }, ownerUserId: userId },
            select: { id: true, currencyCode: true },
          });
    const projectCurrency = new Map(projects.map((project) => [project.id, project.currencyCode]));
    const trackableBudgets = budgets.flatMap((budget) =>
      budget.walletId === null
        ? []
        : budget.scope === "PERIOD"
          ? [{ ...budget, walletId: budget.walletId }]
          : (budget.scope === "CATEGORY" ||
                (budget.scope === "MERCHANT" &&
                  budgetSourceIdPattern.test(budget.scopeValue ?? "")) ||
                (budget.scope === "GROUP" &&
                  groupEnvironment.has(budget.scopeValue?.toLowerCase() ?? "")) ||
                (budget.scope === "PROJECT" &&
                  projectCurrency.get(budget.scopeValue?.toLowerCase() ?? "") ===
                    budget.currencyCode)) &&
              budget.scopeValue !== null
            ? [{ ...budget, walletId: budget.walletId, scopeValue: budget.scopeValue }]
            : [],
    );
    if (trackableBudgets.length === 0) return [];
    const projectBudgets = trackableBudgets.filter((budget) => budget.scope === "PROJECT");
    const projectLinks =
      projectBudgets.length === 0
        ? []
        : await database.clientBudgetTransactionLink.findMany({
            where: {
              budget: { ownerUserId: userId },
              OR: projectBudgets.map((budget) => ({
                budgetId: budget.id,
                transaction: {
                  ...this.projectTransactionWhere(userId, budget),
                  ...(details === undefined ? {} : { id: { in: details.transactionIds } }),
                },
              })),
            },
            select: { budgetId: true, transactionId: true },
          });
    const projectLinked = new Set(
      projectLinks.map((link) => JSON.stringify([link.budgetId, link.transactionId])),
    );
    // Inclusive API millisecond boundaries, including their microsecond tail.
    // Do not restrict wallets here: detecting multi-wallet allocations requires
    // all of the owner's debits in each relevant transaction.
    const transactionWindow = {
      status: "POSTED" as const,
      ...(details === undefined ? {} : { id: { in: details.transactionIds } }),
      OR: trackableBudgets.map((budget) => ({
        effectiveAt: budgetTimeWindow(budget.periodStart, budget.periodEnd),
      })),
    };
    const annotationWindow = {
      ...transactionWindow,
      entries: {
        some: {
          status: "POSTED" as const,
          direction: "DEBIT" as const,
          account: { wallet: { ownerUserId: userId } },
        },
      },
    };
    const [categories, entries, splits] = await Promise.all([
      database.clientTransactionCategory.findMany({
        where: { ownerUserId: userId, transaction: annotationWindow },
        select: { transactionId: true, category: true },
      }),
      database.ledgerEntry.findMany({
        where: {
          status: "POSTED",
          direction: "DEBIT",
          account: { wallet: { ownerUserId: userId } },
          transaction: transactionWindow,
        },
        select: {
          transactionId: true,
          amount: true,
          fractionalAtoms: true,
          currencyCode: true,
          account: { select: { wallet: { select: { id: true } } } },
          transaction: {
            select: {
              effectiveAt: true,
              environment: true,
              expenseShares: {
                where: {
                  creatorUserId: userId,
                  expenseGroup: { memberships: { some: { userId } } },
                },
                select: { expenseGroupId: true, environment: true },
              },
              payment: {
                select: {
                  status: true,
                  payerWalletId: true,
                  currencyCode: true,
                  payeeWallet: { select: { merchantProfile: { select: { id: true } } } },
                },
              },
            },
          },
        },
      }),
      database.clientTransactionCategorySplit.findMany({
        where: { ownerUserId: userId, transaction: annotationWindow },
        select: { transactionId: true, category: true, amount: true, currencyCode: true },
      }),
    ]);
    const categoryByTransaction = new Map(
      categories.map((item) => [item.transactionId, item.category]),
    );
    const groupedEntries = new Map<string, (typeof entries)[number] & { exactAtoms: bigint }>();
    const walletsByTransaction = new Map<string, Set<string>>();
    for (const entry of entries) {
      const exactAtoms = budgetEntryAtoms(entry);
      const wallets = walletsByTransaction.get(entry.transactionId) ?? new Set<string>();
      if (entry.account.wallet !== null) wallets.add(entry.account.wallet.id);
      walletsByTransaction.set(entry.transactionId, wallets);
      const key = JSON.stringify([
        entry.transactionId,
        entry.account.wallet?.id,
        entry.currencyCode,
      ]);
      const previous = groupedEntries.get(key);
      groupedEntries.set(key, {
        ...entry,
        amount: (previous?.amount ?? 0n) + entry.amount,
        exactAtoms: (previous?.exactAtoms ?? 0n) + exactAtoms,
      });
    }
    const splitsByTransaction = new Map<string, typeof splits>();
    for (const split of splits) {
      const lines = splitsByTransaction.get(split.transactionId) ?? [];
      lines.push(split);
      splitsByTransaction.set(split.transactionId, lines);
    }
    return trackableBudgets.map((budget) => {
      const normalizedScope =
        budget.scope === "CATEGORY" && budget.scopeValue !== null
          ? normalizeBudgetCategory(budget.scopeValue)
          : null;
      let spent = 0n;
      for (const entry of groupedEntries.values()) {
        const beforeContribution = spent;
        const rawCategory = categoryByTransaction.get(entry.transactionId);
        const category =
          rawCategory === undefined ? undefined : normalizeBudgetCategory(rawCategory);
        if (
          entry.account.wallet?.id !== budget.walletId ||
          entry.currencyCode !== budget.currencyCode ||
          entry.transaction.effectiveAt < budget.periodStart ||
          entry.transaction.effectiveAt > budget.periodEnd
        )
          continue;
        const allocations = splitsByTransaction.get(entry.transactionId);
        if (budget.scope === "PROJECT") {
          if (projectLinked.has(JSON.stringify([budget.id, entry.transactionId])))
            spent += entry.exactAtoms;
        } else if (budget.scope === "GROUP") {
          const id = budget.scopeValue?.toLowerCase() ?? "";
          if (
            groupEnvironment.get(id) === entry.transaction.environment &&
            entry.transaction.expenseShares.some(
              (share) =>
                share.expenseGroupId === id && share.environment === entry.transaction.environment,
            )
          )
            spent += entry.exactAtoms;
        } else if (budget.scope === "MERCHANT") {
          const payment = entry.transaction.payment;
          if (
            payment?.status === "COMPLETED" &&
            payment.payerWalletId === budget.walletId &&
            payment.currencyCode === budget.currencyCode &&
            payment.payeeWallet.merchantProfile?.id === budget.scopeValue?.toLowerCase()
          )
            spent += entry.exactAtoms;
        } else if (budget.scope === "PERIOD") spent += entry.exactAtoms;
        else if (allocations !== undefined) {
          if (walletsByTransaction.get(entry.transactionId)?.size !== 1)
            throw new ConflictException(
              "Multi-wallet allocation requires reconciliation before budget calculation",
            );
          if (
            allocations.some(
              (line) => line.currencyCode !== entry.currencyCode || line.amount <= 0n,
            ) ||
            allocations.reduce((sum, line) => sum + line.amount * EXACT_LEDGER_SCALE, 0n) !==
              entry.exactAtoms
          )
            throw new ConflictException(
              "Analytical allocation requires reconciliation before budget calculation",
            );
          spent += allocations
            .filter((line) => normalizeBudgetCategory(line.category) === normalizedScope)
            .reduce((sum, line) => sum + line.amount * EXACT_LEDGER_SCALE, 0n);
        } else if (category === normalizedScope) spent += entry.exactAtoms;
        if (details !== undefined && spent > beforeContribution)
          details.record(entry.transactionId, spent - beforeContribution);
      }
      const limitAtoms = budget.limitAmount * EXACT_LEDGER_SCALE;
      const remainingAtoms = limitAtoms > spent ? limitAtoms - spent : 0n;
      return {
        budgetId: budget.id,
        limitAmount: budget.limitAmount.toString(),
        spentAmount: wholeLedgerUnitsFromAtoms(spent).toString(),
        remainingAmount: wholeLedgerUnitsFromAtoms(remainingAtoms).toString(),
        exceeded: spent > limitAtoms,
        ...(spent % EXACT_LEDGER_SCALE === 0n
          ? {}
          : {
              precisionVersion: 2 as const,
              exactSpentAmount: exactLedgerAmountFromAtoms(spent),
              exactRemainingAmount: exactLedgerAmountFromAtoms(remainingAtoms),
            }),
      };
    });
  }
  async notifyCategoryUsage(userId: string, category: string) {
    return this.notifyUsage(userId, { category }, userId);
  }
  /** Internal reconciliation only: the owner still comes from a persisted budget. */
  async notifyBudgetUsage(userId: string, budgetId: string) {
    return this.notifyUsage(userId, { budgetId }, null);
  }
  private async notifyUsage(
    userId: string,
    filter: { category?: string; budgetId?: string },
    actorUserId: string | null,
  ) {
    const notifications = this.notifications;
    if (notifications === undefined) return;
    const decision = await this.capabilities.evaluateForClient(userId, "budgets");
    if (!this.permitsOperation(decision, false)) {
      // A disabled capability is an expected reconciliation skip, not an incident.
      if (actorUserId === null) return;
      throw new ConflictException("Budget capability is not available");
    }
    const { usage, budgets } = await this.prisma.$transaction(
      async (database) => {
        await database.$executeRaw`SET TRANSACTION READ ONLY`;
        const usage = await this.usageInSnapshot(
          userId,
          database,
          filter.budgetId === undefined ? undefined : [filter.budgetId],
        );
        const budgets = await database.clientBudget.findMany({
          where: {
            ownerUserId: userId,
            status: "ACTIVE",
            ...(filter.budgetId === undefined
              ? { scope: "CATEGORY" as const }
              : { id: filter.budgetId }),
          },
          select: {
            id: true,
            title: true,
            scopeValue: true,
            alertThresholds: true,
            alertOnExceeded: true,
            alertRevision: true,
            wallet: { select: { countryCode: true, environment: true } },
          },
        });
        return { usage, budgets };
      },
      { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 15000 },
    );
    const usageByBudgetId = new Map(usage.map((item) => [item.budgetId, item]));
    for (const budget of budgets) {
      if (
        (filter.category !== undefined &&
          (budget.scopeValue === null ? null : normalizeBudgetCategory(budget.scopeValue)) !==
            normalizeBudgetCategory(filter.category)) ||
        budget.wallet === null
      )
        continue;
      const current = usageByBudgetId.get(budget.id);
      if (current === undefined) continue;
      const wallet = budget.wallet;
      const threshold = budgetAlertThreshold(
        current.exactSpentAmount === undefined
          ? BigInt(current.spentAmount) * EXACT_LEDGER_SCALE
          : BigInt(current.exactSpentAmount.numerator) *
              (EXACT_LEDGER_SCALE / BigInt(current.exactSpentAmount.denominator)),
        BigInt(current.limitAmount) * EXACT_LEDGER_SCALE,
        {
          thresholds: budget.alertThresholds,
          exceeded: budget.alertOnExceeded,
        },
      );
      if (threshold === null) continue;
      // Recheck current lifecycle/preferences while serializing emitters for this
      // budget. Only database writes happen under this lock, never network delivery.
      await this.prisma.$transaction(
        async (database) => {
          const locked = await database.$queryRaw<{ id: string }[]>`
          SELECT id FROM client_budgets WHERE id = ${budget.id}::uuid
            AND owner_user_id = ${userId}::uuid AND status = 'ACTIVE'
            AND alert_revision = ${budget.alertRevision} FOR UPDATE
        `;
          if (locked.length !== 1) return;
          await notifications.createWithClient(
            database,
            {
              recipientUserId: userId,
              type: `client.budget.${threshold === "EXCEEDED" ? "exceeded" : "threshold"}`,
              category: "REMINDER",
              priority: threshold === "EXCEEDED" || threshold === "100" ? "HIGH" : "NORMAL",
              sensitivity: "PRIVATE",
              title:
                threshold === "EXCEEDED"
                  ? `Budget ${budget.title} dépassé`
                  : `Budget ${budget.title} : ${threshold} % atteint`,
              body:
                threshold === "EXCEEDED"
                  ? "Votre plafond de budget est dépassé."
                  : "Votre budget approche de son plafond.",
              locale: "fr-FR",
              countryCode: wallet.countryCode,
              environment: wallet.environment,
              idempotencyKey:
                budget.alertRevision > 0
                  ? `budget-alert:${budget.id}:r${String(budget.alertRevision)}:${threshold}`
                  : `budget-alert:${budget.id}:${threshold}`,
              source: "client-budget",
              businessReference: budget.id,
              metadata: {
                budgetId: budget.id,
                threshold,
                ...(budget.alertRevision > 0 ? { revision: budget.alertRevision } : {}),
              },
            },
            actorUserId,
          );
        },
        { maxWait: 5000, timeout: 15000 },
      );
    }
  }
  private settingsProjection(
    budget: {
      id: string;
      title: string;
      limitAmount: bigint;
      currencyCode: string;
      status: string;
      settingsRevision: number;
      periodStart: Date;
      periodEnd: Date;
      walletId: string | null;
      scope: string;
      scopeValue: string | null;
    },
    decision: CapabilityDecision,
  ) {
    return {
      budgetId: budget.id,
      title: budget.title,
      limitAmount: budget.limitAmount.toString(),
      currencyCode: budget.currencyCode,
      revision: budget.settingsRevision,
      periodStart: budget.periodStart.toISOString(),
      periodEnd: budget.periodEnd.toISOString(),
      walletId: budget.walletId,
      scope: budget.scope,
      scopeValue: budget.scopeValue,
      editable: budget.status !== "ARCHIVED" && this.permitsOperation(decision, "SERVICE"),
    };
  }
  async settings(userId: string, budgetId: string) {
    const decision = await this.guard(userId, false);
    const budget = await this.prisma.clientBudget.findFirst({
      where: { id: budgetId, ownerUserId: userId },
      select: budgetSettingsSelection,
    });
    if (budget === null) throw new ConflictException("Budget is not available");
    return this.settingsProjection(budget, decision);
  }
  async updateSettings(
    userId: string,
    budgetId: string,
    input: {
      expectedRevision: number;
      title: string;
      limitAmount: string;
      periodStart?: string;
      periodEnd?: string;
      scope?: "CATEGORY" | "PERIOD" | "MERCHANT" | "GROUP" | "PROJECT";
      scopeValue?: string | null;
    },
  ) {
    if (
      !Number.isInteger(input.expectedRevision) ||
      input.expectedRevision < 0 ||
      input.expectedRevision > 2147483647 ||
      typeof input.title !== "string" ||
      input.title.trim().length === 0 ||
      input.title.length > 120 ||
      typeof input.limitAmount !== "string" ||
      !/^[1-9]\d{0,18}$/.test(input.limitAmount) ||
      BigInt(input.limitAmount) > 9223372036854775807n
    )
      throw new ConflictException("Invalid budget settings");
    let period: { start: Date; end: Date } | undefined;
    if (input.periodStart !== undefined || input.periodEnd !== undefined) {
      if (typeof input.periodStart !== "string" || typeof input.periodEnd !== "string")
        throw new ConflictException("Invalid budget period");
      const start = new Date(input.periodStart),
        end = new Date(input.periodEnd);
      if (
        !Number.isFinite(start.getTime()) ||
        !Number.isFinite(end.getTime()) ||
        start.toISOString() !== input.periodStart ||
        end.toISOString() !== input.periodEnd ||
        end <= start ||
        !Number.isFinite(new Date(end.getTime() + 1).getTime())
      )
        throw new ConflictException("Invalid budget period");
      period = { start, end };
    }
    const title = input.title.normalize("NFC").trim();
    const hasScope = input.scope !== undefined || input.scopeValue !== undefined;
    const scopeValue = typeof input.scopeValue === "string" ? input.scopeValue.trim() : null;
    if (
      hasScope &&
      (!(["CATEGORY", "PERIOD", "MERCHANT", "GROUP", "PROJECT"] as readonly unknown[]).includes(
        input.scope,
      ) ||
        (input.scope === "PERIOD"
          ? input.scopeValue !== null
          : scopeValue === null || scopeValue === "" || scopeValue.length > 160) ||
        (input.scope !== "CATEGORY" &&
          input.scope !== "PERIOD" &&
          !budgetSourceIdPattern.test(scopeValue ?? "")))
    )
      throw new ConflictException("Invalid budget scope");
    const decision = await this.guard(userId, false);
    const projectDecision = hasScope
      ? await this.capabilities.evaluateForClient(userId, "projects")
      : null;
    return this.prisma.$transaction(
      async (database) => {
        const locked = await database.$queryRaw<
          { id: string }[]
        >`SELECT id FROM client_budgets WHERE id = ${budgetId}::uuid AND owner_user_id = ${userId}::uuid FOR UPDATE`;
        if (locked.length !== 1) throw new ConflictException("Budget is not available");
        const budget = await database.clientBudget.findFirst({
          where: { id: budgetId, ownerUserId: userId },
          select: budgetSettingsSelection,
        });
        if (budget === null || budget.status === "ARCHIVED")
          throw new ConflictException("Budget settings cannot change");
        const scopeChanged =
          hasScope && (budget.scope !== input.scope || budget.scopeValue !== scopeValue);
        if (
          budget.title === title &&
          budget.limitAmount.toString() === input.limitAmount &&
          !scopeChanged &&
          (period === undefined ||
            (budget.periodStart.getTime() === period.start.getTime() &&
              budget.periodEnd.getTime() === period.end.getTime()))
        )
          return this.settingsProjection(budget, decision);
        if (!this.permitsOperation(decision, "SERVICE"))
          throw new ConflictException("Budget capability is not available");
        if (
          budget.settingsRevision !== input.expectedRevision ||
          budget.settingsRevision === 2147483647 ||
          budget.alertRevision === 2147483647
        )
          throw new ConflictException(
            "Budget settings changed concurrently; refresh before retrying",
          );
        await this.requireAuditProtection(database);
        let removedProjectLinks = 0;
        if (scopeChanged) {
          if (
            projectDecision !== null &&
            (input.scope === "PROJECT" || budget.scope === "PROJECT") &&
            !this.permitsOperation(projectDecision, input.scope === "PROJECT" ? "NEW" : "SERVICE")
          )
            throw new ConflictException("Budget project capability is not available");
          const wallet = await database.wallet.findFirst({
            where: {
              id: budget.walletId ?? "",
              ownerUserId: userId,
              status: "ACTIVE",
              currencyCode: budget.currencyCode,
            },
            select: { id: true, environment: true },
          });
          if (wallet === null) throw new ConflictException("Budget wallet is not available");
          await this.validateScopeSource(
            database,
            userId,
            wallet,
            budget.currencyCode,
            input.scope ?? budget.scope,
            scopeValue,
          );
          removedProjectLinks = (
            await database.clientBudgetTransactionLink.deleteMany({ where: { budgetId } })
          ).count;
        }
        const changed = await database.clientBudget.update({
          where: { id: budget.id },
          data: {
            title,
            limitAmount: BigInt(input.limitAmount),
            ...(period === undefined ? {} : { periodStart: period.start, periodEnd: period.end }),
            ...(scopeChanged && input.scope !== undefined
              ? { scope: input.scope, scopeValue }
              : {}),
            settingsRevision: { increment: 1 },
            alertRevision: { increment: 1 },
          },
          select: budgetSettingsSelection,
        });
        await database.accessAudit.create({
          data: {
            actorUserId: userId,
            targetType: "client_budget",
            targetId: budgetId,
            action: "budget.settings.changed",
            previousValue: {
              limitAmount: budget.limitAmount.toString(),
              revision: budget.settingsRevision,
              alertRevision: budget.alertRevision,
              periodStart: budget.periodStart.toISOString(),
              periodEnd: budget.periodEnd.toISOString(),
              scope: budget.scope,
              scopeValueHash:
                budget.scopeValue === null
                  ? null
                  : createHash("sha256").update(budget.scopeValue).digest("hex"),
            },
            newValue: {
              limitAmount: input.limitAmount,
              revision: changed.settingsRevision,
              alertRevision: changed.alertRevision,
              titleChanged: budget.title !== title,
              periodStart: changed.periodStart.toISOString(),
              periodEnd: changed.periodEnd.toISOString(),
              scope: changed.scope,
              scopeValueHash:
                changed.scopeValue === null
                  ? null
                  : createHash("sha256").update(changed.scopeValue).digest("hex"),
              removedProjectLinks,
            },
          },
        });
        return this.settingsProjection(changed, decision);
      },
      { maxWait: 5000, timeout: 15000 },
    );
  }
  private alertProjection(
    budget: {
      id: string;
      alertThresholds: number[];
      alertOnExceeded: boolean;
      alertRevision: number;
      status: string;
    },
    decision: CapabilityDecision,
  ) {
    return {
      budgetId: budget.id,
      thresholds: budget.alertThresholds,
      exceeded: budget.alertOnExceeded,
      revision: budget.alertRevision,
      editable: budget.status !== "ARCHIVED" && this.permitsOperation(decision, "SERVICE"),
    };
  }
  async alertPreferences(userId: string, budgetId: string) {
    const decision = await this.guard(userId, false);
    const budget = await this.prisma.clientBudget.findFirst({
      where: { id: budgetId, ownerUserId: userId },
      select: {
        id: true,
        status: true,
        alertThresholds: true,
        alertOnExceeded: true,
        alertRevision: true,
      },
    });
    if (budget === null) throw new ConflictException("Budget is not available");
    return this.alertProjection(budget, decision);
  }
  async updateAlertPreferences(
    userId: string,
    budgetId: string,
    input: { expectedRevision: number; thresholds: number[]; exceeded: boolean },
  ) {
    if (
      !Number.isInteger(input.expectedRevision) ||
      input.expectedRevision < 0 ||
      input.expectedRevision > 2147483647 ||
      !Array.isArray(input.thresholds) ||
      input.thresholds.length > 100 ||
      input.thresholds.some((value) => !Number.isInteger(value) || value < 1 || value > 100) ||
      new Set(input.thresholds).size !== input.thresholds.length ||
      typeof input.exceeded !== "boolean"
    )
      throw new ConflictException("Invalid budget alert preferences");
    const thresholds = input.thresholds.toSorted((a, b) => a - b);
    const decision = await this.guard(userId, false);
    return this.prisma.$transaction(
      async (database) => {
        const locked = await database.$queryRaw<
          { id: string }[]
        >`SELECT "id" FROM "client_budgets" WHERE "id" = ${budgetId}::uuid AND "owner_user_id" = ${userId}::uuid FOR UPDATE`;
        if (locked.length !== 1) throw new ConflictException("Budget is not available");
        const budget = await database.clientBudget.findFirst({
          where: { id: budgetId, ownerUserId: userId },
          select: {
            id: true,
            status: true,
            alertThresholds: true,
            alertOnExceeded: true,
            alertRevision: true,
          },
        });
        if (budget === null || budget.status === "ARCHIVED")
          throw new ConflictException("Budget alert preferences cannot change");
        if (
          budget.alertOnExceeded === input.exceeded &&
          JSON.stringify(budget.alertThresholds) === JSON.stringify(thresholds)
        )
          return this.alertProjection(budget, decision);
        if (!this.permitsOperation(decision, "SERVICE"))
          throw new ConflictException("Budget capability is not available");
        if (budget.alertRevision !== input.expectedRevision || budget.alertRevision === 2147483647)
          throw new ConflictException(
            "Budget alerts changed concurrently; refresh before retrying",
          );
        await this.requireAuditProtection(database);
        const next = await database.clientBudget.update({
          where: { id: budget.id },
          data: {
            alertThresholds: thresholds,
            alertOnExceeded: input.exceeded,
            alertRevision: { increment: 1 },
          },
          select: {
            id: true,
            status: true,
            alertThresholds: true,
            alertOnExceeded: true,
            alertRevision: true,
          },
        });
        await database.accessAudit.create({
          data: {
            actorUserId: userId,
            targetType: "client_budget",
            targetId: budgetId,
            action: "budget.alerts.changed",
            previousValue: {
              thresholds: budget.alertThresholds,
              exceeded: budget.alertOnExceeded,
              revision: budget.alertRevision,
            },
            newValue: { thresholds, exceeded: input.exceeded, revision: next.alertRevision },
          },
        });
        return this.alertProjection(next, decision);
      },
      { maxWait: 5000, timeout: 15000 },
    );
  }
  private permitsOperation(decision: CapabilityDecision, operation: "NEW" | "SERVICE" | false) {
    if (!decision.allowed) return false;
    if (operation === "NEW") return decision.mode === "ENABLED" && decision.newOperationsEnabled;
    if (operation === "SERVICE")
      return (
        (decision.mode === "ENABLED" || decision.mode === "SERVICING_ONLY") &&
        decision.servicingEnabled
      );
    return true;
  }
  private async guard(userId: string, operation: "NEW" | "SERVICE" | false) {
    const decision = await this.capabilities.evaluateForClient(userId, "budgets");
    if (!this.permitsOperation(decision, operation))
      throw new ConflictException("Budget capability is not available");
    return decision;
  }
}
