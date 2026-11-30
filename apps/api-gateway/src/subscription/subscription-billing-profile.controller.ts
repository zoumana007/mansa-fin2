import { Body, Controller, Get, Post, Query, Req } from "@nestjs/common";
import { IsObject, IsOptional, IsString, Length, Matches } from "class-validator";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { SubscriptionBillingProfileService } from "./subscription-billing-profile.service.js";

class SaveBillingProfileDto {
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @IsString() @Length(1, 250) legalName!: string;
  @IsOptional() @IsString() @Length(1, 100) taxIdentifier?: string | null;
  @IsObject() address!: object;
}

@Controller("v1/subscriptions/billing-profile")
@RequireAuthenticated()
export class SubscriptionBillingProfileController {
  constructor(private readonly profiles: SubscriptionBillingProfileService) {}
  @Get() get(@Query("countryCode") countryCode: string, @Req() request: AuthenticatedRequest) {
    return this.profiles.getSelf(request.authentication.userId, countryCode);
  }
  @Post() save(@Body() body: SaveBillingProfileDto, @Req() request: AuthenticatedRequest) {
    return this.profiles.saveSelf(request.authentication.userId, body);
  }
}
