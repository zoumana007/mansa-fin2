import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsInt, IsString, IsUUID, Length, Matches, Min } from "class-validator";

export class CreateMerchantProfileDto {
  @ApiProperty() @IsUUID() settlementWalletId!: string;
  @ApiProperty() @IsString() @Length(2, 200) tradeName!: string;
  @ApiProperty() @IsString() @Length(2, 250) legalName!: string;
  @ApiProperty() @Matches(/^[A-Z0-9_-]{2,50}$/) categoryCode!: string;
  @ApiProperty() @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @ApiProperty() @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @ApiProperty() @IsString() @Length(2, 30) environment!: string;
}

export class ReviewMerchantKybDto {
  @ApiProperty({
    enum: [
      "IN_PROGRESS",
      "SUBMITTED",
      "MANUAL_REVIEW",
      "ADDITIONAL_INFORMATION_REQUIRED",
      "APPROVED",
      "REJECTED",
      "EXPIRED",
      "SUSPENDED",
    ],
  })
  @IsIn([
    "IN_PROGRESS",
    "SUBMITTED",
    "MANUAL_REVIEW",
    "ADDITIONAL_INFORMATION_REQUIRED",
    "APPROVED",
    "REJECTED",
    "EXPIRED",
    "SUSPENDED",
  ])
  kybStatus!:
    | "IN_PROGRESS"
    | "SUBMITTED"
    | "MANUAL_REVIEW"
    | "ADDITIONAL_INFORMATION_REQUIRED"
    | "APPROVED"
    | "REJECTED"
    | "EXPIRED"
    | "SUSPENDED";
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
}

export class UpdateMerchantStatusDto {
  @ApiProperty({ enum: ["ACTIVE", "SUSPENDED", "CLOSED"] })
  @IsIn(["ACTIVE", "SUSPENDED", "CLOSED"])
  status!: "ACTIVE" | "SUSPENDED" | "CLOSED";
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
}
