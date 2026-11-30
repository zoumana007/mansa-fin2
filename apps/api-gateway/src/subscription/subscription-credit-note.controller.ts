import { Body, Controller, Get, Post, Req } from "@nestjs/common";
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
} from "class-validator";

import { RequireMfa, RequirePermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { SUBSCRIPTION_PERMISSIONS } from "./permissions.js";
import { SubscriptionCreditNoteService } from "./subscription-credit-note.service.js";

class CreateCreditNoteDto {
  @IsString() @Length(4, 50) invoicePublicReference!: string;
  @IsString() @Length(3, 500) reason!: string;
  @IsArray() @ArrayMaxSize(100) correctedLines!: unknown[];
  @Matches(/^\d+$/) subtotalAmount!: string;
  @Matches(/^\d+$/) taxAmount!: string;
  @Matches(/^\d+$/) totalAmount!: string;
  @IsIn(["NONE", "NEXT_INVOICE_CREDIT", "REFUND_PENDING"]) resolution!:
    "NONE" | "NEXT_INVOICE_CREDIT" | "REFUND_PENDING";
  @IsOptional() @IsString() @Length(1, 160) resolutionReference?: string;
}

@Controller("v1/admin/subscriptions/credit-notes")
@RequireMfa()
export class SubscriptionCreditNoteController {
  constructor(private readonly creditNotes: SubscriptionCreditNoteService) {}

  @Get()
  @RequirePermissions(SUBSCRIPTION_PERMISSIONS.creditNoteRead)
  list() {
    return this.creditNotes.list();
  }

  @Post()
  @RequirePermissions(SUBSCRIPTION_PERMISSIONS.creditNoteCreate)
  create(@Body() body: CreateCreditNoteDto, @Req() request: AuthenticatedRequest) {
    return this.creditNotes.createDraft(request.authentication.userId, body);
  }
}
