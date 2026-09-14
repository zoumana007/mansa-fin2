import { ConflictException, Injectable } from "@nestjs/common";
import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { canTransitionProject } from "./project-policy.js";
import { calculateProjectPlan } from "./project-calculator.js";

@Injectable()
export class ProjectService {
  constructor(private readonly prisma: PrismaService, private readonly capabilities: CapabilityDecisionService) {}

  async list(userId: string, countryCode?: string) {
    await this.guard("projects", countryCode, false, false);
    return this.prisma.clientProject.findMany({ where: { ownerUserId: userId }, orderBy: { createdAt: "desc" } });
  }

  async transition(userId: string, projectId: string, status: "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED" | "ARCHIVED") {
    const project = await this.prisma.clientProject.findFirst({ where: { id: projectId, ownerUserId: userId } });
    if (project === null || !canTransitionProject(project.status, status)) throw new ConflictException("Project status cannot transition");
    await this.guard("projects", project.countryCode, false, true);
    return this.prisma.clientProject.update({ where: { id: project.id }, data: { status } });
  }

  async create(userId: string, input: { title: string; category: string; targetAmount: string; currencyCode: string; countryCode: string; targetDate?: string }) {
    await this.guard("projects", input.countryCode, true, false);
    const targetAmount = BigInt(input.targetAmount);
    if (targetAmount <= 0n) throw new ConflictException("Project target must be positive");
    const targetDate = input.targetDate === undefined ? undefined : new Date(input.targetDate);
    if (targetDate !== undefined && (Number.isNaN(targetDate.getTime()) || targetDate <= new Date())) throw new ConflictException("Project target date must be in the future");
    return this.prisma.clientProject.create({ data: { ownerUserId: userId, title: input.title.trim(), category: input.category.trim(), targetAmount, currencyCode: input.currencyCode, countryCode: input.countryCode, ...(targetDate === undefined ? {} : { targetDate }) } });
  }

  async calculate(userId: string, input: { targetAmount: string; currentAmount: string; targetDate: string; countryCode?: string }) {
    void userId;
    await this.guard("projectCalculator", input.countryCode, false, false);
    try {
      return calculateProjectPlan({
        currentAmount: BigInt(input.currentAmount),
        targetAmount: BigInt(input.targetAmount),
        targetDate: new Date(input.targetDate),
      });
    } catch {
      throw new ConflictException("Project plan inputs are invalid");
    }
  }

  private async guard(capabilityKey: string, countryCode: string | undefined, creating: boolean, servicing: boolean) {
    const decision = await this.capabilities.evaluate({ capabilityKey, environment: "DEVELOPMENT", surface: "CLIENT", ...(countryCode === undefined ? {} : { countryCode }) });
    if (!decision.allowed || (creating && !decision.newOperationsEnabled) || (servicing && !decision.servicingEnabled)) {
      throw new ConflictException("This project capability is not available");
    }
  }
}
