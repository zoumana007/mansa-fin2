import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";

@Injectable()
export class RequestExpiryPolicyService {
  constructor(private readonly prisma: PrismaService) {}

  async read(database: Prisma.TransactionClient = this.prisma) {
    const policy = await database.clientRequestExpiryPolicy.findUnique({
      where: { id: "default" },
    });
    if (policy === null) throw new ServiceUnavailableException("Request expiry policy unavailable");
    const { requestDays, shareDays, version, updatedAt } = policy;
    return { requestDays, shareDays, version, updatedAt };
  }

  update(
    input: { requestDays: number; shareDays: number; version: number; reason: string },
    actorUserId: string,
  ) {
    const reason = input.reason.trim();
    if (
      [input.requestDays, input.shareDays].some(
        (days) => !Number.isInteger(days) || days < 1 || days > 90,
      ) ||
      reason.length < 5 ||
      reason.length > 500
    )
      throw new BadRequestException("Invalid expiry policy");
    return this.prisma.$transaction(async (database) => {
      const previous = await this.read(database);
      if (previous.version !== input.version)
        throw new ConflictException("The expiry policy changed; reload it");
      const [updated] = await database.clientRequestExpiryPolicy.updateManyAndReturn({
        where: { id: "default", version: input.version },
        data: {
          requestDays: input.requestDays,
          shareDays: input.shareDays,
          version: { increment: 1 },
        },
      });
      if (updated === undefined)
        throw new ConflictException("The expiry policy changed; reload it");
      await database.accessAudit.create({
        data: {
          actorUserId,
          action: "transfer.request-expiry.update",
          targetType: "client_request_expiry_policy",
          targetId: "default",
          reason,
          previousValue: {
            requestDays: previous.requestDays,
            shareDays: previous.shareDays,
            version: previous.version,
          },
          newValue: {
            requestDays: updated.requestDays,
            shareDays: updated.shareDays,
            version: updated.version,
          },
        },
      });
      return updated;
    });
  }
}
