import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req } from "@nestjs/common";
import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  CreatePayOperatingContextDto,
  PayOperatingContextQueryDto,
  PayOperatingContextTransitionDto,
} from "./dto/pay-operating-context.dto.js";
import { PayOperatingContextService } from "./pay-operating-context.service.js";
import { PAY_PERMISSIONS } from "./permissions.js";

@Controller("v1/pay/control/organizations/:organizationId/operating-contexts")
export class PayOperatingContextController {
  constructor(private readonly contexts: PayOperatingContextService) {}

  @Get()
  @RequireSelfPermissions(PAY_PERMISSIONS.operatingContextRead)
  list(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: PayOperatingContextQueryDto,
  ) {
    return this.contexts.list(organizationId, query.environment, query.countryCode);
  }

  @Get(":contextId")
  @RequireSelfPermissions(PAY_PERMISSIONS.operatingContextRead)
  get(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("contextId", new ParseUUIDPipe()) contextId: string,
    @Query() query: PayOperatingContextQueryDto,
  ) {
    return this.contexts.get(contextId, organizationId, query.environment);
  }

  @Post()
  @RequireSelfPermissions(PAY_PERMISSIONS.operatingContextCreate)
  create(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: PayOperatingContextQueryDto,
    @Body() input: CreatePayOperatingContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contexts.create(
      organizationId,
      query.environment,
      input,
      request.authentication.userId,
    );
  }

  @Post(":contextId/submit")
  @RequireSelfPermissions(PAY_PERMISSIONS.operatingContextSubmit)
  submit(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("contextId", new ParseUUIDPipe()) contextId: string,
    @Query() query: PayOperatingContextQueryDto,
    @Body() input: PayOperatingContextTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contexts.submit(
      contextId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }

  @Post(":contextId/approve")
  @RequireSelfPermissions(PAY_PERMISSIONS.operatingContextApprove)
  approve(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("contextId", new ParseUUIDPipe()) contextId: string,
    @Query() query: PayOperatingContextQueryDto,
    @Body() input: PayOperatingContextTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contexts.approve(
      contextId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }

  @Post(":contextId/activate")
  @RequireSelfPermissions(PAY_PERMISSIONS.operatingContextActivate)
  activate(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("contextId", new ParseUUIDPipe()) contextId: string,
    @Query() query: PayOperatingContextQueryDto,
    @Body() input: PayOperatingContextTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contexts.activate(
      contextId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }

  @Post(":contextId/suspend")
  @RequireSelfPermissions(PAY_PERMISSIONS.operatingContextSuspend)
  suspend(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("contextId", new ParseUUIDPipe()) contextId: string,
    @Query() query: PayOperatingContextQueryDto,
    @Body() input: PayOperatingContextTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contexts.suspend(
      contextId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }

  @Post(":contextId/retire")
  @RequireSelfPermissions(PAY_PERMISSIONS.operatingContextRetire)
  retire(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("contextId", new ParseUUIDPipe()) contextId: string,
    @Query() query: PayOperatingContextQueryDto,
    @Body() input: PayOperatingContextTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contexts.retire(
      contextId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }
}
