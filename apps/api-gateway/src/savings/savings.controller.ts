import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";

import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  CreateSavingsVaultDto,
  CreateSavingsRuleDto,
  SavingsVaultMovementDto,
  UpdateSavingsVaultStatusDto,
} from "./dto/savings.dto.js";
import { SavingsService } from "./savings.service.js";

@ApiTags("savings")
@Controller("v1/savings")
@RequireAuthenticated()
export class SavingsController {
  constructor(private readonly savings: SavingsService) {}

  @Get()
  @ApiOkResponse()
  list(@Req() request: AuthenticatedRequest) {
    return this.savings.list(request.authentication.userId);
  }

  @Post()
  @ApiCreatedResponse()
  create(@Body() input: CreateSavingsVaultDto, @Req() request: AuthenticatedRequest) {
    return this.savings.create(request.authentication.userId, input);
  }

  @Post(":vaultId/fund")
  fund(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Body() input: SavingsVaultMovementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.savings.fund(request.authentication.userId, vaultId, input);
  }

  @Post(":vaultId/withdraw")
  withdraw(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Body() input: SavingsVaultMovementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.savings.withdraw(request.authentication.userId, vaultId, input);
  }

  @Post(":vaultId/status")
  status(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Body() input: UpdateSavingsVaultStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.savings.setStatus(request.authentication.userId, vaultId, input.status);
  }

  @Get(":vaultId/rules")
  rules(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.savings.listRules(request.authentication.userId, vaultId);
  }

  @Post(":vaultId/rules")
  createRule(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Body() input: CreateSavingsRuleDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.savings.createRule(request.authentication.userId, vaultId, input);
  }
}
