import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Min,
} from "class-validator";
export class StartKycDto {
  @ApiProperty({ pattern: "^[A-Z]{2}$" }) @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @ApiProperty({ enum: ["LEVEL_1", "LEVEL_2", "LEVEL_3"] })
  @IsIn(["LEVEL_1", "LEVEL_2", "LEVEL_3"])
  requestedLevel!: "LEVEL_1" | "LEVEL_2" | "LEVEL_3";
}
export class SubmitKycDto {
  @ApiProperty() @IsString() @Length(6, 150) providerReference!: string;
}
export class RegisterKycDocumentDto {
  @ApiProperty({ enum: ["IDENTITY_FRONT", "IDENTITY_BACK", "PASSPORT", "PROOF_OF_ADDRESS", "SELFIE", "LIVENESS_VIDEO", "OTHER"] })
  @IsIn(["IDENTITY_FRONT", "IDENTITY_BACK", "PASSPORT", "PROOF_OF_ADDRESS", "SELFIE", "LIVENESS_VIDEO", "OTHER"])
  kind!: "IDENTITY_FRONT" | "IDENTITY_BACK" | "PASSPORT" | "PROOF_OF_ADDRESS" | "SELFIE" | "LIVENESS_VIDEO" | "OTHER";
  @ApiProperty() @Matches(/^[a-f0-9]{64}$/) contentHash!: string;
  @ApiProperty() @IsString() @Length(3, 100) contentType!: string;
  @ApiProperty() @IsInt() @Min(1) byteSize!: number;
  @ApiProperty() @IsString() @Length(12, 500) storageKey!: string;
}
export class ReviewKycDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion!: number;

  @ApiProperty({ enum: ["APPROVED", "REJECTED", "ADDITIONAL_INFORMATION_REQUIRED", "SUSPENDED"] })
  @IsIn(["APPROVED", "REJECTED", "ADDITIONAL_INFORMATION_REQUIRED", "SUSPENDED"])
  decision!: "APPROVED" | "REJECTED" | "ADDITIONAL_INFORMATION_REQUIRED" | "SUSPENDED";
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() expiresAt?: string;
}
