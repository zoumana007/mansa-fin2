import { ApiProperty } from "@nestjs/swagger";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from "class-validator";
import type { MerchantQrSummaryPeriod } from "../merchant-summary.js";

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

export class CreateDynamicMerchantQrDto {
  @ApiProperty({ pattern: "^[1-9][0-9]*$" }) @Matches(/^[1-9][0-9]*$/) amount!: string;
  @ApiProperty() @IsString() @Length(8, 100) transactionReference!: string;
  @ApiProperty({ minimum: 30, maximum: 900 })
  @IsInt()
  @Min(30)
  @Max(900)
  expirationSeconds!: number;
}

export class ResolveMerchantQrDto {
  @ApiProperty() @IsString() @Length(100, 4000) qrPayload!: string;
}

export class CancelMerchantQrDto {
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
}

export class MerchantQrSummaryQueryDto {
  @ApiProperty({ enum: ["P7D", "P30D", "ALL"], default: "P30D" })
  @IsIn(["P7D", "P30D", "ALL"])
  period: MerchantQrSummaryPeriod = "P30D";
}

export class MerchantReceiptQueryDto extends MerchantQrSummaryQueryDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  cursor?: string;
}
