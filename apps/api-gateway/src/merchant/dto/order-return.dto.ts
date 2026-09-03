import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Min,
  ValidateNested,
} from "class-validator";

export class CreateMerchantOrderReturnLineDto {
  @ApiProperty() @IsUUID() orderLineId!: string;
  @ApiProperty({ pattern: "^[1-9][0-9]*$" }) @Matches(/^[1-9][0-9]*$/) quantity!: string;
}

export class CreateMerchantOrderReturnDto {
  @ApiProperty() @IsUUID() orderId!: string;
  @ApiProperty() @IsInt() @Min(1) expectedOrderVersion!: number;
  @ApiProperty({
    enum: [
      "IN_STORE_DROP_OFF",
      "MERCHANT_PICKUP",
      "PARTNER_CARRIER",
      "CUSTOMER_CARRIER",
      "DIGITAL_RESOLUTION",
    ],
  })
  @IsIn([
    "IN_STORE_DROP_OFF",
    "MERCHANT_PICKUP",
    "PARTNER_CARRIER",
    "CUSTOMER_CARRIER",
    "DIGITAL_RESOLUTION",
  ])
  method!:
    | "IN_STORE_DROP_OFF"
    | "MERCHANT_PICKUP"
    | "PARTNER_CARRIER"
    | "CUSTOMER_CARRIER"
    | "DIGITAL_RESOLUTION";
  @ApiProperty() @Matches(/^[A-Z0-9_]{2,80}$/) reasonCode!: string;
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Length(2, 500)
  reasonDetails?: string;
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Length(4, 200)
  evidenceReference?: string;
  @ApiProperty({ type: [CreateMerchantOrderReturnLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CreateMerchantOrderReturnLineDto)
  lines!: CreateMerchantOrderReturnLineDto[];
}

export class DecideMerchantOrderReturnDto {
  @ApiProperty({ enum: ["APPROVED", "REJECTED", "CANCELLED"] })
  @IsIn(["APPROVED", "REJECTED", "CANCELLED"])
  targetStatus!: "APPROVED" | "REJECTED" | "CANCELLED";
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty() @IsString() @Length(2, 500) reason!: string;
}

export class ReceiveMerchantOrderReturnLineDto {
  @ApiProperty() @IsUUID() returnLineId!: string;
  @ApiProperty({ pattern: "^[1-9][0-9]*$" }) @Matches(/^[1-9][0-9]*$/) quantity!: string;
}

export class ReceiveMerchantOrderReturnDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty() @IsString() @Length(4, 200) proofReference!: string;
  @ApiProperty({ type: [ReceiveMerchantOrderReturnLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReceiveMerchantOrderReturnLineDto)
  lines!: ReceiveMerchantOrderReturnLineDto[];
}
