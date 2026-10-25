import { Controller, Get, Header, Param, ParseUUIDPipe, Query, Req } from "@nestjs/common";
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

  @Get("me/page")
  @Header("Cache-Control", "private, no-store")
  listSelfPage(@Req() request: AuthenticatedRequest, @Query("cursor") cursor?: string) {
    return this.documents.listSelfPage(request.authentication.userId, cursor);
  }

  @Get("me/:documentId")
  getSelf(
    @Param("documentId", new ParseUUIDPipe()) documentId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.documents.getSelf(documentId, request.authentication.userId);
  }
}
