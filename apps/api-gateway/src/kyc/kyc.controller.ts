import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  StreamableFile,
} from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import {
  RequireMfa,
  RequirePermissions,
  RequireSelfPermissions,
} from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  ConfirmKycDocumentUploadDto,
  PrepareManualKycDocumentDto,
  RegisterKycDocumentDto,
  RequestKycDocumentUploadDto,
  ReviewKycDto,
  StartKycDto,
  SubmitKycDto,
} from "./dto/kyc.dto.js";
import { KycService } from "./kyc.service.js";
import { KYC_PERMISSIONS } from "./permissions.js";

@ApiTags("kyc")
@Controller("v1/kyc")
export class KycController {
  constructor(private readonly kyc: KycService) {}

  @Get("me/runtime")
  @RequireSelfPermissions(KYC_PERMISSIONS.selfRead)
  @ApiOkResponse()
  getClientRuntime(@Req() r: AuthenticatedRequest) {
    return this.kyc.getClientRuntime(r.authentication.userId);
  }

  @Get("me")
  @RequireSelfPermissions(KYC_PERMISSIONS.selfRead)
  @ApiOkResponse()
  getSelf(@Req() r: AuthenticatedRequest) {
    return this.kyc.getSelf(r.authentication.userId);
  }

  @Post("me/start")
  @RequireSelfPermissions(KYC_PERMISSIONS.selfWrite)
  start(@Body() i: StartKycDto, @Req() r: AuthenticatedRequest) {
    return this.kyc.start(i, r.authentication.userId);
  }

  @Post("me/submit")
  @RequireSelfPermissions(KYC_PERMISSIONS.selfWrite)
  submit(@Body() i: SubmitKycDto, @Req() r: AuthenticatedRequest) {
    return this.kyc.submit(i, r.authentication.userId);
  }

  @Post("me/documents")
  @RequireSelfPermissions(KYC_PERMISSIONS.selfWrite)
  registerDocument(@Body() i: RegisterKycDocumentDto, @Req() r: AuthenticatedRequest) {
    return this.kyc.registerDocument(i, r.authentication.userId);
  }

  @Get("me/documents")
  @Header("Cache-Control", "private, no-store")
  @RequireSelfPermissions(KYC_PERMISSIONS.selfRead)
  listSelfDocuments(@Req() r: AuthenticatedRequest) {
    return this.kyc.listSelfDocuments(r.authentication.userId);
  }

  @Post("me/documents/prepare")
  @Header("Cache-Control", "private, no-store")
  @RequireSelfPermissions(KYC_PERMISSIONS.selfWrite)
  prepareManualDocument(
    @Body() input: PrepareManualKycDocumentDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.kyc.prepareManualDocument(input, r.authentication.userId);
  }

  @Post("me/documents/:id/upload-url")
  @RequireSelfPermissions(KYC_PERMISSIONS.selfWrite)
  requestDocumentUploadUrl(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() i: RequestKycDocumentUploadDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.kyc.requestDocumentUploadUrl(id, i, r.authentication.userId);
  }

  @Post("me/documents/:id/confirm-upload")
  @RequireSelfPermissions(KYC_PERMISSIONS.selfWrite)
  confirmDocumentUpload(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() i: ConfirmKycDocumentUploadDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.kyc.confirmDocumentUpload(id, i, r.authentication.userId);
  }

  @Post("me/documents/submit")
  @RequireSelfPermissions(KYC_PERMISSIONS.selfWrite)
  submitDocuments(@Req() r: AuthenticatedRequest) {
    return this.kyc.submitDocuments(r.authentication.userId);
  }

  @Post("me/documents/:id/remove")
  @RequireSelfPermissions(KYC_PERMISSIONS.selfWrite)
  removeSelfDocument(@Param("id", new ParseUUIDPipe()) id: string, @Req() r: AuthenticatedRequest) {
    return this.kyc.removeSelfDocument(r.authentication.userId, id);
  }

  @Get()
  @RequireMfa()
  @RequirePermissions(KYC_PERMISSIONS.read)
  list() {
    return this.kyc.list();
  }

  @Get(":profileId/documents")
  @Header("Cache-Control", "private, no-store")
  @RequireMfa()
  @RequirePermissions(KYC_PERMISSIONS.review)
  listReviewDocuments(@Param("profileId", new ParseUUIDPipe()) profileId: string) {
    return this.kyc.listReviewDocuments(profileId);
  }

  @Get(":profileId/documents/:id/file")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @RequireMfa()
  @RequirePermissions(KYC_PERMISSIONS.review)
  async readReviewDocument(
    @Param("profileId", new ParseUUIDPipe()) profileId: string,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Req() r: AuthenticatedRequest,
  ) {
    const result = await this.kyc.readReviewDocument(profileId, id, r.authentication.userId);
    const extension =
      result.contentType === "application/pdf"
        ? "pdf"
        : result.contentType === "image/png"
          ? "png"
          : "jpg";
    return new StreamableFile(result.bytes, {
      type: result.contentType,
      disposition: `attachment; filename="mansa-kyc-${id}.${extension}"`,
    });
  }

  @Post(":id/review")
  @RequireMfa()
  @RequirePermissions(KYC_PERMISSIONS.review)
  review(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() i: ReviewKycDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.kyc.review(id, i, r.authentication.userId);
  }

  @Get("audit")
  @RequireMfa()
  @RequirePermissions(KYC_PERMISSIONS.auditRead)
  listAudit() {
    return this.kyc.listAudit();
  }
}
