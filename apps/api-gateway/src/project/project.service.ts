import { ConflictException, Injectable } from "@nestjs/common";
import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { PrismaService } from "../database/prisma.service.js";
import { WalletService } from "../wallet/wallet.service.js";
import { canTransitionProject } from "./project-policy.js";
import { calculateProjectPlan } from "./project-calculator.js";

@Injectable()
export class ProjectService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capabilities: CapabilityDecisionService,
    private readonly wallets: WalletService = undefined as never,
  ) {}

  async list(userId: string, countryCode?: string) {
    await this.guard("projects", countryCode, false, false);
    return this.prisma.clientProject.findMany({
      where: { ownerUserId: userId },
      orderBy: { createdAt: "desc" },
    });
  }

  async transition(
    userId: string,
    projectId: string,
    status: "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED" | "ARCHIVED",
  ) {
    const project = await this.prisma.clientProject.findFirst({
      where: { id: projectId, ownerUserId: userId },
    });
    if (project === null || !canTransitionProject(project.status, status))
      throw new ConflictException("Project status cannot transition");
    await this.guard("projects", project.countryCode, false, true);
    return this.prisma.$transaction(async (database) => {
      const updated = await database.clientProject.update({
        where: { id: project.id },
        data: { status, statusChangedAt: new Date() },
      });
      await database.clientProjectAudit.create({
        data: {
          projectId: project.id,
          actorUserId: userId,
          action: "project.status.changed",
          fromStatus: project.status,
          toStatus: status,
        },
      });
      return updated;
    });
  }

  async history(userId: string, projectId: string) {
    const project = await this.prisma.clientProject.findFirst({
      where: { id: projectId, ownerUserId: userId },
      select: { id: true, countryCode: true },
    });
    if (project === null) throw new ConflictException("Project was not found");
    await this.guard("projects", project.countryCode, false, true);
    return this.prisma.clientProjectAudit.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "desc" },
      select: { action: true, fromStatus: true, toStatus: true, createdAt: true },
      take: 100,
    });
  }

  async listReminders(userId: string, projectId: string) {
    const project = await this.ownedProject(userId, projectId);
    await this.guard("projectDeadlines", project.countryCode, false, true);
    return this.prisma.clientProjectReminder.findMany({
      where: { projectId: project.id },
      orderBy: { scheduledAt: "asc" },
    });
  }

  async createReminder(
    userId: string,
    projectId: string,
    input: { title: string; scheduledAt: string },
  ) {
    const project = await this.ownedProject(userId, projectId);
    await this.guard("projectDeadlines", project.countryCode, false, true);
    const scheduledAt = new Date(input.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt <= new Date())
      throw new ConflictException("Reminder date must be in the future");
    return this.prisma.$transaction(async (database) => {
      const reminder = await database.clientProjectReminder.create({
        data: { projectId: project.id, title: input.title.trim(), scheduledAt },
      });
      await database.clientProjectAudit.create({
        data: { projectId: project.id, actorUserId: userId, action: "project.reminder.created" },
      });
      return reminder;
    });
  }

  async dismissReminder(userId: string, projectId: string, reminderId: string) {
    const project = await this.ownedProject(userId, projectId);
    await this.guard("projectDeadlines", project.countryCode, false, true);
    const reminder = await this.prisma.clientProjectReminder.findFirst({
      where: { id: reminderId, projectId: project.id },
    });
    if (reminder?.status !== "PENDING") throw new ConflictException("Reminder cannot be dismissed");
    return this.prisma.$transaction(async (database) => {
      const updated = await database.clientProjectReminder.update({
        where: { id: reminder.id },
        data: { status: "DISMISSED" },
      });
      await database.clientProjectAudit.create({
        data: { projectId: project.id, actorUserId: userId, action: "project.reminder.dismissed" },
      });
      return updated;
    });
  }

  async deadlines(userId: string, projectId: string) {
    const project = await this.ownedProject(userId, projectId);
    await this.guard("projectDeadlines", project.countryCode, false, true);
    return this.prisma.clientProjectDeadline.findMany({
      where: { projectId: project.id },
      orderBy: { scheduledAt: "asc" },
    });
  }

  async createDeadline(
    userId: string,
    projectId: string,
    input: {
      title: string;
      plannedAmount: string;
      currencyCode: string;
      scheduledAt: string;
      reminderAt?: string;
    },
  ) {
    const project = await this.ownedProject(userId, projectId);
    await this.guard("projectDeadlines", project.countryCode, true, false);
    const scheduledAt = new Date(input.scheduledAt);
    const reminderAt = input.reminderAt === undefined ? undefined : new Date(input.reminderAt);
    if (
      BigInt(input.plannedAmount) <= 0n ||
      Number.isNaN(scheduledAt.getTime()) ||
      scheduledAt <= new Date() ||
      (reminderAt !== undefined &&
        (Number.isNaN(reminderAt.getTime()) || reminderAt >= scheduledAt))
    )
      throw new ConflictException("Deadline inputs are invalid");
    return this.prisma.$transaction(async (database) => {
      const deadline = await database.clientProjectDeadline.create({
        data: {
          projectId: project.id,
          title: input.title.trim(),
          plannedAmount: BigInt(input.plannedAmount),
          currencyCode: input.currencyCode,
          scheduledAt,
          ...(reminderAt === undefined ? {} : { reminderAt }),
        },
      });
      await database.clientProjectAudit.create({
        data: { projectId: project.id, actorUserId: userId, action: "project.deadline.created" },
      });
      return deadline;
    });
  }

  async setDeadlineStatus(
    userId: string,
    projectId: string,
    deadlineId: string,
    status: "COMPLETED" | "CANCELLED",
  ) {
    const project = await this.ownedProject(userId, projectId);
    await this.guard("projectDeadlines", project.countryCode, false, true);
    const deadline = await this.prisma.clientProjectDeadline.findFirst({
      where: { id: deadlineId, projectId: project.id },
    });
    if (deadline?.status !== "PLANNED") throw new ConflictException("Deadline cannot transition");
    return this.prisma.$transaction(async (database) => {
      const updated = await database.clientProjectDeadline.update({
        where: { id: deadline.id },
        data: { status },
      });
      await database.clientProjectAudit.create({
        data: {
          projectId: project.id,
          actorUserId: userId,
          action: `project.deadline.${status.toLowerCase()}`,
        },
      });
      return updated;
    });
  }

  async checklist(userId: string, projectId: string) {
    const project = await this.ownedProject(userId, projectId);
    await this.guard("projectChecklist", project.countryCode, false, true);
    return this.prisma.clientProjectChecklistItem.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "asc" },
    });
  }

  async createChecklistItem(userId: string, projectId: string, title: string) {
    const project = await this.ownedProject(userId, projectId);
    await this.guard("projectChecklist", project.countryCode, false, true);
    return this.prisma.$transaction(async (database) => {
      const item = await database.clientProjectChecklistItem.create({
        data: { projectId: project.id, title: title.trim() },
      });
      await database.clientProjectAudit.create({
        data: {
          projectId: project.id,
          actorUserId: userId,
          action: "project.checklist_item.created",
        },
      });
      return item;
    });
  }

  async setChecklistItemCompleted(
    userId: string,
    projectId: string,
    itemId: string,
    completed: boolean,
  ) {
    const project = await this.ownedProject(userId, projectId);
    await this.guard("projectChecklist", project.countryCode, false, true);
    const item = await this.prisma.clientProjectChecklistItem.findFirst({
      where: { id: itemId, projectId: project.id },
    });
    if (item === null) throw new ConflictException("Checklist item was not found");
    return this.prisma.$transaction(async (database) => {
      const updated = await database.clientProjectChecklistItem.update({
        where: { id: item.id },
        data: { completedAt: completed ? new Date() : null },
      });
      await database.clientProjectAudit.create({
        data: {
          projectId: project.id,
          actorUserId: userId,
          action: completed
            ? "project.checklist_item.completed"
            : "project.checklist_item.reopened",
        },
      });
      return updated;
    });
  }

  async create(
    userId: string,
    input: {
      title: string;
      category: string;
      targetAmount: string;
      currencyCode: string;
      countryCode: string;
      targetDate?: string;
      priority?: number;
      notes?: string;
    },
  ) {
    await this.guard("projects", input.countryCode, true, false);
    const targetAmount = BigInt(input.targetAmount);
    if (targetAmount <= 0n) throw new ConflictException("Project target must be positive");
    const targetDate = input.targetDate === undefined ? undefined : new Date(input.targetDate);
    if (
      targetDate !== undefined &&
      (Number.isNaN(targetDate.getTime()) || targetDate <= new Date())
    )
      throw new ConflictException("Project target date must be in the future");
    if (
      input.priority !== undefined &&
      (!Number.isInteger(input.priority) || input.priority < 1 || input.priority > 5)
    )
      throw new ConflictException("Project priority must be between 1 and 5");
    return this.prisma.$transaction(async (database) => {
      const project = await database.clientProject.create({
        data: {
          ownerUserId: userId,
          title: input.title.trim(),
          category: input.category.trim(),
          targetAmount,
          currencyCode: input.currencyCode,
          countryCode: input.countryCode,
          ...(targetDate === undefined ? {} : { targetDate }),
          ...(input.priority === undefined ? {} : { priority: input.priority }),
          ...(input.notes === undefined ? {} : { notes: input.notes.trim() || null }),
        },
      });
      await database.clientProjectAudit.create({
        data: {
          projectId: project.id,
          actorUserId: userId,
          action: "project.created",
          toStatus: project.status,
        },
      });
      return project;
    });
  }

  async calculate(
    userId: string,
    input: {
      targetAmount: string;
      currentAmount: string;
      targetDate: string;
      countryCode?: string;
    },
  ) {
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

  async purchasePlan(
    userId: string,
    input: { walletId: string; targetAmount: string; targetDate: string },
  ) {
    const wallet = await this.wallets.getSelf(input.walletId, userId);
    const balance = await this.wallets.getSelfBalance(input.walletId, userId);
    await this.guard("purchasePlanner", wallet.countryCode, false, false);
    try {
      const availableAmount = BigInt(balance.availableBalance);
      const targetAmount = BigInt(input.targetAmount);
      return {
        availableAmount: availableAmount.toString(),
        canBuyNow: availableAmount >= targetAmount,
        savingsPlan: calculateProjectPlan({
          currentAmount: availableAmount,
          targetAmount,
          targetDate: new Date(input.targetDate),
        }),
      };
    } catch {
      throw new ConflictException("Purchase plan inputs are invalid");
    }
  }

  private async guard(
    capabilityKey: string,
    countryCode: string | undefined,
    creating: boolean,
    servicing: boolean,
  ) {
    const decision = await this.capabilities.evaluate({
      capabilityKey,
      environment: "DEVELOPMENT",
      surface: "CLIENT",
      ...(countryCode === undefined ? {} : { countryCode }),
    });
    if (
      !decision.allowed ||
      (creating && !decision.newOperationsEnabled) ||
      (servicing && !decision.servicingEnabled)
    ) {
      throw new ConflictException("This project capability is not available");
    }
  }

  private async ownedProject(userId: string, projectId: string) {
    const project = await this.prisma.clientProject.findFirst({
      where: { id: projectId, ownerUserId: userId },
      select: { id: true, countryCode: true },
    });
    if (project === null) throw new ConflictException("Project was not found");
    return project;
  }
}
