import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Req } from "@nestjs/common";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from "class-validator";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { AnalyticalSplitService } from "./analytical-split.service.js";

class AnalyticalCategoryDto {
  @IsString() @Length(1, 80) category!: string;
  @IsString() @Matches(/^[1-9]\d{0,18}$/) amount!: string;
}

export class ReplaceAnalyticalSplitDto {
  @IsString() @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @IsInt() @Min(0) @Max(2147483646) expectedVersion!: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => AnalyticalCategoryDto)
  allocations!: AnalyticalCategoryDto[];
}

@Controller("v1/transaction-category-splits")
@RequireAuthenticated()
export class AnalyticalSplitController {
  constructor(private readonly splits: AnalyticalSplitService) {}

  @Get(":transactionId/context")
  context(
    @Param("transactionId", new ParseUUIDPipe()) transactionId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.splits.context(request.authentication.userId, transactionId);
  }

  @Get(":transactionId")
  read(
    @Param("transactionId", new ParseUUIDPipe()) transactionId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.splits.read(request.authentication.userId, transactionId);
  }

  @Put(":transactionId")
  replace(
    @Param("transactionId", new ParseUUIDPipe()) transactionId: string,
    @Body() body: ReplaceAnalyticalSplitDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.splits.replace(
      request.authentication.userId,
      transactionId,
      body.currencyCode,
      body.allocations,
      body.expectedVersion,
    );
  }
}
