import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from "class-validator";

const requiredLegalPurposes = ["TERMS_OF_SERVICE", "PRIVACY_POLICY"] as const;

export class LegalConsentDto {
  @ApiProperty({ enum: requiredLegalPurposes })
  @IsIn(requiredLegalPurposes)
  purpose!: (typeof requiredLegalPurposes)[number];

  @ApiProperty({ minLength: 2, maxLength: 100 })
  @IsString()
  @Length(2, 100)
  policyVersion!: string;
}

export class DeviceDto {
  @ApiProperty({ minLength: 16, maxLength: 200 })
  @IsString()
  @Length(16, 200)
  identifier!: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  operatingSystem?: string;

  @ApiPropertyOptional({ maxLength: 50 })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  applicationVersion?: string;
}

export class RegisterDto {
  @ApiProperty()
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 100 })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  firstName?: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 100 })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  lastName?: string;

  @ApiPropertyOptional({ pattern: "^[a-z][a-z0-9_]{2,29}$" })
  @IsOptional()
  @Matches(/^[a-z][a-z0-9_]{2,29}$/)
  username?: string;

  @ApiProperty({ minLength: 12, maxLength: 128 })
  @IsString()
  @Length(12, 128)
  @Matches(/[a-z]/, { message: "password must contain a lowercase letter" })
  @Matches(/[A-Z]/, { message: "password must contain an uppercase letter" })
  @Matches(/[0-9]/, { message: "password must contain a digit" })
  password!: string;

  @ApiProperty({ type: DeviceDto })
  @ValidateNested()
  @Type(() => DeviceDto)
  device!: DeviceDto;

  @ApiProperty({ pattern: "^[A-Z]{2}$" })
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiProperty({ pattern: "^[A-Z]{3}$" })
  @Matches(/^[A-Z]{3}$/)
  currencyCode!: string;

  @ApiProperty()
  @IsString()
  @Length(2, 30)
  environment!: string;

  @ApiProperty({ example: "fr-FR" })
  @Matches(/^[a-z]{2}(?:-[A-Z]{2})?$/)
  locale!: string;

  @ApiProperty({ type: [LegalConsentDto] })
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => LegalConsentDto)
  legalConsents!: LegalConsentDto[];
}

export class LoginDto {
  @ApiProperty()
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @ApiProperty({ minLength: 12, maxLength: 128 })
  @IsString()
  @Length(12, 128)
  password!: string;

  @ApiProperty({ type: DeviceDto })
  @ValidateNested()
  @Type(() => DeviceDto)
  device!: DeviceDto;
}

export class RefreshDto {
  @ApiProperty()
  @IsString()
  @Length(40, 300)
  refreshToken!: string;
}

export class LogoutDto extends RefreshDto {}

export class StartPasswordRecoveryDto {
  @ApiProperty() @IsEmail() @MaxLength(320) email!: string;
}

export class VerifyPasswordRecoveryDto {
  @ApiProperty({ format: "uuid" }) @IsString() @Matches(/^[0-9a-f-]{36}$/i) challengeId!: string;
  @ApiProperty({ minLength: 6, maxLength: 6 }) @Matches(/^\d{6}$/) code!: string;
  @ApiProperty({ minLength: 16, maxLength: 100 })
  @Matches(/^[A-Za-z0-9._-]{16,100}$/)
  verificationRequestId!: string;
}

export class CompletePasswordRecoveryDto {
  @ApiProperty() @IsString() @Length(40, 2000) recoveryToken!: string;
  @ApiProperty({ minLength: 12, maxLength: 128 })
  @IsString()
  @Length(12, 128)
  @Matches(/[a-z]/, { message: "password must contain a lowercase letter" })
  @Matches(/[A-Z]/, { message: "password must contain an uppercase letter" })
  @Matches(/[0-9]/, { message: "password must contain a digit" })
  password!: string;
}
