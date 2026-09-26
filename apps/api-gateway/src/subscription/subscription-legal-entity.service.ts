import { ConflictException, Injectable } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";

export interface SaveSubscriptionLegalEntityInput {
  ownerType: string;
  ownerReference: string;
  countryCode: string;
  legalName: string;
  taxIdentifier?: string;
  address: Record<string, unknown>;
  legalMentions?: string;
  active: boolean;
}

/**
 * Holds issuer data used only for future document snapshots. Updating it never
 * mutates an invoice that was already issued.
 */
@Injectable()
export class SubscriptionLegalEntityService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.subscriptionLegalEntity.findMany({
      orderBy: [{ countryCode: "asc" }, { updatedAt: "desc" }],
      take: 200,
    });
  }

  async save(input: SaveSubscriptionLegalEntityInput) {
    const ownerType = input.ownerType.trim();
    const ownerReference = input.ownerReference.trim();
    const countryCode = input.countryCode.trim().toUpperCase();
    const legalName = input.legalName.trim();
    const taxIdentifier = input.taxIdentifier?.trim() || null;
    const legalMentions = input.legalMentions?.trim() || null;
    if (input.active && Object.keys(input.address).length === 0)
      throw new ConflictException("An active legal entity requires a postal address");

    return this.prisma.subscriptionLegalEntity.upsert({
      where: { ownerType_ownerReference_countryCode: { ownerType, ownerReference, countryCode } },
      create: { ownerType, ownerReference, countryCode, legalName, taxIdentifier, address: input.address as Prisma.InputJsonValue, legalMentions, active: input.active },
      update: { legalName, taxIdentifier, address: input.address as Prisma.InputJsonValue, legalMentions, active: input.active },
    });
  }
}
