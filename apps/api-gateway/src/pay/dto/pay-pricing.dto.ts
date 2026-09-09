import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsIn,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from "class-validator";

const PAY_METHODS = [
  "MANSA_QR",
  "MANSA_INTERNAL_TRANSFER",
  "CARD_CONTACTLESS",
  "CARD_CHIP",
  "MOBILE_MONEY",
] as const;

export class CreatePayPricingRuleDto {
  @ApiProperty() @IsString() @Length(8, 150) idempotencyKey!: string;
  @ApiProperty({ enum: PAY_METHODS }) @IsIn(PAY_METHODS) method!: (typeof PAY_METHODS)[number];
  @ApiProperty() @Matches(/^\d+$/) fixedFeeAmount!: string;
  @ApiProperty() @IsInt() @Min(0) @Max(10000) variableFeeBps!: number;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d+$/) minimumFeeAmount?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\d+$/) maximumFeeAmount?: string;
  @ApiProperty() @IsInt() @Min(0) @Max(10000) taxBps!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(10000) mansaCommissionBps!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(10000) merchantCommissionBps!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(10000) partnerCommissionBps!: number;
  @ApiProperty() @IsISO8601() effectiveFrom!: string;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() effectiveTo?: string;
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
}

export class PayPricingTransitionDto {
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
}
