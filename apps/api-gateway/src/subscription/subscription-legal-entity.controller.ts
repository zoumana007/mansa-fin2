import { Body, Controller, Get, Post } from "@nestjs/common";
import { IsBoolean, IsObject, IsOptional, IsString, Length, Matches } from "class-validator";

import { RequireMfa, RequirePermissions } from "../security/access.decorators.js";
import { SUBSCRIPTION_PERMISSIONS } from "./permissions.js";
import { SubscriptionLegalEntityService } from "./subscription-legal-entity.service.js";

class SaveLegalEntityDto {
  @IsString() @Length(2, 40) ownerType!: string;
  @IsString() @Length(1, 100) ownerReference!: string;
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @IsString() @Length(2, 200) legalName!: string;
  @IsOptional() @IsString() @Length(1, 100) taxIdentifier?: string;
  @IsObject() address!: Record<string, unknown>;
  @IsOptional() @IsString() @Length(1, 2_000) legalMentions?: string;
  @IsBoolean() active!: boolean;
}

@Controller("v1/admin/subscriptions/legal-entities")
@RequireMfa()
export class SubscriptionLegalEntityController {
  constructor(private readonly legalEntities: SubscriptionLegalEntityService) {}

  @Get()
  @RequirePermissions(SUBSCRIPTION_PERMISSIONS.legalEntityRead)
  list() {
    return this.legalEntities.list();
  }

  @Post()
  @RequirePermissions(SUBSCRIPTION_PERMISSIONS.legalEntityWrite)
  save(@Body() body: SaveLegalEntityDto) {
    return this.legalEntities.save(body);
  }
}
