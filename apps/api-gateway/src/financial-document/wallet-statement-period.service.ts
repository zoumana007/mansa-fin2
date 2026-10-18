import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import {
  resolveStatementCalendar,
  statementTimeZone,
  type CalendarPeriodRequest,
} from "./wallet-statement-calendar.js";
import { statementPeriod } from "./wallet-statement-policy.js";

@Injectable()
export class WalletStatementPeriodService {
  constructor(private readonly prisma: PrismaService) {}
  async get(walletId: string) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { id: walletId },
      select: { statementTimeZone: true, statementTimeZoneVersion: true },
    });
    if (wallet === null) throw new NotFoundException("Wallet not found");
    return {
      walletId,
      timeZone: wallet.statementTimeZone,
      version: wallet.statementTimeZoneVersion,
    };
  }
  async resolve(actor: string, walletId: string, input: CalendarPeriodRequest) {
    const wallet = await this.prisma.wallet.findFirst({
      where: { id: walletId, ownerUserId: actor },
      select: { id: true, statementTimeZone: true, statementTimeZoneVersion: true },
    });
    if (wallet === null) throw new NotFoundException("Wallet not found");
    try {
      const result = resolveStatementCalendar(
        input,
        wallet.statementTimeZone,
        wallet.statementTimeZoneVersion,
      );
      statementPeriod(result.periodStart, result.periodEnd);
      return { walletId: wallet.id, ...result };
    } catch {
      throw new BadRequestException("Invalid or unfinished account calendar period");
    }
  }
  async configure(
    actor: string,
    walletId: string,
    input: { timeZone: string; expectedVersion: number; reason: string },
  ) {
    if (
      !Number.isSafeInteger(input.expectedVersion) ||
      input.expectedVersion < 1 ||
      input.expectedVersion >= 2147483647 ||
      typeof input.reason !== "string" ||
      input.reason.trim().length < 3 ||
      input.reason.length > 500
    )
      throw new BadRequestException("Invalid time zone policy revision or reason");
    let timeZone: string;
    try {
      timeZone = statementTimeZone(input.timeZone);
    } catch {
      throw new BadRequestException("Invalid account time zone");
    }
    return this.prisma.$transaction(async (database) => {
      const wallet = await database.wallet.findUnique({
        where: { id: walletId },
        select: { statementTimeZone: true, statementTimeZoneVersion: true },
      });
      if (wallet === null) throw new NotFoundException("Wallet not found");
      if (wallet.statementTimeZoneVersion !== input.expectedVersion)
        throw new ConflictException("Account calendar policy changed");
      if (wallet.statementTimeZone === timeZone)
        return { walletId, timeZone, version: wallet.statementTimeZoneVersion };
      const changed = await database.wallet.updateMany({
        where: { id: walletId, statementTimeZoneVersion: input.expectedVersion },
        data: { statementTimeZone: timeZone, statementTimeZoneVersion: { increment: 1 } },
      });
      if (changed.count !== 1) throw new ConflictException("Account calendar policy changed");
      await database.walletAudit.create({
        data: {
          walletId,
          actorUserId: actor,
          action: "wallet.statement_time_zone.updated",
          reason: input.reason,
          previousValue: {
            timeZone: wallet.statementTimeZone,
            version: wallet.statementTimeZoneVersion,
          },
          newValue: { timeZone, version: wallet.statementTimeZoneVersion + 1 },
        },
      });
      return { walletId, timeZone, version: wallet.statementTimeZoneVersion + 1 };
    });
  }
}
