import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { IsString, Length } from "class-validator";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { TransactionTagService } from "./transaction-tag.service.js";
class SetTagDto {
  @IsString() @Length(1, 80) tag!: string;
}
@Controller("v1/transaction-tags")
@RequireAuthenticated()
export class TransactionTagController {
  constructor(private readonly tags: TransactionTagService) {}
  @Get() list(@Req() request: AuthenticatedRequest) {
    return this.tags.list(request.authentication.userId);
  }
  @Post(":transactionId") add(
    @Param("transactionId", new ParseUUIDPipe()) transactionId: string,
    @Body() input: SetTagDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tags.add(request.authentication.userId, transactionId, input.tag);
  }
  @Delete(":transactionId/:tag") remove(
    @Param("transactionId", new ParseUUIDPipe()) transactionId: string,
    @Param("tag") tag: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.tags.remove(request.authentication.userId, transactionId, tag);
  }
}
