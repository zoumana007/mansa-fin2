import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  CloseOperatorSessionDto,
  CreateTerminalBindingDto,
  OpenOperatorSessionDto,
  PayEnvironmentQueryDto,
  RevokeTerminalBindingDto,
} from "./dto/pay-access.dto.js";
import { PayAccessService } from "./pay-access.service.js";
import { PAY_PERMISSIONS } from "./permissions.js";

@Controller("v1/pay")
export class PayAccessController {
  constructor(private readonly pay: PayAccessService) {}

  @Get("organizations/self")
  @RequireSelfPermissions(PAY_PERMISSIONS.organizationRead)
  organizations(@Req() request: AuthenticatedRequest) {
    return this.pay.listOrganizations(request.authentication.userId);
  }

  @Get("organizations/:organizationId/stores")
  @RequireSelfPermissions(PAY_PERMISSIONS.organizationRead)
  stores(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.pay.listStores(organizationId, query.environment, request.authentication.userId);
  }

  @Get("organizations/:organizationId/registers")
  @RequireSelfPermissions(PAY_PERMISSIONS.organizationRead)
  registers(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.pay.listRegisters(organizationId, query.environment, request.authentication.userId);
  }

  @Get("organizations/:organizationId/terminals")
  @RequireSelfPermissions(PAY_PERMISSIONS.organizationRead)
  terminals(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.pay.listTerminals(organizationId, query.environment, request.authentication.userId);
  }

  @Post("organizations/:organizationId/terminal-bindings")
  @RequireSelfPermissions(PAY_PERMISSIONS.terminalBind)
  bind(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: CreateTerminalBindingDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.pay.createBinding(
      organizationId,
      query.environment,
      input,
      request.authentication.userId,
    );
  }

  @Delete("organizations/:organizationId/terminal-bindings/:bindingId")
  @RequireSelfPermissions(PAY_PERMISSIONS.terminalBind)
  unbind(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("bindingId", new ParseUUIDPipe()) bindingId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: RevokeTerminalBindingDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.pay.revokeBinding(
      organizationId,
      query.environment,
      bindingId,
      input.reason,
      request.authentication.userId,
    );
  }

  @Post("organizations/:organizationId/operator-sessions/self")
  @RequireSelfPermissions(PAY_PERMISSIONS.operatorSession)
  open(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: OpenOperatorSessionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.pay.openSession(
      organizationId,
      query.environment,
      input,
      request.authentication.userId,
    );
  }

  @Delete("operator-sessions/self/:sessionId")
  @RequireSelfPermissions(PAY_PERMISSIONS.operatorSession)
  close(
    @Param("sessionId", new ParseUUIDPipe()) sessionId: string,
    @Body() input: CloseOperatorSessionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.pay.closeSession(sessionId, input.reason, request.authentication.userId);
  }
}
