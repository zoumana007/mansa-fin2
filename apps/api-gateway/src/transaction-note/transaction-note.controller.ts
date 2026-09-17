import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Req } from "@nestjs/common";
import { IsString, Length } from "class-validator";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { TransactionNoteService } from "./transaction-note.service.js";
class SetTransactionNoteDto {
  @IsString() @Length(1, 1000) body!: string;
}
@Controller("v1/transaction-notes")
@RequireAuthenticated()
export class TransactionNoteController {
  constructor(private readonly notes: TransactionNoteService) {}
  @Get() list(@Req() request: AuthenticatedRequest) {
    return this.notes.list(request.authentication.userId);
  }
  @Put(":transactionId") set(
    @Param("transactionId", new ParseUUIDPipe()) transactionId: string,
    @Body() input: SetTransactionNoteDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.notes.set(request.authentication.userId, transactionId, input.body);
  }
}
