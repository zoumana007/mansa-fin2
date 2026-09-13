import { ConflictException, Injectable } from "@nestjs/common";
import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { PrismaService } from "../database/prisma.service.js";

@Injectable()
export class ProjectService {
  constructor(private readonly prisma: PrismaService, private readonly capabilities: CapabilityDecisionService) {}

  async list(userId: string, countryCode?: string) {
    await this.guard(userId, countryCode, false);
    return this.prisma.clientProject.findMany({ where: { ownerUserId: userId }, orderBy: { createdAt: "desc" } });
  }

  async create(userId: string, input: { title: string; category: string; targetAmount: string; currencyCode: string; countryCode: string; targetDate?: string }) {
    await this.guard(userId, input.countryCode, true);
    const targetAmount = BigInt(input.targetAmount);
    if (targetAmount <= 0n) throw new ConflictException("Project target must be positive");
    return this.prisma.clientProject.create({ data: { ownerUserId: userId, title: input.title.trim(), category: input.category.trim(), targetAmount, currencyCode: input.currencyCode, countryCode: input.countryCode, ...(input.targetDate === undefined ? {} : { targetDate: new Date(input.targetDate) }) } });
  }

  private async guard(userId: string, countryCode: string | undefined, creating: boolean) {
    void userId;
    const decision = await this.capabilities.evaluate({ capabilityKey: "projects", environment: "DEVELOPMENT", surface: "CLIENT", ...(countryCode === undefined ? {} : { countryCode }) });
    if (!decision.allowed || (creating && !decision.newOperationsEnabled)) throw new ConflictException("Projects are not available");
  }
}
