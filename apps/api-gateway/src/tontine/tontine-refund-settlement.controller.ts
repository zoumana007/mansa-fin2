import { Body, Controller, Get, Header, Param, Post, Query, Req } from "@nestjs/common";
import { IsOptional, IsString, Length, Matches } from "class-validator";
import {
  RequireAuthenticated,
  RequireMfa,
  RequirePermissions,
} from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { TONTINE_PERMISSIONS } from "./permissions.js";
import { TontineRefundSettlementService } from "./tontine-refund-settlement.service.js";

class SettlementContextDto {
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @Matches(/^[A-Za-z][A-Za-z0-9_-]{0,29}$/) environment!: string;
}
class ExecuteSettlementDto extends SettlementContextDto {
  @IsOptional() @Matches(/^[a-f0-9]{64}$/) expectedSnapshotHash?: string;
  @IsString() @Length(3, 500) note!: string;
}

@Controller("v1/tontines")
@RequireAuthenticated()
@RequireMfa()
@RequirePermissions(TONTINE_PERMISSIONS.refundExecute)
export class TontineRefundSettlementController {
  constructor(private readonly settlements: TontineRefundSettlementService) {}
  @Get(":publicReference/refund-instructions/:refundReference/settlement-preview")
  @Header("Cache-Control", "private, no-store")
  preview(
    @Param("publicReference") reference: string,
    @Param("refundReference") refund: string,
    @Query() input: SettlementContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.settlements.previewManual(request.authentication.userId, reference, refund, input);
  }

  @Get(":publicReference/refund-instructions/:refundReference/settlement")
  @Header("Cache-Control", "private, no-store")
  read(
    @Param("publicReference") reference: string,
    @Param("refundReference") refund: string,
    @Query() input: SettlementContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.settlements.readManual(request.authentication.userId, reference, refund, input);
  }

  @Post(":publicReference/refund-instructions/:refundReference/settlement")
  @Header("Cache-Control", "private, no-store")
  execute(
    @Param("publicReference") reference: string,
    @Param("refundReference") refund: string,
    @Body() input: ExecuteSettlementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.settlements.executeManual(request.authentication.userId, reference, refund, input);
  }
}
