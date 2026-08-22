import { randomUUID } from "node:crypto";
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../database/prisma.service.js";
import type { CreateTerminalBindingDto, OpenOperatorSessionDto } from "./dto/pay-access.dto.js";
import { canAccessStore, canManageBindings, isActiveMembership } from "./pay-access-policy.js";

@Injectable()
export class PayAccessService {
  constructor(private readonly prisma: PrismaService) {}

  listOrganizations(userId: string) {
    return this.prisma.organizationMember.findMany({
      where: {
        userId,
        status: "ACTIVE",
        revokedAt: null,
        validFrom: { lte: new Date() },
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        organization: { status: "ACTIVE" },
      },
      include: { organization: true, storeScopes: { include: { store: true } } },
      orderBy: { createdAt: "asc" },
    });
  }

  async listStores(organizationId: string, environment: string, userId: string) {
    const members = await this.activeMemberships(this.prisma, organizationId, environment, userId);
    const member = members[0];
    if (member === undefined) throw new NotFoundException("Organization not found");
    return this.prisma.store.findMany({
      where: {
        organizationId,
        environment,
        ...(member.scopeType === "ORGANIZATION"
          ? {}
          : { id: { in: member.storeScopes.map(({ storeId }) => storeId) } }),
      },
      orderBy: { name: "asc" },
    });
  }

  async listRegisters(organizationId: string, environment: string, userId: string) {
    const members = await this.activeMemberships(this.prisma, organizationId, environment, userId);
    const member = members[0];
    if (member === undefined) throw new NotFoundException("Organization not found");
    return this.prisma.posRegister.findMany({
      where: {
        organizationId,
        environment,
        ...(member.scopeType === "ORGANIZATION"
          ? {}
          : { storeId: { in: member.storeScopes.map(({ storeId }) => storeId) } }),
      },
      orderBy: { name: "asc" },
    });
  }

  async listTerminals(organizationId: string, environment: string, userId: string) {
    const members = await this.activeMemberships(this.prisma, organizationId, environment, userId);
    const member = members[0];
    if (member === undefined) throw new NotFoundException("Organization not found");
    const global = member.scopeType === "ORGANIZATION";
    const stores = member.storeScopes.map(({ storeId }) => storeId);
    const now = new Date();
    return this.prisma.terminal.findMany({
      where: {
        organizationId,
        environment,
        ...(global
          ? {}
          : {
              bindings: {
                some: {
                  status: "ACTIVE",
                  revokedAt: null,
                  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
                  register: { storeId: { in: stores } },
                },
              },
            }),
      },
      orderBy: { createdAt: "asc" },
    });
  }

