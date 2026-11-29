import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import {
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  Min,
} from "class-validator";

import { RequireMfa, RequirePermissions } from "../security/access.decorators.js";
import { SUBSCRIPTION_PERMISSIONS } from "./permissions.js";
import { SubscriptionGovernanceService } from "./subscription-governance.service.js";

class CreatePlanDto {
  @IsString() @Length(2, 40) ownerType!: string;
  @IsString() @Length(1, 100) ownerReference!: string;
  @IsString() @Length(1, 100) internalCode!: string;
  @IsString() @Length(1, 200) name!: string;
  @IsOptional() @IsString() @Length(1, 2_000) description?: string;
  @IsEnum([
    "FREE",
    "FIXED_RECURRING",
    "PER_SEAT",
    "USAGE_BASED",
    "TIERED_USAGE",
    "FIXED_PLUS_USAGE",
    "PREPAID_RECURRING",
    "CONTRACTUAL",
    "CUSTOM_ENTERPRISE",
  ])
  type!: never;
}
class CreateVersionDto {
  @IsISO8601() effectiveAt!: string;
  @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @Matches(/^\d+$/) baseAmount!: string;
  @IsEnum(["DAY", "WEEK", "MONTH", "QUARTER", "SEMESTER", "YEAR", "CUSTOM_DAYS", "CUSTOM_CALENDAR"])
  billingInterval!: never;
  @IsOptional() @IsInt() @Min(1) intervalCount?: number;
  @IsOptional() @IsInt() @Min(0) trialDays?: number;
  @IsString() @Length(1, 100) termsVersion!: string;
  @IsOptional() @IsObject() taxConfiguration?: unknown;
}
class CountryAvailabilityDto {
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @IsBoolean() enabled!: boolean;
}

@Controller("v1/admin/subscriptions/plans")
@RequireMfa()
export class SubscriptionGovernanceController {
  constructor(private readonly governance: SubscriptionGovernanceService) {}
  @Get()
  @RequirePermissions(SUBSCRIPTION_PERMISSIONS.planRead)
  list() {
    return this.governance.listPlans();
  }
  @Post()
  @RequirePermissions(SUBSCRIPTION_PERMISSIONS.planCreate)
  create(@Body() body: CreatePlanDto) {
    return this.governance.createPlan(body);
  }
  @Post(":publicReference/versions")
  @RequirePermissions(SUBSCRIPTION_PERMISSIONS.planVersion)
  createVersion(@Param("publicReference") reference: string, @Body() body: CreateVersionDto) {
    return this.governance.createVersion(reference, {
      effectiveAt: new Date(body.effectiveAt),
      currencyCode: body.currencyCode,
      baseAmount: body.baseAmount,
      billingInterval: body.billingInterval,
      termsVersion: body.termsVersion,
      ...(body.intervalCount === undefined ? {} : { intervalCount: body.intervalCount }),
      ...(body.trialDays === undefined ? {} : { trialDays: body.trialDays }),
      ...(body.taxConfiguration === undefined ? {} : { taxConfiguration: body.taxConfiguration }),
    });
  }
  @Post(":publicReference/activate")
  @RequirePermissions(SUBSCRIPTION_PERMISSIONS.planPublish)
  activate(@Param("publicReference") reference: string) {
    return this.governance.activate(reference);
  }
  @Post(":publicReference/countries")
  @RequirePermissions(SUBSCRIPTION_PERMISSIONS.planPublish)
  setCountry(@Param("publicReference") reference: string, @Body() body: CountryAvailabilityDto) {
    return this.governance.setCountryAvailability(reference, body.countryCode, body.enabled);
  }
  @Post("/invoices/:publicReference/issue")
  @RequirePermissions(SUBSCRIPTION_PERMISSIONS.invoiceIssue)
  issueInvoice(@Param("publicReference") reference: string) {
    return this.governance.issueInvoice(reference);
  }
}
