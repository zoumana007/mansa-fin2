import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Min,
} from "class-validator";

const PAY_METHODS = [
  "MANSA_QR",
  "MANSA_INTERNAL_TRANSFER",
  "CARD_CONTACTLESS",
  "CARD_CHIP",
  "MOBILE_MONEY",
] as const;
const ENTITLEMENT_LEVELS = ["PILOT", "LIMITED"] as const;

export class ConfigurePayMethodCapabilityDto {
  @ApiProperty({ enum: PAY_METHODS }) @IsIn(PAY_METHODS) method!: (typeof PAY_METHODS)[number];
  @ApiProperty() @IsBoolean() enabled!: boolean;
  @ApiProperty() @IsBoolean() countryReady!: boolean;
  @ApiProperty() @IsBoolean() legalReady!: boolean;
  @ApiProperty() @IsBoolean() complianceReady!: boolean;
  @ApiProperty() @IsBoolean() riskReady!: boolean;
  @ApiProperty() @IsBoolean() pricingReady!: boolean;
  @ApiProperty() @IsBoolean() providerReady!: boolean;
  @ApiProperty() @IsBoolean() requiresTerminal!: boolean;
  @ApiProperty({ isArray: true })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  requiredTerminalCapabilities!: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 100) qrSchemeReference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 100) acquirerReference?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 100)
  mobileMoneyProviderReference?: string;
  @ApiProperty() @IsString() @Length(2, 150) configurationReference!: string;
  @ApiProperty() @IsInt() @Min(1) configurationVersion!: number;
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
}

export class CreatePayEntitlementDto {
  @ApiProperty() @IsString() @Length(8, 150) idempotencyKey!: string;
  @ApiProperty({ enum: ENTITLEMENT_LEVELS })
  @IsIn(ENTITLEMENT_LEVELS)
  level!: (typeof ENTITLEMENT_LEVELS)[number];
  @ApiProperty() @IsISO8601() validFrom!: string;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() expiresAt?: string;
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
}

export class PayEntitlementTransitionDto {
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
}
