import { Controller, Get, Param, ParseUUIDPipe, Req } from "@nestjs/common";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { FinancialDocumentService } from "./financial-document.service.js";

@Controller("v1/financial-documents")
@RequireAuthenticated()
export class FinancialDocumentController {
  constructor(private readonly documents: FinancialDocumentService) {}

  @Get("me")
  listSelf(@Req() request: AuthenticatedRequest) {
    return this.documents.listSelf(request.authentication.userId);
  }

  @Get("me/:documentId")
  getSelf(
    @Param("documentId", new ParseUUIDPipe()) documentId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.documents.getSelf(documentId, request.authentication.userId);
  }
}
