import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";

import {
  Public,
  RequirePermissions,
  RequireSelfEntitlements,
  RequireSelfPermissions,
} from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { AgentService } from "./agent.service.js";
import {
  CloseCashRegisterDto,
  AuthorizeCashWithdrawalDto,
  CreateCashAgentDto,
  CreateCashDepositDto,
  DeclareCashRegisterDto,
  ExecuteCashWithdrawalDto,
  OpenCashRegisterDto,
  CreateCashFeeRuleDto,
  CreateCashLimitRuleDto,
  QuoteCashFeeDto,
  UpdateCashAgentStatusDto,
} from "./dto/agent.dto.js";
import { AGENT_ENTITLEMENTS, AGENT_PERMISSIONS } from "./permissions.js";

const RequireAgentAccess = () => RequireSelfEntitlements(AGENT_ENTITLEMENTS.access);

@ApiTags("cash-agent")
@Controller("v1")
export class AgentController {
  constructor(private readonly agents: AgentService) {}

  @Post("agents")
  @RequirePermissions(AGENT_PERMISSIONS.manage)
  @ApiCreatedResponse()
  create(@Body() input: CreateCashAgentDto, @Req() request: AuthenticatedRequest) {
    return this.agents.create(input, request.authentication.userId);
  }

  @Get("agents")
  @RequirePermissions(AGENT_PERMISSIONS.read)
  @ApiOkResponse()
  list() {
    return this.agents.list();
  }

  @Get("agents/:agentId")
  @RequirePermissions(AGENT_PERMISSIONS.read)
  @ApiOkResponse()
  get(@Param("agentId", new ParseUUIDPipe()) agentId: string) {
    return this.agents.get(agentId);
  }

  @Patch("agents/:agentId/status")
  @RequirePermissions(AGENT_PERMISSIONS.manage)
  @ApiOkResponse()
  updateStatus(
    @Param("agentId", new ParseUUIDPipe()) agentId: string,
    @Body() input: UpdateCashAgentStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.agents.updateStatus(agentId, input, request.authentication.userId);
  }

  @Get("agent/float")
  @RequireAgentAccess()
  @RequireSelfPermissions(AGENT_PERMISSIONS.selfFloatRead)
  @ApiOkResponse()
  getSelfFloat(@Req() request: AuthenticatedRequest) {
    return this.agents.getSelfFloat(request.authentication.userId);
  }

  @Get("agents-audit")
  @RequirePermissions(AGENT_PERMISSIONS.auditRead)
  @ApiOkResponse()
  listAudit() {
    return this.agents.listAudit();
  }

  @Post("agent/cash-register/open")
  @RequireAgentAccess()
  @RequireSelfPermissions(AGENT_PERMISSIONS.cashRegisterOpen)
  @ApiCreatedResponse()
  openCashRegister(@Body() input: OpenCashRegisterDto, @Req() request: AuthenticatedRequest) {
    return this.agents.openCashRegister(input, request.authentication.userId);
  }

  @Post("agent/cash-register/declarations")
  @RequireAgentAccess()
  @RequireSelfPermissions(AGENT_PERMISSIONS.cashRegisterDeclare)
  @ApiCreatedResponse()
  declareCash(@Body() input: DeclareCashRegisterDto, @Req() request: AuthenticatedRequest) {
    return this.agents.declareCash(input, request.authentication.userId);
  }

  @Post("agent/cash-register/close")
  @RequireAgentAccess()
  @RequireSelfPermissions(AGENT_PERMISSIONS.cashRegisterClose)
  @ApiOkResponse()
  closeCashRegister(@Body() input: CloseCashRegisterDto, @Req() request: AuthenticatedRequest) {
    return this.agents.closeCashRegister(input, request.authentication.userId);
  }

  @Post("agent/deposits")
  @RequireAgentAccess()
  @RequireSelfPermissions(AGENT_PERMISSIONS.depositCreate)
  @ApiCreatedResponse()
  createCashDeposit(
    @Body() input: CreateCashDepositDto,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key?: string,
  ) {
    return this.agents.createCashDepositIdempotent(input, request.authentication.userId, key);
  }

