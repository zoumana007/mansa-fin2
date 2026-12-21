import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";

import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  CreateSavingsVaultDto,
  AddSavingsVaultParticipantDto,
  DecideSavingsVaultWithdrawalDto,
  CreateSavingsRuleDto,
  SavingsVaultMovementDto,
  UpdateSavingsVaultStatusDto,
  UpdateSavingsRuleStatusDto,
} from "./dto/savings.dto.js";
import { SavingsService } from "./savings.service.js";

@ApiTags("savings")
@Controller("v1/savings")
@RequireAuthenticated()
export class SavingsController {
  constructor(private readonly savings: SavingsService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @ApiOkResponse()
  list(@Req() request: AuthenticatedRequest) {
    return this.savings.list(request.authentication.userId);
  }

  @Post()
  @ApiCreatedResponse()
  create(@Body() input: CreateSavingsVaultDto, @Req() request: AuthenticatedRequest) {
    return this.savings.create(request.authentication.userId, input);
  }

  @Post(":vaultId/participants")
  addParticipant(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Body() input: AddSavingsVaultParticipantDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.savings.addParticipant(request.authentication.userId, vaultId, input);
  }

  @Get(":vaultId/participants")
  participants(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.savings.listParticipants(request.authentication.userId, vaultId);
  }

  @Post(":vaultId/withdrawal-requests")
  requestWithdrawal(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Body() input: SavingsVaultMovementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.savings.requestWithdrawal(request.authentication.userId, vaultId, input);
  }

  @Post(":vaultId/withdrawal-requests/:requestId/decision")
  decideWithdrawal(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Param("requestId", new ParseUUIDPipe()) requestId: string,
    @Body() input: DecideSavingsVaultWithdrawalDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.savings.decideWithdrawal(request.authentication.userId, vaultId, requestId, input);
  }

  @Get(":vaultId/withdrawal-requests")
  @Header("Cache-Control", "private, no-store")
  withdrawalRequests(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.savings.listWithdrawalRequests(request.authentication.userId, vaultId);
  }

  @Post(":vaultId/rules/:ruleId/status")
  ruleStatus(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Param("ruleId", new ParseUUIDPipe()) ruleId: string,
    @Body() input: UpdateSavingsRuleStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.savings.setRuleStatus(request.authentication.userId, vaultId, ruleId, input);
  }

  @Post(":vaultId/fund")
  fund(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Body() input: SavingsVaultMovementDto,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key?: string,
  ) {
    return this.savings.movementIdempotent(
      request.authentication.userId,
      vaultId,
      input,
      key,
      false,
    );
  }

  @Post(":vaultId/withdraw")
  withdraw(
    @Param("vaultId", new ParseUUIDPipe()) vaultId: string,
    @Body() input: SavingsVaultMovementDto,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key?: string,
  ) {
    return this.savings.movementIdempotent(
      request.authentication.userId,
      vaultId,
      input,
      key,
      true,
    );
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
