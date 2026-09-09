import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from "class-validator";

const PAY_METHODS = [
  "MANSA_QR",
  "MANSA_INTERNAL_TRANSFER",
  "CARD_CONTACTLESS",
  "CARD_CHIP",
  "MOBILE_MONEY",
] as const;

export class PayOperatingContextQueryDto {
  @ApiProperty() @IsString() @Length(1, 30) environment!: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Z]{2}$/) countryCode?: string;
}

export class CreatePayOperatingContextDto {
  @ApiProperty() @IsString() @Length(8, 150) idempotencyKey!: string;
  @ApiProperty() @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @ApiProperty() @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @ApiProperty() @IsString() @Length(2, 100) mansaLegalEntityId!: string;
  @ApiProperty() @IsString() @Length(2, 100) merchantLegalEntityId!: string;
  @ApiProperty({ enum: PAY_METHODS, isArray: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsIn(PAY_METHODS, { each: true })
  allowedPaymentMethods!: (typeof PAY_METHODS)[number][];
  @ApiProperty() @IsISO8601() effectiveFrom!: string;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() effectiveTo?: string;
}

export class PayOperatingContextTransitionDto {
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
}

export class PayOperatingContextIdDto {
  @ApiProperty() @IsUUID() contextId!: string;
}
