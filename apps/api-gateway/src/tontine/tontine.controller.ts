import { Body, Controller, Get, Post, Req } from "@nestjs/common";
import { IsInt, IsOptional, IsString, Length, Matches, Max, Min } from "class-validator";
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
}
