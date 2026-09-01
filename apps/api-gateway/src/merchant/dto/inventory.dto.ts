import { ApiProperty } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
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
import { Type } from "class-transformer";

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

export class CreateInventoryTransferLineDto {
  @ApiProperty() @IsUUID() catalogItemId!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() catalogVariantId?: string;
  @ApiProperty({ pattern: "^[1-9][0-9]*$" }) @Matches(/^[1-9][0-9]*$/) quantity!: string;
}

export class CreateInventoryTransferDto {
  @ApiProperty() @IsUUID() sourceLocationId!: string;
  @ApiProperty() @IsUUID() destinationLocationId!: string;
  @ApiProperty() @IsString() @Length(2, 500) reason!: string;
  @ApiProperty({ type: [CreateInventoryTransferLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CreateInventoryTransferLineDto)
  lines!: CreateInventoryTransferLineDto[];
}

export class TransitionInventoryTransferDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty() @IsString() @Length(2, 500) reason!: string;
}

export class ReceiveInventoryTransferLineDto {
  @ApiProperty() @IsUUID() lineId!: string;
  @ApiProperty({ pattern: "^[0-9]+$" }) @Matches(/^[0-9]+$/) receivedQuantity!: string;
}

export class ReceiveInventoryTransferDto extends TransitionInventoryTransferDto {
  @ApiProperty() @IsString() @Length(2, 200) proofReference!: string;
  @ApiProperty({ type: [ReceiveInventoryTransferLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReceiveInventoryTransferLineDto)
  lines!: ReceiveInventoryTransferLineDto[];
}
