import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req } from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import { IsBoolean, IsOptional, IsString, Length, Matches } from "class-validator";
import {
  RequireMfa,
  RequirePermissions,
  RequireSelfPermissions,
} from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { PROFILE_PERMISSIONS } from "../profile/permissions.js";
import { AddressModeService } from "./address-mode.service.js";
import { ADDRESS_MODE_PERMISSIONS } from "./permissions.js";

class ReasonDto {
  @IsString() @Length(3, 500) reason!: string;
}

class CreateAddressModeDraftDto extends ReasonDto {
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @IsBoolean() manualEntryEnabled!: boolean;
  @IsBoolean() mapSelectionEnabled!: boolean;
  @IsOptional() @IsString() @Length(1, 2048) mapStyleUrl?: string;
  @IsOptional() @IsString() @Length(1, 500) mapAttribution?: string;
  @IsOptional() @IsString() @Length(1, 160) sourceReference?: string;
}

@Controller("v1/address-modes")
export class AddressModeClientController {
  constructor(private readonly addressModes: AddressModeService) {}

  @Get(":countryCode")
  @RequireSelfPermissions(PROFILE_PERMISSIONS.selfRead)
  @ApiOkResponse()
  getPublished(@Param("countryCode") countryCode: string) {
    return this.addressModes.getPublished(countryCode);
  }
}

@Controller("v1/admin/address-modes")
@RequireMfa()
export class AddressModeAdminController {
  constructor(private readonly addressModes: AddressModeService) {}

  @Get()
  @RequirePermissions(ADDRESS_MODE_PERMISSIONS.read)
  list(@Query("countryCode") countryCode?: string) {
    return this.addressModes.list(countryCode);
  }

  @Post("drafts")
  @RequirePermissions(ADDRESS_MODE_PERMISSIONS.create)
  createDraft(@Body() body: CreateAddressModeDraftDto, @Req() request: AuthenticatedRequest) {
    return this.addressModes.createDraft(body, request.authentication.userId, body.reason);
  }

  @Post(":id/submit")
  @RequirePermissions(ADDRESS_MODE_PERMISSIONS.submit)
  submit(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.addressModes.submit(id, request.authentication.userId, body.reason);
  }

  @Post(":id/approve")
  @RequirePermissions(ADDRESS_MODE_PERMISSIONS.approve)
  approve(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.addressModes.approve(id, request.authentication.userId, body.reason);
  }

  @Post(":id/publish")
  @RequirePermissions(ADDRESS_MODE_PERMISSIONS.publish)
  publish(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.addressModes.publish(id, request.authentication.userId, body.reason);
  }
}
