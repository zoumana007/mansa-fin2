import { Injectable } from "@nestjs/common";

import { PrismaService } from "../database/prisma.service.js";
import {
  resolveCapabilityDecision,
  type CapabilityEvaluationContext,
} from "./capability-decision.js";

@Injectable()
export class CapabilityDecisionService {
  constructor(private readonly prisma: PrismaService) {}

  async evaluate(context: CapabilityEvaluationContext) {
    const definition = await this.prisma.capabilityDefinition.findFirst({
      where: { key: context.capabilityKey, status: "PUBLISHED" },
      include: { rules: { where: { status: "PUBLISHED" } } },
    });
    return resolveCapabilityDecision(definition, context);
  }
}
