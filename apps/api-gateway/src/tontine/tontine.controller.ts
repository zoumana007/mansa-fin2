import { Body, Controller, Get, Param, Post, Req } from "@nestjs/common";
import { IsDateString, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from "class-validator";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { TontineService, type CreateTontineDraftInput } from "./tontine.service.js";

class CreateTontineDraftDto implements CreateTontineDraftInput {
  @IsString() @Length(2, 120) name!: string;
  @IsOptional() @IsString() @Length(1, 1000) description?: string;
  @IsString() type!: string;
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @Matches(/^[1-9]\d*$/) contributionAmount!: string;
  @IsString() frequency!: string;
  @IsInt() @Min(2) @Max(10_000) memberTargetCount!: number;
  @IsInt() @Min(2) @Max(10_000) minMemberCount!: number;
  @IsInt() @Min(2) @Max(10_000) maxMemberCount!: number;
  @IsString() rotationMethod!: string;
  @IsString() @Length(1, 100) termsVersion!: string;
  @IsString() @Length(2, 30) environment!: string;
}
class InviteTontineMemberDto {
  @IsString() @Length(3, 30) @Matches(/^[a-z0-9_.-]+$/) recipientHandle!: string;
  @IsDateString() expiresAt!: string;
}

@Controller("v1/tontines")
@RequireAuthenticated()
export class TontineController {
  constructor(private readonly tontines: TontineService) {}
  @Post() createDraft(@Body() input: CreateTontineDraftDto, @Req() request: AuthenticatedRequest) {
    return this.tontines.createDraft(input, request.authentication.userId);
  }
  @Get("me") listMine(@Req() request: AuthenticatedRequest) {
    return this.tontines.listMine(request.authentication.userId);
  }
  @Get(":publicReference") detail(@Param("publicReference") publicReference: string, @Req() request: AuthenticatedRequest) {
    return this.tontines.detail(request.authentication.userId, publicReference);
  }
  @Get(":publicReference/rounds") rounds(@Param("publicReference") publicReference: string, @Req() request: AuthenticatedRequest) {
    return this.tontines.rounds(request.authentication.userId, publicReference);
  }
  @Post("invitations/:publicReference/accept") accept(@Param("publicReference") publicReference: string, @Req() request: AuthenticatedRequest) {
    return this.tontines.acceptInvitation(request.authentication.userId, publicReference);
  }
  @Post(":publicReference/invitations") invite(@Param("publicReference") publicReference: string, @Body() input: InviteTontineMemberDto, @Req() request: AuthenticatedRequest) {
    return this.tontines.invite(request.authentication.userId, publicReference, input);
  }
  @Post(":publicReference/membership/refresh-kyc") refreshKyc(@Param("publicReference") publicReference: string, @Req() request: AuthenticatedRequest) {
    return this.tontines.refreshMembershipKyc(request.authentication.userId, publicReference);
  }
  @Post(":publicReference/start") start(@Param("publicReference") publicReference: string, @Req() request: AuthenticatedRequest) {
    return this.tontines.start(request.authentication.userId, publicReference);
  }
  @Post(":publicReference/pause") pause(@Param("publicReference") publicReference: string, @Req() request: AuthenticatedRequest) {
    return this.tontines.transitionLifecycle(request.authentication.userId, publicReference, "PAUSED");
  }
  @Post(":publicReference/resume") resume(@Param("publicReference") publicReference: string, @Req() request: AuthenticatedRequest) {
    return this.tontines.transitionLifecycle(request.authentication.userId, publicReference, "ACTIVE");
  }
}
