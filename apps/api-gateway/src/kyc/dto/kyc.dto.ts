import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsDateString,
  IsHexadecimal,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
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
  @ApiProperty({
    enum: [
      "IDENTITY_FRONT",
      "IDENTITY_BACK",
      "PASSPORT",
      "PROOF_OF_ADDRESS",
      "SELFIE",
      "LIVENESS_VIDEO",
      "OTHER",
    ],
  })
  @IsIn([
    "IDENTITY_FRONT",
    "IDENTITY_BACK",
    "PASSPORT",
    "PROOF_OF_ADDRESS",
    "SELFIE",
    "LIVENESS_VIDEO",
    "OTHER",
  ])
  kind!:
    | "IDENTITY_FRONT"
    | "IDENTITY_BACK"
    | "PASSPORT"
    | "PROOF_OF_ADDRESS"
    | "SELFIE"
    | "LIVENESS_VIDEO"
    | "OTHER";
}
export class RequestKycDocumentUploadDto {
  @ApiProperty({ enum: ["image/jpeg", "image/png", "application/pdf"] })
  @IsIn(["image/jpeg", "image/png", "application/pdf"])
  contentType!: "image/jpeg" | "image/png" | "application/pdf";

  @ApiProperty({
    description: "SHA-256 hexadécimal du fichier à envoyer",
    minLength: 64,
    maxLength: 64,
  })
  @IsHexadecimal()
  @Length(64, 64)
  contentHash!: string;

  @ApiProperty({ minimum: 1, maximum: 10_485_760 })
  @IsInt()
  @Min(1)
  @Max(10_485_760)
  byteSize!: number;
}
export class ConfirmKycDocumentUploadDto extends RequestKycDocumentUploadDto {}
export class PrepareManualKycDocumentDto extends RequestKycDocumentUploadDto {
  @IsIn(["PASSPORT", "IDENTITY_FRONT", "IDENTITY_BACK"])
  kind!: "PASSPORT" | "IDENTITY_FRONT" | "IDENTITY_BACK";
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
