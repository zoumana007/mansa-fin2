import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { BudgetService } from "../budget/budget.service.js";
import { PrismaService } from "../database/prisma.service.js";

const comparisonWindowMs = 30 * 24 * 60 * 60 * 1_000;
function countryMapWindow(now: Date, days = "30") {
  if (!["7", "30", "90", "365"].includes(days)) throw new BadRequestException("Invalid map period");
  return { gte: new Date(now.getTime() - Number(days) * 86_400_000), lt: now };
}
interface AnalysisRange {
  gte: Date;
  lt: Date;
}

function median(values: bigint[]) {
  const sorted = [...values].toSorted((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  const value = sorted[Math.floor(sorted.length / 2)];
  if (value === undefined) throw new Error("Cannot calculate a median without observations");
  return value;
}
@Injectable()
export class TransactionCategoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capabilities: CapabilityDecisionService,
    private readonly budgets?: BudgetService,
  ) {}
  async list(userId: string) {
    await this.guard(userId);
    return this.prisma.clientTransactionCategory.findMany({
      where: { ownerUserId: userId },
      orderBy: { updatedAt: "desc" },
    });
  }
  async set(userId: string, transactionId: string, category: string) {
    await this.guard(userId);
    const normalized = category.normalize("NFC").trim();
    if (normalized.length === 0 || normalized.length > 80)
      throw new ConflictException("Transaction category is invalid");
    const entry = await this.prisma.ledgerEntry.findFirst({
      where: {
        transactionId,
        direction: "DEBIT",
        status: "POSTED",
        account: { wallet: { ownerUserId: userId } },
        transaction: { status: "POSTED" },
      },
      select: { transactionId: true },
    });
    if (entry === null) throw new ConflictException("Transaction category cannot be changed");
    const updated = await this.prisma.clientTransactionCategory.upsert({
      where: { ownerUserId_transactionId: { ownerUserId: userId, transactionId } },
      create: { ownerUserId: userId, transactionId, category: normalized, source: "USER" },
      update: { category: normalized, source: "USER" },
    });
    await this.budgets?.notifyCategoryUsage(userId, updated.category);
    return updated;
  }
  async summary(userId: string) {
    await this.guard(userId);
    return this.readCategoryTotals(userId);
  }

  async homeAnalysis(userId: string, now = new Date()) {
    await this.guard(userId);
    const currentStart = new Date(now.getTime() - comparisonWindowMs);
    const previousStart = new Date(currentStart.getTime() - comparisonWindowMs);
    const range = { gte: currentStart, lt: now };
    const [categories, comparison, merchants] = await Promise.all([
      this.readCategoryTotals(userId, range),
      this.readPeriodComparison(userId, now),
      this.readMerchantTotals(userId, range),
    ]);
    return {
      currentStart: currentStart.toISOString(),
      previousStart: previousStart.toISOString(),
      end: now.toISOString(),
      categories,
      comparison,
      merchants,
    };
  }

  async homeSpendingCountries(
    userId: string,
    now = new Date(),
    days?: string,
    kind = "spending",
  ): Promise<{ countryCode: string; currencyCode: string; amount: string; count: number }[]> {
    await this.guard(userId);
    const range = countryMapWindow(now, days);
    if (kind === "all") {
      const [spending, transfers] = await Promise.all([
        this.homeSpendingCountries(userId, now, days, "spending"),
        this.homeSpendingCountries(userId, now, days, "transfers"),
      ]);
      const combined = new Map<string, (typeof spending)[number]>();
      for (const row of [...spending, ...transfers]) {
        const key = `${row.countryCode}:${row.currencyCode}`;
        const previous = combined.get(key);
        combined.set(
          key,
          previous === undefined
            ? row
            : {
                ...row,
                amount: (BigInt(previous.amount) + BigInt(row.amount)).toString(),
                count: previous.count + row.count,
              },
        );
      }
      return [...combined.values()];
    }
    if (kind === "transfers") {
      // Internal transfers bind both wallets to the same country context at execution.
      const groups = await this.prisma.transfer.groupBy({
        by: ["countryCode", "currencyCode"],
        where: this.countryTransferScope(userId, range),
        _count: { _all: true },
        _sum: { amount: true },
        orderBy: [{ countryCode: "asc" }, { currencyCode: "asc" }],
      });
      return groups.flatMap((row) =>
        row._sum.amount === null || row._sum.amount <= 0n || !/^[A-Z]{2}$/.test(row.countryCode)
          ? []
          : [
              {
                countryCode: row.countryCode,
                currencyCode: row.currencyCode,
                amount: row._sum.amount.toString(),
                count: row._count._all,
              },
            ],
      );
    }
    if (kind !== "spending") throw new BadRequestException("Invalid map activity kind");
    const rows = await this.prisma.paymentReceipt.groupBy({
      by: ["countryCode", "currencyCode"],
      where: {
        payerUserId: userId,
        status: "ISSUED",
        payment: {
          initiatedByUserId: userId,
          payerWallet: { ownerUserId: userId },
          status: "COMPLETED",
          merchantQrCode: { status: "CONSUMED" },
          ledgerTransaction: { status: "POSTED", effectiveAt: range },
        },
      },
      _count: { _all: true },
      _sum: { amount: true },
      orderBy: [{ countryCode: "asc" }, { currencyCode: "asc" }],
    });
    return rows.flatMap((row) =>
      row._sum.amount === null || row._sum.amount <= 0n || !/^[A-Z]{2}$/.test(row.countryCode)
        ? []
        : [
            {
              countryCode: row.countryCode,
              currencyCode: row.currencyCode,
              amount: row._sum.amount.toString(),
              count: row._count._all,
            },
          ],
    );
  }

  async homeCountryPayments(
    userId: string,
    countryCode: string,
    now = new Date(),
    days?: string,
    page = "0",
    currency?: string,
    kind = "spending",
    take = 3,
  ): Promise<
    {
      entryId: string;
      merchantName: string;
      effectiveAt: string;
      currencyCode: string;
      amount: string;
      activityKind?: "spending" | "transfers";
    }[]
  > {
    await this.guard(userId);
    if (!/^[A-Z]{2}$/.test(countryCode)) throw new BadRequestException("Invalid country code");
    if (
      !/^(0|[1-9]\d{0,3})$/.test(page) ||
      (currency !== undefined && !/^[A-Z]{3}$/.test(currency))
    )
      throw new BadRequestException("Invalid map history filters");
    const range = countryMapWindow(now, days);
    if (kind === "all") {
      const start = Number(page) * 3;
      if (start >= 300) throw new BadRequestException("Combined history page limit exceeded");
      const [spending, transfers] = await Promise.all([
        this.homeCountryPayments(
          userId,
          countryCode,
          now,
          days,
          "0",
          currency,
          "spending",
          start + 3,
        ),
        this.homeCountryPayments(
          userId,
          countryCode,
          now,
          days,
          "0",
          currency,
          "transfers",
          start + 3,
        ),
      ]);
      return [
        ...spending.map((item) => ({ ...item, activityKind: "spending" as const })),
        ...transfers.map((item) => ({ ...item, activityKind: "transfers" as const })),
      ]
        .sort((a, b) => b.effectiveAt.localeCompare(a.effectiveAt))
        .slice(start, start + 3);
    }
    if (kind === "transfers") {
      const transfers = await this.prisma.transfer.findMany({
        where: {
          ...this.countryTransferScope(userId, range),
          countryCode,
          ...(currency === undefined ? {} : { currencyCode: currency }),
        },
        orderBy: [{ payment: { ledgerTransaction: { effectiveAt: "desc" } } }, { id: "desc" }],
        take,
        ...(page === "0" ? {} : { skip: Number(page) * 3 }),
        select: {
          amount: true,
          currencyCode: true,
          recipientHandle: true,
          senderWallet: { select: { ledgerAccountId: true } },
          payment: {
            select: {
              ledgerTransaction: {
                select: {
                  effectiveAt: true,
                  entries: {
                    where: {
                      status: "POSTED",
                      direction: "DEBIT",
                      account: { wallet: { ownerUserId: userId } },
                    },
                    orderBy: { sequence: "asc" },
                    select: { id: true, accountId: true },
                  },
                },
              },
            },
          },
        },
      });
      return transfers.flatMap((transfer) => {
        const transaction = transfer.payment?.ledgerTransaction;
        const entry = transaction?.entries.find(
          ({ accountId }) => accountId === transfer.senderWallet.ledgerAccountId,
        );
        return transaction == null || entry === undefined
          ? []
          : [
              {
                entryId: entry.id,
                merchantName: `@${transfer.recipientHandle}`,
                effectiveAt: transaction.effectiveAt.toISOString(),
                currencyCode: transfer.currencyCode,
                amount: transfer.amount.toString(),
              },
            ];
      });
    }
    if (kind !== "spending") throw new BadRequestException("Invalid map activity kind");
    const receipts = await this.prisma.paymentReceipt.findMany({
      where: {
        countryCode,
        payerUserId: userId,
        status: "ISSUED",
        amount: { gt: 0n },
        ...(currency === undefined ? {} : { currencyCode: currency }),
        payment: {
          initiatedByUserId: userId,
          payerWallet: { ownerUserId: userId },
          status: "COMPLETED",
          merchantQrCode: { status: "CONSUMED" },
          ledgerTransaction: { status: "POSTED", effectiveAt: range },
        },
      },
      orderBy: [{ payment: { ledgerTransaction: { effectiveAt: "desc" } } }, { id: "desc" }],
      take,
      ...(page === "0" ? {} : { skip: Number(page) * 3 }),
      select: {
        amount: true,
        currencyCode: true,
        merchantProfile: { select: { tradeName: true } },
        payment: {
          select: {
            payerWallet: { select: { ledgerAccountId: true } },
            ledgerTransaction: {
              select: {
                effectiveAt: true,
                entries: {
                  where: {
                    status: "POSTED",
                    direction: "DEBIT",
                    account: { wallet: { ownerUserId: userId } },
                  },
                  orderBy: { sequence: "asc" },
                  select: { id: true, accountId: true },
                },
              },
            },
          },
        },
      },
    });
    return receipts.flatMap((receipt) => {
      const transaction = receipt.payment.ledgerTransaction;
      const entry = transaction?.entries.find(
        ({ accountId }) => accountId === receipt.payment.payerWallet.ledgerAccountId,
      );
      if (transaction === null || entry === undefined) return [];
      return [
        {
          entryId: entry.id,
          merchantName: receipt.merchantProfile.tradeName,
          effectiveAt: transaction.effectiveAt.toISOString(),
          currencyCode: receipt.currencyCode,
          amount: receipt.amount.toString(),
        },
      ];
    });
  }

  private countryTransferScope(userId: string, range: AnalysisRange) {
    return {
      type: "MANSA_TO_MANSA",
      status: "COMPLETED",
      initiatedByUserId: userId,
      senderWallet: { ownerUserId: userId },
      amount: { gt: 0n },
      payment: { status: "COMPLETED", ledgerTransaction: { status: "POSTED", effectiveAt: range } },
    } as const;
  }

  private async readCategoryTotals(userId: string, range?: AnalysisRange) {
    const periodScope =
      range === undefined ? {} : { transaction: { status: "POSTED" as const, effectiveAt: range } };
    const [categories, entries, splits] = await Promise.all([
      this.prisma.clientTransactionCategory.findMany({
        where: { ownerUserId: userId, ...periodScope },
        select: { transactionId: true, category: true },
      }),
      this.prisma.ledgerEntry.findMany({
        where: {
          status: "POSTED",
          direction: "DEBIT",
          account: { wallet: { ownerUserId: userId } },
          transaction: { status: "POSTED", ...(range === undefined ? {} : { effectiveAt: range }) },
        },
        select: { transactionId: true, amount: true, currencyCode: true },
      }),
      this.prisma.clientTransactionCategorySplit.findMany({
        where: { ownerUserId: userId, ...periodScope },
        select: { transactionId: true, category: true, amount: true, currencyCode: true },
      }),
    ]);
    const categoryByTransaction = new Map(
      categories.map((item) => [item.transactionId, item.category]),
    );
    const splitsByTransaction = new Map<string, typeof splits>();
    for (const split of splits) {
      const lines = splitsByTransaction.get(split.transactionId);
      if (lines === undefined) splitsByTransaction.set(split.transactionId, [split]);
      else lines.push(split);
    }
    const totals = new Map<string, { category: string; currencyCode: string; amount: bigint }>();
    const groupedEntries = new Map<string, (typeof entries)[number]>();
    for (const entry of entries) {
      const key = JSON.stringify([entry.transactionId, entry.currencyCode]);
      const previous = groupedEntries.get(key);
      groupedEntries.set(key, { ...entry, amount: (previous?.amount ?? 0n) + entry.amount });
    }
    for (const entry of groupedEntries.values()) {
      const allocations = splitsByTransaction.get(entry.transactionId);
      if (
        allocations?.reduce((sum, line) => sum + line.amount, 0n) === entry.amount &&
        allocations.every((line) => line.currencyCode === entry.currencyCode && line.amount > 0n)
      ) {
        for (const line of allocations) {
          const key = `${line.category}\u0000${line.currencyCode}`;
          const current = totals.get(key);
          totals.set(key, {
            category: line.category,
            currencyCode: line.currencyCode,
            amount: (current?.amount ?? 0n) + line.amount,
          });
        }
        continue;
      }
      const category = categoryByTransaction.get(entry.transactionId) ?? "Non catégorisé";
      const key = `${category}\u0000${entry.currencyCode}`;
      const current = totals.get(key);
      totals.set(key, {
        category,
        currencyCode: entry.currencyCode,
        amount: (current?.amount ?? 0n) + entry.amount,
      });
    }
    return Array.from(totals.values(), (item) => ({
      ...item,
      amount: item.amount.toString(),
    })).toSorted((left, right) => left.category.localeCompare(right.category));
  }
  async periodComparison(userId: string, now = new Date()) {
    await this.guard(userId);
    return this.readPeriodComparison(userId, now);
  }

  private async readPeriodComparison(userId: string, now: Date) {
    const currentStart = new Date(now.getTime() - comparisonWindowMs);
    const previousStart = new Date(currentStart.getTime() - comparisonWindowMs);
    const entries = await this.prisma.ledgerEntry.findMany({
      where: {
        status: "POSTED",
        direction: "DEBIT",
        account: { wallet: { ownerUserId: userId } },
        transaction: { status: "POSTED", effectiveAt: { gte: previousStart, lt: now } },
      },
      select: { amount: true, currencyCode: true, transaction: { select: { effectiveAt: true } } },
    });
    const totals = new Map<
      string,
      { currencyCode: string; currentAmount: bigint; previousAmount: bigint }
    >();
    for (const entry of entries) {
      const current = totals.get(entry.currencyCode) ?? {
        currencyCode: entry.currencyCode,
        currentAmount: 0n,
        previousAmount: 0n,
      };
      if (entry.transaction.effectiveAt >= currentStart) current.currentAmount += entry.amount;
      else current.previousAmount += entry.amount;
      totals.set(entry.currencyCode, current);
    }
    return Array.from(totals.values(), (item) => ({
      currencyCode: item.currencyCode,
      currentAmount: item.currentAmount.toString(),
      previousAmount: item.previousAmount.toString(),
      differenceAmount: (item.currentAmount - item.previousAmount).toString(),
      averageDailyAmount: (item.currentAmount / 30n).toString(),
    })).toSorted((left, right) => left.currencyCode.localeCompare(right.currencyCode));
  }
  async merchantSummary(userId: string) {
    await this.guard(userId);
    return this.readMerchantTotals(userId);
  }

  private async readMerchantTotals(userId: string, range?: AnalysisRange) {
    const payments = await this.prisma.payment.findMany({
      where: {
        initiatedByUserId: userId,
        status: "COMPLETED",
        payeeWallet: { merchantProfile: { isNot: null } },
        ...(range === undefined
          ? {}
          : {
              payerWallet: { ownerUserId: userId },
              ledgerTransaction: { status: "POSTED" as const, effectiveAt: range },
            }),
      },
      select: {
        amount: true,
        currencyCode: true,
        payeeWallet: { select: { merchantProfile: { select: { id: true, tradeName: true } } } },
      },
    });
    const totals = new Map<
      string,
      { merchantId: string; merchantName: string; currencyCode: string; amount: bigint }
    >();
    for (const payment of payments) {
      const merchant = payment.payeeWallet.merchantProfile;
      if (merchant === null) continue;
      const key = `${merchant.id}\u0000${payment.currencyCode}`;
      const current = totals.get(key);
      totals.set(key, {
        merchantId: merchant.id,
        merchantName: merchant.tradeName,
        currencyCode: payment.currencyCode,
        amount: (current?.amount ?? 0n) + payment.amount,
      });
    }
    return Array.from(totals.values())
      .toSorted(
        (left, right) =>
          left.currencyCode.localeCompare(right.currencyCode) ||
          (right.amount > left.amount
            ? 1
            : right.amount < left.amount
              ? -1
              : left.merchantId.localeCompare(right.merchantId)),
      )
      .map((item) => ({
        ...item,
        amount: item.amount.toString(),
      }));
  }
  async subscriptionCandidates(userId: string) {
    await this.guard(userId);
    const [payments, decisions] = await Promise.all([
      this.prisma.payment.findMany({
        where: {
          initiatedByUserId: userId,
          status: "COMPLETED",
          completedAt: { not: null },
          payeeWallet: { merchantProfile: { isNot: null } },
        },
        select: {
          amount: true,
          currencyCode: true,
          completedAt: true,
          payeeWallet: { select: { merchantProfile: { select: { id: true, tradeName: true } } } },
        },
      }),
      this.prisma.clientSubscriptionCandidateDecision.findMany({
        where: { ownerUserId: userId },
        select: { merchantId: true, currencyCode: true, decision: true },
      }),
    ]);
    const decisionByCandidate = new Map(
      decisions.map((decision) => [
        `${decision.merchantId}\u0000${decision.currencyCode}`,
        decision.decision,
      ]),
    );
    const byMerchant = new Map<string, typeof payments>();
    for (const payment of payments) {
      const merchant = payment.payeeWallet.merchantProfile;
      if (merchant === null) continue;
      const key = `${merchant.id}\u0000${payment.currencyCode}`;
      byMerchant.set(key, [...(byMerchant.get(key) ?? []), payment]);
    }
    const candidates = [] as {
      merchantId: string;
      merchantName: string;
      currencyCode: string;
      amount: string;
      lastChargedAt: string;
      nextExpectedAt: string;
      observations: number;
      cadence: "MONTHLY";
      confidence: "LOW" | "MEDIUM" | "CONFIRMED_BY_USER";
      decision: "CONFIRMED" | null;
    }[];
    for (const entries of byMerchant.values()) {
      const sorted = entries
        .flatMap((entry) =>
          entry.completedAt === null ? [] : [{ ...entry, completedAt: entry.completedAt }],
        )
        .toSorted((left, right) => right.completedAt.getTime() - left.completedAt.getTime());
      const [latest] = sorted;
      if (latest === undefined || sorted.length < 2) continue;
      const intervals = sorted.flatMap((current, index) => {
        const previous = sorted[index + 1];
        return previous === undefined
          ? []
          : [
              (current.completedAt.getTime() - previous.completedAt.getTime()) /
                (24 * 60 * 60 * 1_000),
            ];
      });
      if (intervals.some((interval) => interval < 25 || interval > 35)) continue;
      const amounts = sorted.map((item) => item.amount);
      const typicalAmount = median(amounts);
      const lowest = amounts.reduce((value, amount) => (amount < value ? amount : value));
      const highest = amounts.reduce((value, amount) => (amount > value ? amount : value));
      if (typicalAmount <= 0n || highest - lowest > typicalAmount / 10n) continue;
      const intervalDays = [...intervals].toSorted((left, right) => left - right)[
        Math.floor(intervals.length / 2)
      ];
      if (intervalDays === undefined) continue;
      const merchant = latest.payeeWallet.merchantProfile;
      if (merchant === null) continue;
      const decision = decisionByCandidate.get(`${merchant.id}\u0000${latest.currencyCode}`);
      if (decision === "IGNORED") continue;
      candidates.push({
        merchantId: merchant.id,
        merchantName: merchant.tradeName,
        currencyCode: latest.currencyCode,
        amount: typicalAmount.toString(),
        lastChargedAt: latest.completedAt.toISOString(),
        nextExpectedAt: new Date(
          latest.completedAt.getTime() + intervalDays * 24 * 60 * 60 * 1_000,
        ).toISOString(),
        observations: Math.min(sorted.length, 12),
        cadence: "MONTHLY",
        confidence:
          decision === "CONFIRMED" ? "CONFIRMED_BY_USER" : sorted.length >= 3 ? "MEDIUM" : "LOW",
        decision: decision === "CONFIRMED" ? "CONFIRMED" : null,
      });
    }
    return candidates.toSorted((left, right) =>
      left.nextExpectedAt.localeCompare(right.nextExpectedAt),
    );
  }
  async decideSubscriptionCandidate(
    userId: string,
    merchantId: string,
    currencyCode: string,
    decision: "CONFIRMED" | "IGNORED",
  ) {
    const normalizedCurrency = currencyCode.normalize("NFC").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(normalizedCurrency))
      throw new ConflictException("Subscription candidate currency is invalid");
    const candidate = (await this.subscriptionCandidates(userId)).find(
      (item) => item.merchantId === merchantId && item.currencyCode === normalizedCurrency,
    );
    if (candidate === undefined)
      throw new ConflictException("Subscription candidate is not available for this account");
    await this.prisma.$transaction(async (database) => {
      await database.clientSubscriptionCandidateDecision.upsert({
        where: {
          ownerUserId_merchantId_currencyCode: {
            ownerUserId: userId,
            merchantId,
            currencyCode: normalizedCurrency,
          },
        },
        create: { ownerUserId: userId, merchantId, currencyCode: normalizedCurrency, decision },
        update: { decision },
      });
      await database.accessAudit.create({
        data: {
          actorUserId: userId,
          action: `subscription_candidate.${decision.toLowerCase()}`,
          targetId: merchantId,
          targetType: "subscription_candidate",
          details: { currencyCode: normalizedCurrency, source: "client" },
        },
      });
    });
    return {
      ...candidate,
      confidence: decision === "CONFIRMED" ? "CONFIRMED_BY_USER" : candidate.confidence,
      decision,
    };
  }
  async subscriptionOverview(userId: string, now = new Date()) {
    const confirmed = (await this.subscriptionCandidates(userId)).filter(
      (candidate) => candidate.decision === "CONFIRMED",
    );
    const byCurrency = new Map<
      string,
      {
        currencyCode: string;
        estimatedMonthlyAmount: bigint;
        dueIn7Days: number;
        dueIn30Days: number;
        dueIn90Days: number;
      }
    >();
    for (const candidate of confirmed) {
      const current = byCurrency.get(candidate.currencyCode) ?? {
        currencyCode: candidate.currencyCode,
        estimatedMonthlyAmount: 0n,
        dueIn7Days: 0,
        dueIn30Days: 0,
        dueIn90Days: 0,
      };
      const distanceDays =
        (new Date(candidate.nextExpectedAt).getTime() - now.getTime()) / (24 * 60 * 60 * 1_000);
      current.estimatedMonthlyAmount += BigInt(candidate.amount);
      if (distanceDays >= 0 && distanceDays <= 7) current.dueIn7Days += 1;
      if (distanceDays >= 0 && distanceDays <= 30) current.dueIn30Days += 1;
      if (distanceDays >= 0 && distanceDays <= 90) current.dueIn90Days += 1;
      byCurrency.set(candidate.currencyCode, current);
    }
    return Array.from(byCurrency.values(), (entry) => ({
      ...entry,
      estimatedMonthlyAmount: entry.estimatedMonthlyAmount.toString(),
      estimatedAnnualAmount: (entry.estimatedMonthlyAmount * 12n).toString(),
    })).toSorted((left, right) => left.currencyCode.localeCompare(right.currencyCode));
  }
  async subscriptionPriceChanges(userId: string) {
    await this.guard(userId);
    const payments = await this.prisma.payment.findMany({
      where: {
        initiatedByUserId: userId,
        status: "COMPLETED",
        completedAt: { not: null },
        payeeWallet: { merchantProfile: { isNot: null } },
      },
      select: {
        amount: true,
        currencyCode: true,
        completedAt: true,
        payeeWallet: { select: { merchantProfile: { select: { id: true, tradeName: true } } } },
      },
    });
    const groups = new Map<string, typeof payments>();
    for (const payment of payments) {
      const merchant = payment.payeeWallet.merchantProfile;
      if (merchant === null) continue;
      const key = `${merchant.id}\u0000${payment.currencyCode}`;
      groups.set(key, [...(groups.get(key) ?? []), payment]);
    }
    const changes = [] as {
      merchantId: string;
      merchantName: string;
      currencyCode: string;
      previousAmount: string;
      currentAmount: string;
      increaseBasisPoints: string;
      chargedAt: string;
      confidence: "MEDIUM";
      status: "POSSIBLE_INCREASE";
    }[];
    for (const entries of groups.values()) {
      const sorted = entries
        .flatMap((entry) =>
          entry.completedAt === null ? [] : [{ ...entry, completedAt: entry.completedAt }],
        )
        .toSorted((left, right) => right.completedAt.getTime() - left.completedAt.getTime());
      const [latest, ...previous] = sorted;
      if (latest === undefined || previous.length < 3) continue;
      const intervals = sorted.flatMap((current, index) => {
        const earlier = sorted[index + 1];
        return earlier === undefined
          ? []
          : [
              (current.completedAt.getTime() - earlier.completedAt.getTime()) /
                (24 * 60 * 60 * 1_000),
            ];
      });
      if (intervals.some((interval) => interval < 25 || interval > 35)) continue;
      const baseline = median(previous.slice(0, 3).map((payment) => payment.amount));
      if (baseline <= 0n || latest.amount * 10n <= baseline * 11n) continue;
      const merchant = latest.payeeWallet.merchantProfile;
      if (merchant === null) continue;
      changes.push({
        merchantId: merchant.id,
        merchantName: merchant.tradeName,
        currencyCode: latest.currencyCode,
        previousAmount: baseline.toString(),
        currentAmount: latest.amount.toString(),
        increaseBasisPoints: (((latest.amount - baseline) * 10_000n) / baseline).toString(),
        chargedAt: latest.completedAt.toISOString(),
        confidence: "MEDIUM",
        status: "POSSIBLE_INCREASE",
      });
    }
    return changes.toSorted((left, right) => right.chargedAt.localeCompare(left.chargedAt));
  }
  async unusualMerchantSpending(userId: string) {
    await this.guard(userId);
    const payments = await this.prisma.payment.findMany({
      where: {
        initiatedByUserId: userId,
        status: "COMPLETED",
        completedAt: { not: null },
        payeeWallet: { merchantProfile: { isNot: null } },
      },
      select: {
        amount: true,
        currencyCode: true,
        completedAt: true,
        payeeWallet: { select: { merchantProfile: { select: { id: true, tradeName: true } } } },
      },
    });
    const byMerchant = new Map<string, typeof payments>();
    for (const payment of payments) {
      const merchant = payment.payeeWallet.merchantProfile;
      if (merchant === null) continue;
      const key = `${merchant.id}\u0000${payment.currencyCode}`;
      byMerchant.set(key, [...(byMerchant.get(key) ?? []), payment]);
    }
    const unusual = [] as {
      merchantId: string;
      merchantName: string;
      currencyCode: string;
      amount: string;
      typicalAmount: string;
      chargedAt: string;
      baselineObservations: number;
      increaseBasisPoints: string;
      confidence: "MEDIUM";
      reason: "AMOUNT_AT_LEAST_THREE_TIMES_TYPICAL";
    }[];
    for (const entries of byMerchant.values()) {
      const sorted = entries
        .flatMap((entry) =>
          entry.completedAt === null ? [] : [{ ...entry, completedAt: entry.completedAt }],
        )
        .toSorted((left, right) => right.completedAt.getTime() - left.completedAt.getTime());
      const [latest, ...previous] = sorted;
      if (latest === undefined || previous.length < 3) continue;
      const typicalAmount = median(previous.slice(0, 3).map((payment) => payment.amount));
      if (typicalAmount <= 0n || latest.amount < typicalAmount * 3n) continue;
      const merchant = latest.payeeWallet.merchantProfile;
      if (merchant === null) continue;
      unusual.push({
        merchantId: merchant.id,
        merchantName: merchant.tradeName,
        currencyCode: latest.currencyCode,
        amount: latest.amount.toString(),
        typicalAmount: typicalAmount.toString(),
        chargedAt: latest.completedAt.toISOString(),
        baselineObservations: 3,
        increaseBasisPoints: (
          ((latest.amount - typicalAmount) * 10_000n) /
          typicalAmount
        ).toString(),
        confidence: "MEDIUM",
        reason: "AMOUNT_AT_LEAST_THREE_TIMES_TYPICAL",
      });
    }
    return unusual.toSorted((left, right) => right.chargedAt.localeCompare(left.chargedAt));
  }
  private async guard(userId: string) {
    const decision = await this.capabilities.evaluateForClient(userId, "spendingAnalysis");
    if (!decision.allowed || !decision.servicingEnabled)
      throw new ConflictException("Spending analysis is not available");
  }
}
