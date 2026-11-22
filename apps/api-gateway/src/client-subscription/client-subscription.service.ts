import { ConflictException, Injectable } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";

@Injectable()
export class ClientSubscriptionService {
  constructor(private readonly prisma: PrismaService) {}
  list(userId: string) {
    return this.prisma.clientSubscription.findMany({
      where: { ownerUserId: userId, status: { not: "ARCHIVED" } },
      orderBy: [{ nextBillingAt: "asc" }, { updatedAt: "desc" }],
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
      note?: string;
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
    const normalizedNote = input.note?.normalize("NFC").trim();

    if (
      displayName.length === 0 ||
      displayName.length > 120 ||
      !/^[A-Z]{3}$/.test(currencyCode) ||
      amount <= 0n ||
      (customFrequencyDays !== undefined &&
        (!Number.isInteger(customFrequencyDays) || customFrequencyDays < 1)) ||
      (input.frequency === "CUSTOM_DAYS" && customFrequencyDays === undefined) ||
      (nextBillingAt !== null && Number.isNaN(nextBillingAt.getTime()))
    ) {
      throw new ConflictException("Client subscription is invalid");
    }

    return this.prisma.clientSubscription.create({
      data: {
        ownerUserId: userId,
        displayName,
        currencyCode,
        amount,
        frequency: input.frequency,
        customFrequencyDays: customFrequencyDays ?? null,
        nextBillingAt,
        note: normalizedNote === "" ? null : (normalizedNote ?? null),
        status: "ACTIVE",
      },
    });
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
}
