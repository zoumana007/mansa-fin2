import { ApiProperty } from "@nestjs/swagger";
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Min,
} from "class-validator";

export class CreateInventoryLocationDto {
  @ApiProperty({ enum: ["STORE", "WAREHOUSE", "REGISTER", "VEHICLE", "DEPOT", "ZONE", "SHELF"] })
  @IsIn(["STORE", "WAREHOUSE", "REGISTER", "VEHICLE", "DEPOT", "ZONE", "SHELF"])
  type!: "STORE" | "WAREHOUSE" | "REGISTER" | "VEHICLE" | "DEPOT" | "ZONE" | "SHELF";

  @ApiProperty() @IsString() @Length(2, 160) name!: string;
  @ApiProperty() @Matches(/^[A-Za-z0-9._-]{2,80}$/) code!: string;
}

export class CreateInventoryMovementDto {
  @ApiProperty() @IsUUID() locationId!: string;
  @ApiProperty() @IsUUID() catalogItemId!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() catalogVariantId?: string;
  @ApiProperty({
    enum: [
      "ENTRY",
      "SALE",
      "RETURN",
      "TRANSFER",
      "CORRECTION",
      "LOSS",
      "THEFT",
      "BREAKAGE",
      "EXPIRATION",
      "PRODUCTION",
      "SUPPLIER_RECEIPT",
      "INVENTORY",
    ],
  })
  @IsIn([
    "ENTRY",
    "SALE",
    "RETURN",
    "TRANSFER",
    "CORRECTION",
    "LOSS",
    "THEFT",
    "BREAKAGE",
    "EXPIRATION",
    "PRODUCTION",
    "SUPPLIER_RECEIPT",
    "INVENTORY",
  ])
  type!:
    | "ENTRY"
    | "SALE"
    | "RETURN"
    | "TRANSFER"
    | "CORRECTION"
    | "LOSS"
    | "THEFT"
    | "BREAKAGE"
    | "EXPIRATION"
    | "PRODUCTION"
    | "SUPPLIER_RECEIPT"
    | "INVENTORY";
  @ApiProperty({
    enum: ["AVAILABLE", "RESERVED", "ON_ORDER", "DAMAGED", "RETURNED", "IN_TRANSFER"],
  })
  @IsIn(["AVAILABLE", "RESERVED", "ON_ORDER", "DAMAGED", "RETURNED", "IN_TRANSFER"])
  bucket!: "AVAILABLE" | "RESERVED" | "ON_ORDER" | "DAMAGED" | "RETURNED" | "IN_TRANSFER";
  @ApiProperty({ pattern: "^-?[1-9][0-9]*$" }) @Matches(/^-?[1-9][0-9]*$/) quantityDelta!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(1) expectedVersion?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(2, 500) reason?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(1, 120) lotReference?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsDateString() expiresAt?: string;
}

export class UpdateInventoryThresholdsDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty({ required: false, nullable: true, pattern: "^[0-9]+$" })
  @IsOptional()
  @Matches(/^[0-9]+$/)
  minimumQuantity?: string | null;
  @ApiProperty({ required: false, nullable: true, pattern: "^[0-9]+$" })
  @IsOptional()
  @Matches(/^[0-9]+$/)
  maximumQuantity?: string | null;
}

export class CreateInventoryCountDto {
  @ApiProperty() @IsUUID() locationId!: string;
  @ApiProperty() @IsString() @Length(2, 160) label!: string;
}

export class RecordInventoryCountLineDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty({ pattern: "^[0-9]+$" }) @Matches(/^[0-9]+$/) countedQuantity!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(2, 500) reason?: string;
}

export class TransitionInventoryCountDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(2, 500) reason?: string;
}
