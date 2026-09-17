import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, Length, Matches } from "class-validator";

const contactTypes = ["PHONE", "EMAIL"] as const;
const channels = ["SMS", "WHATSAPP", "EMAIL_OTP", "EMAIL_MAGIC_LINK"] as const;
const purposes = ["SIGNUP_PHONE_VERIFY", "SIGNUP_EMAIL_VERIFY"] as const;
const sources = [
  "OS_AUTOFILL",
  "ANDROID_RETRIEVAL",
  "KEYBOARD_SUGGESTION",
  "PASTE",
  "MANUAL_ENTRY",
  "UNKNOWN",
] as const;

export class CreateVerificationChallengeDto {
  @ApiProperty({ enum: contactTypes })
  @IsIn(contactTypes)
  contactType!: (typeof contactTypes)[number];
  @ApiProperty() @IsString() @Length(3, 320) contact!: string;
  @ApiProperty({ enum: purposes }) @IsIn(purposes) purpose!: (typeof purposes)[number];
  @ApiProperty({ enum: channels }) @IsIn(channels) channel!: (typeof channels)[number];
  @ApiProperty({ minLength: 16, maxLength: 100 })
  @Matches(/^[A-Za-z0-9._-]{16,100}$/)
  clientRequestId!: string;
  @ApiPropertyOptional({ pattern: "^[A-Z]{2}$" })
  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
}

export class VerifyVerificationChallengeDto {
  @ApiProperty({ minLength: 6, maxLength: 6 }) @Matches(/^\d{6}$/) code!: string;
  @ApiProperty({ minLength: 16, maxLength: 100 })
  @Matches(/^[A-Za-z0-9._-]{16,100}$/)
  verificationRequestId!: string;
  @ApiPropertyOptional({ enum: sources })
  @IsOptional()
  @IsIn(sources)
  source?: (typeof sources)[number];
}
