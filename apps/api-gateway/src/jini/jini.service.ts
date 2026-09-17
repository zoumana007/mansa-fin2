import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import type { JiniContextInput, SupportContextEnvelope } from "./jini-context.js";

@Injectable()
export class JiniService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveClientContext(
    userId: string,
    input: JiniContextInput,
  ): Promise<SupportContextEnvelope> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { countryCode: true },
    });
    if (user === null) throw new NotFoundException("Authenticated user not found");
    if (user.countryCode === null)
      throw new BadRequestException("Jini context requires account country");

    const envelope: SupportContextEnvelope = {
      schemaVersion: 1,
      surface: "CLIENT_MOBILE",
      route: input.route,
      language: input.language,
      countryCode: user.countryCode,
      appVersion: input.appVersion,
      resolvedAt: new Date().toISOString(),
      ...(input.productKey === undefined ? {} : { productKey: input.productKey }),
    };

    await this.prisma.accessAudit.create({
      data: {
        actorUserId: userId,
        action: "jini.context.resolved",
        targetType: "JINI_CONTEXT",
        targetId: userId,
        newValue: {
          schemaVersion: envelope.schemaVersion,
          surface: envelope.surface,
          route: envelope.route,
          language: envelope.language,
          appVersion: envelope.appVersion,
          ...(envelope.productKey === undefined ? {} : { productKey: envelope.productKey }),
        },
      },
    });
    return envelope;
  }
}
