import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { IsIn, IsISO8601, IsOptional, IsString, Length, Matches } from "class-validator";
import {
  RequireAuthenticated,
  RequireMfa,
  RequirePermissions,
} from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { TONTINE_PERMISSIONS } from "./permissions.js";
import { TontineRoundReplanService } from "./tontine-round-replan.service.js";
class ReplanContextDto {
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @Matches(/^[A-Za-z][A-Za-z0-9_-]{0,29}$/) environment!: string;
}
class ProposeReplanDto extends ReplanContextDto {
  @IsIn(["DEFER", "REDUCED_PAYOUT"]) mode!: "DEFER" | "REDUCED_PAYOUT";
  @IsOptional() @IsISO8601() newDueAt?: string;
  @IsISO8601() expiresAt!: string;
  @Matches(/^[a-f0-9]{64}$/) expectedEvidenceHash!: string;
  @IsString() @Length(3, 500) note!: string;
}
class VoteReplanDto extends ReplanContextDto {
  @IsIn(["APPROVE", "REJECT", "ABSTAIN"]) choice!: "APPROVE" | "REJECT" | "ABSTAIN";
  @Matches(/^[a-f0-9]{64}$/) expectedSnapshotHash!: string;
}
@Controller("v1/tontines")
@RequireAuthenticated()
@RequireMfa()
export class TontineRoundReplanController {
  constructor(private readonly replans: TontineRoundReplanService) {}
  @Get(":publicReference/rounds/:roundNumber/refund-replan")
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  read(
    @Param("publicReference") reference: string,
    @Param("roundNumber", ParseIntPipe) number: number,
    @Query() input: ReplanContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.replans.read(request.authentication.userId, reference, number, input);
  }
  @Get(":publicReference/rounds/:roundNumber/refund-replan-preview")
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  preview(
    @Param("publicReference") reference: string,
    @Param("roundNumber", ParseIntPipe) number: number,
    @Query() input: ReplanContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.replans.preview(request.authentication.userId, reference, number, input);
  }
  @Post(":publicReference/rounds/:roundNumber/refund-replans")
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  propose(
    @Param("publicReference") reference: string,
    @Param("roundNumber", ParseIntPipe) number: number,
    @Body() input: ProposeReplanDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.replans.propose(request.authentication.userId, reference, number, input);
  }
  @Post(":publicReference/refund-replans/:decisionReference/votes")
  @Header("Cache-Control", "private, no-store")
  vote(
    @Param("publicReference") reference: string,
    @Param("decisionReference") decision: string,
    @Body() input: VoteReplanDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.replans.vote(request.authentication.userId, reference, decision, input);
  }
}
