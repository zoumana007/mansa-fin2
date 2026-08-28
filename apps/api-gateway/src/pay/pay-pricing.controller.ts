import { Body, Controller, Param, ParseUUIDPipe, Post, Query, Req } from "@nestjs/common";
import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { PayEnvironmentQueryDto } from "./dto/pay-access.dto.js";
import { CreatePayPricingRuleDto, PayPricingTransitionDto } from "./dto/pay-pricing.dto.js";
import { PayPricingService } from "./pay-pricing.service.js";
import { PAY_PERMISSIONS } from "./permissions.js";

@Controller("v1/pay/control/organizations/:organizationId")
export class PayPricingController {
  constructor(private readonly pricing: PayPricingService) {}

  @Post("operating-contexts/:contextId/pricing-rules")
  @RequireSelfPermissions(PAY_PERMISSIONS.pricingManage)
  create(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("contextId", new ParseUUIDPipe()) contextId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: CreatePayPricingRuleDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.pricing.create(
      contextId,
      organizationId,
      query.environment,
      input,
      request.authentication.userId,
    );
  }

  @Post("pricing-rules/:ruleId/submit")
  @RequireSelfPermissions(PAY_PERMISSIONS.pricingManage)
  submit(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("ruleId", new ParseUUIDPipe()) ruleId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: PayPricingTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.pricing.submit(
      ruleId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }

  @Post("pricing-rules/:ruleId/approve")
  @RequireSelfPermissions(PAY_PERMISSIONS.pricingApprove)
  approve(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("ruleId", new ParseUUIDPipe()) ruleId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: PayPricingTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.pricing.approve(
      ruleId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }

  @Post("pricing-rules/:ruleId/activate")
  @RequireSelfPermissions(PAY_PERMISSIONS.pricingApprove)
  activate(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("ruleId", new ParseUUIDPipe()) ruleId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: PayPricingTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.pricing.activate(
      ruleId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }

  @Post("pricing-rules/:ruleId/retire")
  @RequireSelfPermissions(PAY_PERMISSIONS.pricingApprove)
  retire(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("ruleId", new ParseUUIDPipe()) ruleId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: PayPricingTransitionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.pricing.retire(
      ruleId,
      organizationId,
      query.environment,
      input.reason,
      request.authentication.userId,
    );
  }
}
