import { ForbiddenException, Injectable } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import { PrismaService } from "../database/prisma.service.js";
import {
  AUTHENTICATED_ONLY_KEY,
  IS_PUBLIC_KEY,
  PERMISSION_SCOPE_KEY,
  REQUIRED_ENTITLEMENTS_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from "./access.decorators.js";
import { hasEveryPermission } from "./access-policy.js";
import type { AuthenticatedRequest } from "./authenticated-request.js";
import { hasActiveEntitlements } from "./entitlement-policy.js";

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const required =
      this.reflector.getAllAndOverride<string[] | undefined>(REQUIRED_PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    const authenticatedOnly = this.reflector.getAllAndOverride<boolean>(AUTHENTICATED_ONLY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (authenticatedOnly && required.length === 0) return true;
    if (required.length === 0) throw new ForbiddenException("Permission policy is missing");

    const { userId } = context.switchToHttp().getRequest<AuthenticatedRequest>().authentication;
    const permissionScope = this.reflector.getAllAndOverride<"SELF" | undefined>(
      PERMISSION_SCOPE_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredEntitlements =
      this.reflector.getAllAndOverride<string[] | undefined>(REQUIRED_ENTITLEMENTS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    const now = new Date();
    const assignments = await this.prisma.roleAssignment.findMany({
      where: {
        userId,
        OR:
          permissionScope === "SELF"
            ? [
                { scopeType: "GLOBAL" },
                { scopeType: "SELF", scopeId: null },
                { scopeType: "SELF", scopeId: userId },
              ]
            : [{ scopeType: "GLOBAL" }],
        revokedAt: null,
        validFrom: { lte: now },
        AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
        role: { status: "ACTIVE" },
      },
      select: {
        role: { select: { permissions: { select: { permission: { select: { code: true } } } } } },
      },
    });
    const granted = new Set(
      assignments.flatMap(({ role }) => role.permissions.map(({ permission }) => permission.code)),
    );
    if (!hasEveryPermission(granted, required)) throw new ForbiddenException();
    if (requiredEntitlements.length > 0) {
      const agent = await this.prisma.cashAgent.findUnique({ where: { ownerUserId: userId } });
      if (agent?.status !== "ACTIVE") throw new ForbiddenException("Agent access is unavailable");
      const grants = await this.prisma.entitlementGrant.findMany({
        where: {
          userId,
          code: { in: requiredEntitlements },
        },
        select: {
          code: true,
          countryCode: true,
          environment: true,
          validFrom: true,
          expiresAt: true,
          revokedAt: true,
        },
      });
      if (
        !hasActiveEntitlements(
          grants,
          requiredEntitlements,
          { countryCode: agent.countryCode, environment: agent.environment },
          now,
        )
      )
        throw new ForbiddenException("Required entitlement is missing");
    }
    return true;
  }
}
