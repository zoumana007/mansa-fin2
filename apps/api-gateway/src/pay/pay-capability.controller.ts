import { Body, Controller, Param, ParseUUIDPipe, Post, Put, Query, Req } from "@nestjs/common";
import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  ConfigurePayMethodCapabilityDto,
  CreatePayEntitlementDto,
  PayEntitlementTransitionDto,
} from "./dto/pay-capability.dto.js";
import { PayEnvironmentQueryDto } from "./dto/pay-access.dto.js";
import { PayCapabilityService } from "./pay-capability.service.js";
import { PAY_PERMISSIONS } from "./permissions.js";

@Controller("v1/pay/control/organizations/:organizationId")
export class PayCapabilityController {
  constructor(private readonly capabilities: PayCapabilityService) {}

  @Put("operating-contexts/:contextId/method-capabilities")
  @RequireSelfPermissions(PAY_PERMISSIONS.methodCapabilityManage)
  configure(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("contextId", new ParseUUIDPipe()) contextId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: ConfigurePayMethodCapabilityDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.capabilities.configureCapability(
      contextId,
      organizationId,
      query.environment,
      input,
      request.authentication.userId,
    );
  }

  @Post("method-capabilities/:capabilityId/entitlements")
  @RequireSelfPermissions(PAY_PERMISSIONS.organizationEntitlementManage)
  createEntitlement(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("capabilityId", new ParseUUIDPipe()) capabilityId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: CreatePayEntitlementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.capabilities.createEntitlement(
      capabilityId,
      organizationId,
      query.environment,
      input,
      request.authentication.userId,
    );
  }

  @Post("entitlements/:entitlementId/approve")
  @RequireSelfPermissions(PAY_PERMISSIONS.organizationEntitlementManage)
  approve(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("entitlementId", new ParseUUIDPipe()) entitlementId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: PayEntitlementTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.capabilities.approveEntitlement(
      entitlementId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }

  @Post("entitlements/:entitlementId/activate")
  @RequireSelfPermissions(PAY_PERMISSIONS.organizationEntitlementManage)
  activate(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("entitlementId", new ParseUUIDPipe()) entitlementId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: PayEntitlementTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.capabilities.activateEntitlement(
      entitlementId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }

  @Post("entitlements/:entitlementId/suspend")
  @RequireSelfPermissions(PAY_PERMISSIONS.organizationEntitlementManage)
  suspend(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("entitlementId", new ParseUUIDPipe()) entitlementId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: PayEntitlementTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.capabilities.suspendEntitlement(
      entitlementId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }

  @Post("entitlements/:entitlementId/retire")
  @RequireSelfPermissions(PAY_PERMISSIONS.organizationEntitlementManage)
  retire(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("entitlementId", new ParseUUIDPipe()) entitlementId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: PayEntitlementTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.capabilities.retireEntitlement(
      entitlementId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }
}
