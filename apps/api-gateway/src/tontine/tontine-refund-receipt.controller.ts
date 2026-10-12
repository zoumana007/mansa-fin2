import { Controller, Get, Header, Param, Req, StreamableFile } from "@nestjs/common";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { TontineRefundSettlementService } from "./tontine-refund-settlement.service.js";

@Controller("v1/tontines")
@RequireAuthenticated()
export class TontineRefundReceiptController {
  constructor(private readonly settlements: TontineRefundSettlementService) {}
  @Get(":publicReference/refunds/me")
  @Header("Cache-Control", "private, no-store")
  history(@Param("publicReference") reference: string, @Req() request: AuthenticatedRequest) {
    return this.settlements.beneficiaryHistory(request.authentication.userId, reference);
  }
  @Get(":publicReference/refund-instructions/:refundReference/receipt")
  @Header("Cache-Control", "private, no-store")
  receipt(
    @Param("publicReference") reference: string,
    @Param("refundReference") refund: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.settlements.beneficiaryReceipt(request.authentication.userId, reference, refund);
  }
  @Get(":publicReference/refund-instructions/:refundReference/receipt/pdf")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async pdf(
    @Param("publicReference") reference: string,
    @Param("refundReference") refund: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const pdf = await this.settlements.beneficiaryReceiptPdf(
      request.authentication.userId,
      reference,
      refund,
    );
    return new StreamableFile(pdf, {
      type: "application/pdf",
      disposition: 'attachment; filename="mansa-recu-remboursement-tontine.pdf"',
      length: pdf.length,
    });
  }
}
