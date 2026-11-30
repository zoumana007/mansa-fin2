import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req } from "@nestjs/common";
import { IsArray, IsISO8601, IsOptional, IsString, Length, Matches } from "class-validator";

import { RequireMfa, RequirePermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { MansaPlusGovernanceService } from "./mansa-plus-governance.service.js";
import { MANSA_PLUS_PERMISSIONS } from "./permissions.js";

class ReasonDto {
  @IsString() @Length(3, 500) reason!: string;
}
class SnapshotDraftDto extends ReasonDto {
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @IsString() @Length(2, 35) locale!: string;
  @IsISO8601() validFrom!: string;
  @IsOptional() @IsISO8601() validUntil?: string;
  @IsArray() sections!: unknown[];
}

@Controller("v1/admin/mansa-plus/snapshots")
@RequireMfa()
export class MansaPlusGovernanceController {
  constructor(private readonly governance: MansaPlusGovernanceService) {}

  @Get()
  @RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotRead)
  list() {
    return this.governance.list();
  }

  @Post("drafts")
  @RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotCreate)
  create(@Body() body: SnapshotDraftDto, @Req() request: AuthenticatedRequest) {
    return this.governance.createDraft(
      this.input(body),
      request.authentication.userId,
      body.reason,
    );
  }

  @Patch(":snapshotId")
  @RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotUpdate)
  update(
    @Param("snapshotId", new ParseUUIDPipe()) snapshotId: string,
    @Body() body: SnapshotDraftDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.updateDraft(
      snapshotId,
      this.input(body),
      request.authentication.userId,
      body.reason,
    );
  }

  @Post(":snapshotId/submit")
  @RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotSubmit)
  submit(
    @Param("snapshotId", new ParseUUIDPipe()) snapshotId: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.submit(snapshotId, request.authentication.userId, body.reason);
  }
  @Post(":snapshotId/review")
  @RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotReview)
  review(
    @Param("snapshotId", new ParseUUIDPipe()) snapshotId: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.review(snapshotId, request.authentication.userId, body.reason);
  }
  @Post(":snapshotId/approve")
  @RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotApprove)
  approve(
    @Param("snapshotId", new ParseUUIDPipe()) snapshotId: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.approve(snapshotId, request.authentication.userId, body.reason);
  }
  @Post(":snapshotId/publish")
  @RequirePermissions(MANSA_PLUS_PERMISSIONS.snapshotPublish)
  publish(
    @Param("snapshotId", new ParseUUIDPipe()) snapshotId: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.publish(snapshotId, request.authentication.userId, body.reason);
  }

  private input(body: SnapshotDraftDto) {
    return {
      countryCode: body.countryCode,
      locale: body.locale,
      sections: body.sections,
      validFrom: new Date(body.validFrom),
      validUntil: body.validUntil === undefined ? null : new Date(body.validUntil),
    };
  }
}
