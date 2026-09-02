import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateNested,
} from "class-validator";

export class CreateMerchantOrderLineDto {
  @ApiProperty() @IsUUID() catalogItemId!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() catalogVariantId?: string;
  @ApiProperty({ pattern: "^[1-9][0-9]*$" }) @Matches(/^[1-9][0-9]*$/) quantity!: string;
}

export class CreateMerchantOrderDto {
  @ApiProperty({
    enum: [
      "COUNTER",
      "ON_SITE",
      "ONLINE",
      "PHONE",
      "HUB",
      "DELIVERY",
      "TAKEAWAY",
      "SUPPLIER",
      "RESERVATION",
      "INSTITUTIONAL",
    ],
  })
  @IsIn([
    "COUNTER",
    "ON_SITE",
    "ONLINE",
    "PHONE",
    "HUB",
    "DELIVERY",
    "TAKEAWAY",
    "SUPPLIER",
    "RESERVATION",
    "INSTITUTIONAL",
  ])
  type!:
    | "COUNTER"
    | "ON_SITE"
    | "ONLINE"
    | "PHONE"
    | "HUB"
    | "DELIVERY"
    | "TAKEAWAY"
    | "SUPPLIER"
    | "RESERVATION"
    | "INSTITUTIONAL";
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() locationId?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(2, 500) note?: string;
  @ApiProperty({ type: [CreateMerchantOrderLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CreateMerchantOrderLineDto)
  lines!: CreateMerchantOrderLineDto[];
}
