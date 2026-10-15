import { Controller, Get, Header, Param, Req, StreamableFile } from "@nestjs/common";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { TontineContributionReceiptService } from "./tontine-contribution-receipt.service.js";

@Controller("v1/tontines/contributions")
@RequireAuthenticated()
export class TontineContributionReceiptController {
  constructor(private readonly receipts: TontineContributionReceiptService) {}
  @Get(":reference/receipt")
  @Header("Cache-Control", "private, no-store")
  receipt(@Param("reference") reference: string, @Req() request: AuthenticatedRequest) {
    return this.receipts.receipt(request.authentication.userId, reference);
  }
  @Get(":reference/receipt/pdf")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async pdf(@Param("reference") reference: string, @Req() request: AuthenticatedRequest) {
    const pdf = await this.receipts.pdf(request.authentication.userId, reference);
    return new StreamableFile(pdf, {
      type: "application/pdf",
      disposition: 'attachment; filename="mansa-recu-cotisation-tontine.pdf"',
      length: pdf.length,
    });
  }
}
