import { BadRequestException, Injectable } from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../database/prisma.service.js";
import { normalizeBillingAddress } from "./billing-address.js";

@Injectable()
export class SubscriptionBillingProfileService {
  constructor(private readonly prisma: PrismaService) {}

  getSelf(userId: string, countryCode: string) {
    if (typeof countryCode !== "string" || !/^[A-Z]{2}$/.test(countryCode))
      throw new BadRequestException("Invalid billing country");
    return this.prisma.subscriptionBillingProfile.findUnique({
      where: { userId_countryCode: { userId, countryCode } },
    });
  }

  saveSelf(
    userId: string,
    input: {
      countryCode: string;
      legalName: string;
      taxIdentifier?: string | null;
      address: object;
    },
  ) {
    if (!input.legalName.trim()) throw new BadRequestException("Billing name is required");
    const address = normalizeBillingAddress(input.address, input.countryCode);
    const taxIdentifier = input.taxIdentifier?.trim() ?? "";
    const tax =
      input.taxIdentifier === undefined
        ? {}
        : { taxIdentifier: taxIdentifier === "" ? null : taxIdentifier };
    return this.prisma.subscriptionBillingProfile.upsert({
      where: { userId_countryCode: { userId, countryCode: input.countryCode } },
      create: {
        userId,
        countryCode: input.countryCode,
        legalName: input.legalName.trim(),
        ...tax,
        address: address as Prisma.InputJsonValue,
      },
      update: {
        legalName: input.legalName.trim(),
        ...tax,
        address: address as Prisma.InputJsonValue,
        active: true,
      },
    });
  }
}
