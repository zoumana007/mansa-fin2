import { ApiProperty } from "@nestjs/swagger";
import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Min,
} from "class-validator";

export class CreateCatalogItemDto {
  @ApiProperty({ enum: ["PRODUCT", "SERVICE", "PACKAGE", "FEE", "OTHER"] })
  @IsIn(["PRODUCT", "SERVICE", "PACKAGE", "FEE", "OTHER"])
  type!: "PRODUCT" | "SERVICE" | "PACKAGE" | "FEE" | "OTHER";

  @ApiProperty() @IsString() @Length(2, 200) name!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(1, 2000) description?: string;
  @ApiProperty({ required: false }) @IsOptional() @Matches(/^[A-Za-z0-9._-]{1,100}$/) sku?: string;
  @ApiProperty({ required: false })
  @IsOptional()
  @Matches(/^[A-Za-z0-9._-]{1,100}$/)
  barcode?: string;
  @ApiProperty({ pattern: "^[0-9]+$" }) @Matches(/^[0-9]+$/) priceAmount!: string;
  @ApiProperty() @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @ApiProperty() @IsString() @Length(1, 50) unit!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() categoryId?: string;
}

export class UpdateCatalogItemDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;

  @ApiProperty({ required: false, enum: ["PRODUCT", "SERVICE", "PACKAGE", "FEE", "OTHER"] })
  @IsOptional()
  @IsIn(["PRODUCT", "SERVICE", "PACKAGE", "FEE", "OTHER"])
  type?: "PRODUCT" | "SERVICE" | "PACKAGE" | "FEE" | "OTHER";

  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(2, 200) name?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(1, 2000) description?: string;
  @ApiProperty({ required: false }) @IsOptional() @Matches(/^[A-Za-z0-9._-]{1,100}$/) sku?: string;
  @ApiProperty({ required: false })
  @IsOptional()
  @Matches(/^[A-Za-z0-9._-]{1,100}$/)
  barcode?: string;
  @ApiProperty({ required: false, pattern: "^[0-9]+$" })
  @IsOptional()
  @Matches(/^[0-9]+$/)
  priceAmount?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(1, 50) unit?: string;
  @ApiProperty({ required: false, enum: ["DRAFT", "ACTIVE", "ARCHIVED"] })
  @IsOptional()
  @IsIn(["DRAFT", "ACTIVE", "ARCHIVED"])
  status?: "DRAFT" | "ACTIVE" | "ARCHIVED";
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() categoryId?: string;
}

export class CreateCatalogCategoryDto {
  @ApiProperty() @IsString() @Length(2, 120) name!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsUUID() parentId?: string;
}

export class ArchiveCatalogCategoryDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
}

export class CreateCatalogVariantDto {
  @ApiProperty() @IsString() @Length(2, 160) name!: string;
  @ApiProperty({ example: { taille: "M", couleur: "Bleu" } })
  @IsObject()
  attributes!: Record<string, string>;
  @ApiProperty({ required: false }) @IsOptional() @Matches(/^[A-Za-z0-9._-]{1,100}$/) sku?: string;
  @ApiProperty({ required: false })
  @IsOptional()
  @Matches(/^[A-Za-z0-9._-]{1,100}$/)
  barcode?: string;
  @ApiProperty({ pattern: "^[0-9]+$" }) @Matches(/^[0-9]+$/) priceAmount!: string;
  @ApiProperty() @Matches(/^[A-Z]{3}$/) currencyCode!: string;
}

export class UpdateCatalogVariantDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(2, 160) name?: string;
  @ApiProperty({ required: false, example: { taille: "L" } })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, string>;
  @ApiProperty({ required: false }) @IsOptional() @Matches(/^[A-Za-z0-9._-]{1,100}$/) sku?: string;
  @ApiProperty({ required: false })
  @IsOptional()
  @Matches(/^[A-Za-z0-9._-]{1,100}$/)
  barcode?: string;
  @ApiProperty({ required: false, pattern: "^[0-9]+$" })
  @IsOptional()
  @Matches(/^[0-9]+$/)
  priceAmount?: string;
  @ApiProperty({ required: false, enum: ["DRAFT", "ACTIVE", "ARCHIVED"] })
  @IsOptional()
  @IsIn(["DRAFT", "ACTIVE", "ARCHIVED"])
  status?: "DRAFT" | "ACTIVE" | "ARCHIVED";
}
