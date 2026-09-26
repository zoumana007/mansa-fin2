import { Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../database/prisma.service.js";

@Injectable()
export class SubscriptionBillingProfileService {
  constructor(private readonly prisma: PrismaService) {}

  getSelf(userId: string, countryCode: string) {
    return this.prisma.subscriptionBillingProfile.findUnique({ where: { userId_countryCode: { userId, countryCode } } });
  }

  saveSelf(userId: string, input: { countryCode: string; legalName: string; taxIdentifier?: string; address: object }) {
    return this.prisma.subscriptionBillingProfile.upsert({
      where: { userId_countryCode: { userId, countryCode: input.countryCode } },
      create: { userId, countryCode: input.countryCode, legalName: input.legalName.trim(), ...(input.taxIdentifier === undefined ? {} : { taxIdentifier: input.taxIdentifier.trim() || null }), address: input.address as Prisma.InputJsonValue },
      update: { legalName: input.legalName.trim(), ...(input.taxIdentifier === undefined ? {} : { taxIdentifier: input.taxIdentifier.trim() || null }), address: input.address as Prisma.InputJsonValue, active: true },
    });
  }
}