  @Get("agent/transactions")
  @RequireAgentAccess()
  @RequireSelfPermissions(AGENT_PERMISSIONS.transactionRead)
  @ApiOkResponse()
  listSelfTransactions(@Req() request: AuthenticatedRequest) {
    return this.agents.listSelfTransactions(request.authentication.userId);
  }

  @Get("agent/receipts")
  @RequireAgentAccess()
  @RequireSelfPermissions(AGENT_PERMISSIONS.receiptRead)
  @ApiOkResponse()
  listSelfReceipts(@Req() request: AuthenticatedRequest) {
    return this.agents.listSelfReceipts(request.authentication.userId);
  }

  @Get("agent/receipts/:receiptId")
  @RequireAgentAccess()
  @RequireSelfPermissions(AGENT_PERMISSIONS.receiptRead)
  @ApiOkResponse()
  getSelfReceipt(
    @Param("receiptId", new ParseUUIDPipe()) receiptId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.agents.getSelfReceipt(receiptId, request.authentication.userId);
  }

  @Public()
  @Get("cash-receipts/verify/:verificationCode")
  @Header("Cache-Control", "private, no-store")
  @ApiOkResponse()
  verifyReceipt(@Param("verificationCode") verificationCode: string) {
    return this.agents.verifyReceipt(verificationCode);
  }

  @Post("agent/withdrawal-authorizations")
  @RequireAgentAccess()
  @RequireSelfPermissions(AGENT_PERMISSIONS.withdrawalAuthorize)
  @ApiCreatedResponse()
  authorizeCashWithdrawal(
    @Body() input: AuthorizeCashWithdrawalDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.agents.authorizeCashWithdrawal(input, request.authentication.userId);
  }

  @Post("agent/withdrawals")
  @RequireAgentAccess()
  @RequireSelfPermissions(AGENT_PERMISSIONS.withdrawalCreate)
  @ApiCreatedResponse()
  executeCashWithdrawal(
    @Body() input: ExecuteCashWithdrawalDto,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key?: string,
  ) {
    return this.agents.executeCashWithdrawalIdempotent(input, request.authentication.userId, key);
  }

  @Post("agent-fee-rules")
  @RequirePermissions(AGENT_PERMISSIONS.feeRuleManage)
  @ApiCreatedResponse()
  createFeeRule(@Body() input: CreateCashFeeRuleDto, @Req() request: AuthenticatedRequest) {
    return this.agents.createFeeRule(input, request.authentication.userId);
  }

  @Post("agent-fee-rules/:ruleId/activate")
  @RequirePermissions(AGENT_PERMISSIONS.feeRuleManage)
  @ApiOkResponse()
  activateFeeRule(
    @Param("ruleId", new ParseUUIDPipe()) ruleId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.agents.activateFeeRule(ruleId, request.authentication.userId);
  }

  @Get("agent-fee-rules")
  @RequirePermissions(AGENT_PERMISSIONS.feeRuleRead)
  @ApiOkResponse()
  listFeeRules() {
    return this.agents.listFeeRules();
  }

  @Post("agent-limit-rules")
  @RequirePermissions(AGENT_PERMISSIONS.limitRuleManage)
  @ApiCreatedResponse()
  createLimitRule(@Body() input: CreateCashLimitRuleDto, @Req() request: AuthenticatedRequest) {
    return this.agents.createLimitRule(input, request.authentication.userId);
  }

  @Post("agent-limit-rules/:ruleId/activate")
  @RequirePermissions(AGENT_PERMISSIONS.limitRuleApprove)
  @ApiOkResponse()
  activateLimitRule(
    @Param("ruleId", new ParseUUIDPipe()) ruleId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.agents.activateLimitRule(ruleId, request.authentication.userId);
  }

  @Get("agent-limit-rules")
  @RequirePermissions(AGENT_PERMISSIONS.limitRuleRead)
  @ApiOkResponse()
  listLimitRules() {
    return this.agents.listLimitRules();
  }

  @Post("agent/fee-quotes")
  @RequireAgentAccess()
  @RequireSelfPermissions(AGENT_PERMISSIONS.feeQuote)
  @ApiCreatedResponse()
  quoteFee(@Body() input: QuoteCashFeeDto) {
    return this.agents.quoteFee(input);
  }
}
