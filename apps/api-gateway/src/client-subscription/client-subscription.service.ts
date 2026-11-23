import { ConflictException, Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { PrismaService } from "../database/prisma.service.js";
import { Prisma } from "../generated/prisma/client.js";

@Injectable()
export class ClientSubscriptionService {
  constructor(private readonly prisma: PrismaService) {}
  list(userId: string) {
    return this.prisma.clientSubscription.findMany({
      where: { ownerUserId: userId, status: { not: "ARCHIVED" } },
      orderBy: [{ nextBillingAt: "asc" }, { updatedAt: "desc" }],
    });
  }

  async listPage(ownerUserId: string, after?: string) {
    const pageSize = 100;
    const rows = await this.prisma.clientSubscription.findMany({
      where: {
        ownerUserId,
        status: { not: "ARCHIVED" },
        ...(after === undefined ? {} : { id: { gt: after } }),
      },
      orderBy: { id: "asc" },
      take: pageSize + 1,
    });
    const items = rows.slice(0, pageSize);
    return { items, nextCursor: rows.length > pageSize ? (items.at(-1)?.id ?? null) : null };
  }

  listBudgets(ownerUserId: string) {
    return this.prisma.clientSubscriptionBudget.findMany({
      where: { ownerUserId },
      orderBy: { currencyCode: "asc" },
      select: { currencyCode: true, monthlyLimit: true, warningPercent: true, enabled: true },
    });
  }

  saveBudget(
    ownerUserId: string,
    input: {
      currencyCode: string;
      monthlyLimit: string;
      warningPercent: number;
      enabled: boolean;
    },
  ) {
    const { currencyCode, warningPercent, enabled } = input;
    if (
      !/^[A-Z]{3}$/.test(currencyCode) ||
      !/^[1-9]\d{0,18}$/.test(input.monthlyLimit) ||
      !Number.isInteger(warningPercent) ||
      warningPercent < 1 ||
      warningPercent > 100
    )
      throw new ConflictException("Client subscription budget is invalid");
    const monthlyLimit = BigInt(input.monthlyLimit);
    if (monthlyLimit > 9223372036854775807n)
      throw new ConflictException("Client subscription budget is invalid");
    return this.prisma.clientSubscriptionBudget.upsert({
      where: { ownerUserId_currencyCode: { ownerUserId, currencyCode } },
      create: { ownerUserId, currencyCode, monthlyLimit, warningPercent, enabled },
      update: { monthlyLimit, warningPercent, enabled },
      select: { currencyCode: true, monthlyLimit: true, warningPercent: true, enabled: true },
    });
  }

  async create(
    userId: string,
    input: {
      displayName: string;
      currencyCode: string;
      amount: string;
      frequency: "MONTHLY" | "ANNUAL" | "CUSTOM_DAYS";
      customFrequencyDays?: number;
      nextBillingAt?: string;
      trialEndsAt?: string | null;
      reminderLeadDays?: number | null;
      category?: string | null;
      note?: string;
      isEssential?: boolean;
    },
    requestKey?: string,
  ) {
    const data = this.validatedData(userId, input);
    const creationData = { ...data, status: "ACTIVE" as const };
    if (requestKey === undefined)
      return this.prisma.clientSubscription.create({ data: creationData });

    const requestHash = createHash("sha256")
      .update(
        JSON.stringify({
          ...data,
          amount: data.amount.toString(),
        }),
      )
      .digest("hex");
    const where = { ownerUserId_requestKey: { ownerUserId: userId, requestKey } };
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.clientSubscription.create({ data: creationData });
        await tx.clientSubscriptionCreationRequest.create({
          data: { ownerUserId: userId, requestKey, requestHash, subscriptionId: created.id },
        });
        return created;
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002")
        throw error;
      const existing = await this.prisma.clientSubscriptionCreationRequest.findUnique({
        where,
        include: { subscription: true },
      });
      if (existing === null) throw error;
      if (
        existing.requestHash !== requestHash ||
        existing.subscription.ownerUserId !== userId ||
        existing.subscription.status === "ARCHIVED"
      )
        throw new ConflictException("Client subscription creation could not be replayed");
      return existing.subscription;
    }
  }

  async replace(
    userId: string,
    id: string,
    input: {
      displayName: string;
      currencyCode: string;
      amount: string;
      frequency: "MONTHLY" | "ANNUAL" | "CUSTOM_DAYS";
      customFrequencyDays?: number;
      nextBillingAt?: string;
      trialEndsAt?: string | null;
      reminderLeadDays?: number | null;
      category?: string | null;
      note?: string;
      isEssential?: boolean;
    },
  ) {
    const where = { id, ownerUserId: userId, status: { not: "ARCHIVED" as const } };
    const data = this.validatedData(userId, input);
    return this.prisma.$transaction(async (tx) => {
      const previous = await tx.clientSubscription.findFirst({
        where,
        select: { amount: true, currencyCode: true },
      });
      if (previous === null) throw new ConflictException("Client subscription is unavailable");
      const [updated] = await tx.clientSubscription.updateManyAndReturn({
        where: { ...where, ...previous },
        data,
      });
      if (updated === undefined) throw new ConflictException("Client subscription is unavailable");
      if (previous.amount !== updated.amount || previous.currencyCode !== updated.currencyCode) {
        await tx.clientSubscriptionPriceChange.create({
          data: {
            subscriptionId: id,
            previousAmount: previous.amount,
            previousCurrency: previous.currencyCode,
            amount: updated.amount,
            currencyCode: updated.currencyCode,
            changedAt: updated.updatedAt,
          },
        });
      }
      return updated;
    });
  }

  listPriceChanges(userId: string, subscriptionId: string) {
    return this.prisma.clientSubscriptionPriceChange.findMany({
      where: { subscriptionId, subscription: { ownerUserId: userId } },
      orderBy: [{ changedAt: "desc" }, { id: "desc" }],
      take: 50,
    });
  }

  private validatedData(
    userId: string,
    input: {
      displayName: string;
      currencyCode: string;
      amount: string;
      frequency: "MONTHLY" | "ANNUAL" | "CUSTOM_DAYS";
      customFrequencyDays?: number;
      nextBillingAt?: string;
      trialEndsAt?: string | null;
      reminderLeadDays?: number | null;
      category?: string | null;
      note?: string;
      isEssential?: boolean;
    },
  ) {
    const displayName = input.displayName.normalize("NFC").trim();
    const currencyCode = input.currencyCode.trim().toUpperCase();
    let amount: bigint;
    try {
      amount = BigInt(input.amount);
    } catch {
      throw new ConflictException("Client subscription is invalid");
    }

    const customFrequencyDays =
      input.frequency === "CUSTOM_DAYS" ? input.customFrequencyDays : undefined;
    const nextBillingAt = input.nextBillingAt === undefined ? null : new Date(input.nextBillingAt);
    const trialEndsAt = typeof input.trialEndsAt === "string" ? new Date(input.trialEndsAt) : null;
    const normalizedNote = input.note?.normalize("NFC").trim();
    const category = input.category?.normalize("NFC").trim().replace(/\s+/gu, " ") ?? "";

    if (
      displayName.length === 0 ||
      displayName.length > 120 ||
      !/^[A-Z]{3}$/.test(currencyCode) ||
      amount <= 0n ||
      category.length > 80 ||
      (typeof input.reminderLeadDays === "number" &&
        ![0, 1, 3, 7, 14, 30].includes(input.reminderLeadDays)) ||
      amount > 9223372036854775807n ||
      (customFrequencyDays !== undefined &&
        (!Number.isInteger(customFrequencyDays) ||
          customFrequencyDays < 1 ||
          customFrequencyDays > 2147483647)) ||
      (input.frequency === "CUSTOM_DAYS" && customFrequencyDays === undefined) ||
      (nextBillingAt !== null && Number.isNaN(nextBillingAt.getTime())) ||
      (trialEndsAt !== null &&
        (Number.isNaN(trialEndsAt.getTime()) ||
          (nextBillingAt !== null &&
            nextBillingAt.toISOString().slice(0, 10) < trialEndsAt.toISOString().slice(0, 10))))
    ) {
      throw new ConflictException("Client subscription is invalid");
    }

    return {
      ownerUserId: userId,
      displayName,
      currencyCode,
      amount,
      frequency: input.frequency,
      customFrequencyDays: customFrequencyDays ?? null,
      nextBillingAt,
      ...(input.trialEndsAt === undefined ? {} : { trialEndsAt }),
      ...(input.reminderLeadDays === undefined ? {} : { reminderLeadDays: input.reminderLeadDays }),
      ...(input.category === undefined ? {} : { category: category === "" ? null : category }),
      note: normalizedNote === "" ? null : (normalizedNote ?? null),
      ...(typeof input.isEssential === "boolean" ? { isEssential: input.isEssential } : {}),
    };
  }

  async archive(userId: string, id: string) {
    const updated = await this.prisma.clientSubscription.updateMany({
      where: { id, ownerUserId: userId, status: { not: "ARCHIVED" } },
      data: { status: "ARCHIVED" },
    });
    if (updated.count !== 1) {
      throw new ConflictException("Client subscription is unavailable");
    }
    return { id, status: "ARCHIVED" as const };
  }

  async setStatus(userId: string, id: string, status: "ACTIVE" | "PAUSED") {
    const updated = await this.prisma.clientSubscription.updateMany({
      where: { id, ownerUserId: userId, status: { not: "ARCHIVED" } },
      data: { status },
    });
    if (updated.count !== 1) {
      throw new ConflictException("Client subscription is unavailable");
    }
    return { id, status };
  }

  async linkTransaction(userId: string, subscriptionId: string, transactionId: string) {
    const subscription = await this.prisma.clientSubscription.findFirst({
      where: { id: subscriptionId, ownerUserId: userId, status: { not: "ARCHIVED" } },
      select: { id: true },
    });
    const transaction = await this.prisma.ledgerTransaction.findFirst({
      where: {
        id: transactionId,
        status: "POSTED",
        entries: { some: { account: { wallet: { ownerUserId: userId } } } },
      },
      select: { id: true },
    });
    if (subscription === null || transaction === null) {
      throw new ConflictException("Client subscription transaction is unavailable");
    }
    return this.prisma.clientSubscriptionTransaction.upsert({
      where: { subscriptionId_transactionId: { subscriptionId, transactionId } },
      create: { ownerUserId: userId, subscriptionId, transactionId },
      update: {},
    });
  }

  async listTransactions(userId: string, subscriptionId: string) {
    return this.prisma.clientSubscriptionTransaction.findMany({
      where: { ownerUserId: userId, subscriptionId, subscription: { ownerUserId: userId } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        transactionId: true,
        createdAt: true,
        transaction: { select: { description: true, currencyCode: true, effectiveAt: true } },
      },
    });
  }

  async unlinkTransaction(userId: string, subscriptionId: string, transactionId: string) {
    const removed = await this.prisma.clientSubscriptionTransaction.deleteMany({
      where: {
        ownerUserId: userId,
        subscriptionId,
        transactionId,
        subscription: { ownerUserId: userId },
      },
    });
    if (removed.count !== 1)
      throw new ConflictException("Client subscription transaction is unavailable");
    return { subscriptionId, transactionId, removed: true };
  }
}
