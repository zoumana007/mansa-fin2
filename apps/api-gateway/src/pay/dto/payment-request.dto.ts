import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsISO4217CurrencyCode,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from "class-validator";
import { PayAcceptedMethod } from "../../generated/prisma/enums.js";
import { PayEnvironmentQueryDto } from "./pay-access.dto.js";

export class CreatePaymentRequestDto {
  @ApiProperty() @IsUUID() operatorSessionId!: string;
  @ApiProperty() @Matches(/^[1-9]\d{0,17}$/) amount!: string;
  @ApiProperty() @IsISO4217CurrencyCode() currencyCode!: string;
  @ApiProperty() @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @ApiProperty() @IsString() @Length(8, 150) idempotencyKey!: string;
  @ApiProperty() @IsString() @Length(8, 100) correlationId!: string;
  @ApiProperty() @IsISO8601() expiresAt!: string;
  @ApiProperty({ enum: PayAcceptedMethod, isArray: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ArrayUnique()
  @IsEnum(PayAcceptedMethod, { each: true })
  acceptedMethods!: PayAcceptedMethod[];
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) saleId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) orderId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) invoiceId?: string;
}

export class PaymentRequestSessionDto {
  @ApiProperty() @IsUUID() operatorSessionId!: string;
}

export class PaymentRequestQueryDto extends PayEnvironmentQueryDto {
  @ApiProperty() @IsUUID() operatorSessionId!: string;
}

export class CancelPaymentRequestDto extends PaymentRequestSessionDto {
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
}