  createBinding(
    organizationId: string,
    environment: string,
    input: CreateTerminalBindingDto,
    userId: string,
  ) {
    return this.runMutation(() =>
      this.prisma.$transaction(
        async (database) => {
          const [register, terminal] = await Promise.all([
            database.posRegister.findFirst({
              where: {
                id: input.registerId,
                organizationId,
                environment,
                status: "ACTIVE",
                store: { status: "ACTIVE" },
              },
            }),
            database.terminal.findFirst({
              where: { id: input.terminalId, organizationId, environment },
            }),
          ]);
          if (register === null || terminal === null)
            throw new NotFoundException("Pay resource not found");
          const member = await this.requireMember(
            database,
            organizationId,
            environment,
            userId,
            register.storeId,
          );
          if (!canManageBindings(member.role))
            throw new ForbiddenException("Binding management is not permitted");
          if (terminal.status === "RETIRED" || terminal.trustStatus === "REVOKED")
            throw new ConflictException("Terminal is unavailable");
          if (input.expiresAt !== undefined && new Date(input.expiresAt) <= new Date())
            throw new ConflictException("Binding expiry must be in the future");
          const created = await database.terminalBinding.create({
            data: {
              publicReference: `bind_${randomUUID().replaceAll("-", "")}`,
              organizationId,
              registerId: register.id,
              terminalId: terminal.id,
              status: "PENDING",
              environment,
              expiresAt: input.expiresAt === undefined ? null : new Date(input.expiresAt),
              createdByUserId: userId,
            },
          });
          await this.audit(
            database,
            organizationId,
            environment,
            userId,
            "pay.terminal.binding.create",
            "TerminalBinding",
            created.id,
            null,
            { status: created.status, registerId: register.id, terminalId: terminal.id },
          );
          return created;
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }

  revokeBinding(
    organizationId: string,
    environment: string,
    bindingId: string,
    reason: string,
    userId: string,
  ) {
    return this.runMutation(() =>
      this.prisma.$transaction(
        async (database) => {
          const binding = await database.terminalBinding.findFirst({
            where: { id: bindingId, organizationId, environment },
            include: { register: { select: { storeId: true } } },
          });
          if (binding === null) throw new NotFoundException("Terminal binding not found");
          const member = await this.requireMember(
            database,
            organizationId,
            environment,
            userId,
            binding.register.storeId,
          );
          if (!canManageBindings(member.role))
            throw new ForbiddenException("Binding management is not permitted");
          if (binding.status === "REVOKED" || binding.status === "EXPIRED")
            throw new ConflictException("Terminal binding is not active");
          const revoked = await database.terminalBinding.update({
            where: { id: binding.id },
            data: { status: "REVOKED", revokedAt: new Date(), version: { increment: 1 } },
          });
          const activeSessions = await database.operatorSession.findMany({
            where: { terminalBindingId: binding.id, status: "ACTIVE" },
            select: { id: true },
          });
          const revokedAt = new Date();
          await database.operatorSession.updateMany({
            where: { terminalBindingId: binding.id, status: "ACTIVE" },
            data: { status: "REVOKED", revokedAt, version: { increment: 1 } },
          });
          if (activeSessions.length > 0)
            await database.payFoundationAudit.createMany({
              data: activeSessions.map(({ id }) => ({
                organizationId,
                environment,
                actorUserId: userId,
                action: "pay.operator.session.revoke",
                targetType: "OperatorSession",
                targetId: id,
                previousValue: { status: "ACTIVE" },
                newValue: { status: "REVOKED", cause: "TERMINAL_BINDING_REVOKED" },
                reason,
              })),
            });
          await this.audit(
            database,
            organizationId,
            environment,
            userId,
            "pay.terminal.binding.revoke",
            "TerminalBinding",
            binding.id,
            { status: binding.status },
            { status: revoked.status },
            reason,
          );
          return revoked;
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }

  openSession(
    organizationId: string,
    environment: string,
    input: OpenOperatorSessionDto,
    userId: string,
  ) {
    return this.runMutation(() =>
      this.prisma.$transaction(
        async (database) => {
          const register = await database.posRegister.findFirst({
            where: {
              id: input.registerId,
              organizationId,
              environment,
              status: "ACTIVE",
              store: { status: "ACTIVE" },
            },
          });
          if (register === null) throw new NotFoundException("Register not found");
          const member = await this.requireMember(
            database,
            organizationId,
            environment,
            userId,
            register.storeId,
          );
          const expiresAt = new Date(input.expiresAt);
          const now = new Date();
          if (
            expiresAt <= now ||
            expiresAt.getTime() > now.getTime() + 12 * 60 * 60 * 1000 ||
            (member.expiresAt !== null && expiresAt > member.expiresAt)
          )
            throw new ConflictException("Operator session expiry exceeds its authority");
          if (input.terminalBindingId !== undefined) {
            const binding = await database.terminalBinding.findFirst({
              where: {
                id: input.terminalBindingId,
                organizationId,
                environment,
                registerId: register.id,
                status: "ACTIVE",
                revokedAt: null,
                OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
                terminal: { trustStatus: "TRUSTED", status: "READY" },
              },
            });
            if (binding === null) throw new NotFoundException("Terminal binding not found");
            if (binding.expiresAt !== null && expiresAt > binding.expiresAt)
              throw new ConflictException("Operator session expiry exceeds terminal binding");
          }
          const expiredSessions = await database.operatorSession.findMany({
            where: {
              status: "ACTIVE",
              expiresAt: { lte: now },
              OR: [{ memberId: member.id }, { registerId: register.id }],
            },
            select: { id: true },
          });
          if (expiredSessions.length > 0) {
            await database.operatorSession.updateMany({
              where: { id: { in: expiredSessions.map(({ id }) => id) }, status: "ACTIVE" },
              data: { status: "EXPIRED", version: { increment: 1 } },
            });
            await database.payFoundationAudit.createMany({
              data: expiredSessions.map(({ id }) => ({
                organizationId,
                environment,
                actorUserId: userId,
                action: "pay.operator.session.expire",
                targetType: "OperatorSession",
                targetId: id,
                previousValue: { status: "ACTIVE" },
                newValue: { status: "EXPIRED" },
              })),
            });
          }
          const session = await database.operatorSession.create({
            data: {
              publicReference: `ops_${randomUUID().replaceAll("-", "")}`,
              organizationId,
              memberId: member.id,
              registerId: register.id,
              storeId: register.storeId,
              terminalBindingId: input.terminalBindingId ?? null,
              environment,
              expiresAt,
            },
          });
          await this.audit(
            database,
            organizationId,
            environment,
            userId,
            "pay.operator.session.open",
            "OperatorSession",
            session.id,
            null,
            { status: session.status, registerId: register.id },
          );
          return session;
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }

  closeSession(sessionId: string, reason: string, userId: string) {
    return this.runMutation(() =>
      this.prisma.$transaction(
        async (database) => {
          const session = await database.operatorSession.findFirst({
            where: { id: sessionId, member: { userId } },
          });
          if (session === null) throw new NotFoundException("Operator session not found");
          if (session.status !== "ACTIVE")
            throw new ConflictException("Operator session is not active");
          const closed = await database.operatorSession.update({
            where: { id: session.id },
            data: { status: "CLOSED", closedAt: new Date(), version: { increment: 1 } },
          });
          await this.audit(
            database,
            session.organizationId,
            session.environment,
            userId,
            "pay.operator.session.close",
            "OperatorSession",
            session.id,
            { status: session.status },
            { status: closed.status },
            reason,
          );
          return closed;
        },
        { isolationLevel: "Serializable" },
      ),
    );
  }

  async requireActiveSession(
    database: Prisma.TransactionClient | PrismaService,
    sessionId: string,
    organizationId: string,
    environment: string,
    userId: string,
  ) {
    const now = new Date();
    const session = await database.operatorSession.findFirst({
      where: {
        id: sessionId,
        organizationId,
        environment,
        status: "ACTIVE",
        expiresAt: { gt: now },
        member: {
          userId,
          status: "ACTIVE",
          revokedAt: null,
          validFrom: { lte: now },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          organization: { status: "ACTIVE" },
        },
        register: { status: "ACTIVE", store: { status: "ACTIVE" } },
      },
      include: {
        member: { include: { storeScopes: { select: { storeId: true } } } },
        register: true,
        terminalBinding: { include: { terminal: true } },
      },
    });
    if (session === null) throw new NotFoundException("Operator session not found");
    if (
      session.member.scopeType !== "ORGANIZATION" &&
      !canAccessStore(session.member.storeScopes, session.storeId)
    )
      throw new NotFoundException("Operator session not found");
    if (
      session.terminalBinding !== null &&
      (session.terminalBinding.status !== "ACTIVE" ||
        session.terminalBinding.revokedAt !== null ||
        (session.terminalBinding.expiresAt !== null && session.terminalBinding.expiresAt <= now) ||
        session.terminalBinding.terminal.trustStatus !== "TRUSTED" ||
        session.terminalBinding.terminal.status !== "READY")
    )
      throw new NotFoundException("Operator session not found");
    return session;
  }

  private async activeMemberships(
    database: Prisma.TransactionClient | PrismaService,
    organizationId: string,
    environment: string,
    userId: string,
  ) {
    const members = await database.organizationMember.findMany({
      where: { organizationId, environment, userId },
      include: {
        organization: { select: { status: true } },
        storeScopes: { select: { storeId: true } },
      },
    });
    const active = members.filter(
      (member) => member.organization.status === "ACTIVE" && isActiveMembership(member),
    );
    if (active.length === 0) throw new NotFoundException("Organization not found");
    return active;
  }

  private async requireMember(
    database: Prisma.TransactionClient | PrismaService,
    organizationId: string,
    environment: string,
    userId: string,
    storeId: string,
  ) {
    const members = await this.activeMemberships(database, organizationId, environment, userId);
    const member = members[0];
    if (member === undefined) throw new NotFoundException("Organization not found");
    if (member.scopeType !== "ORGANIZATION" && !canAccessStore(member.storeScopes, storeId))
      throw new NotFoundException("Organization not found");
    return member;
  }

  private audit(
    database: Prisma.TransactionClient,
    organizationId: string,
    environment: string,
    actorUserId: string,
    action: string,
    targetType: string,
    targetId: string,
    previousValue: Prisma.InputJsonValue | null,
    newValue: Prisma.InputJsonValue | null,
    reason?: string,
  ) {
    return database.payFoundationAudit.create({
      data: {
        organizationId,
        environment,
        actorUserId,
        action,
        targetType,
        targetId,
        ...(previousValue === null ? {} : { previousValue }),
        ...(newValue === null ? {} : { newValue }),
        reason: reason ?? null,
      },
    });
  }

  private async runMutation<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034")
        throw new ConflictException("MANSA Pay access was modified concurrently; retry safely");
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002")
        throw new ConflictException(
          "MANSA Pay access already has an active conflicting assignment",
        );
      throw error;
    }
  }
}
