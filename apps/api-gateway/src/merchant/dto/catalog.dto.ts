import { ApiProperty } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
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

export class CreateCatalogOptionDto {
  @ApiProperty({ enum: ["OPTION", "SUPPLEMENT"] }) @IsIn(["OPTION", "SUPPLEMENT"]) kind!:
    "OPTION" | "SUPPLEMENT";
  @ApiProperty({ enum: ["BOOLEAN", "SINGLE_SELECT", "MULTI_SELECT", "TEXT", "NUMBER"] })
  @IsIn(["BOOLEAN", "SINGLE_SELECT", "MULTI_SELECT", "TEXT", "NUMBER"])
  inputType!: "BOOLEAN" | "SINGLE_SELECT" | "MULTI_SELECT" | "TEXT" | "NUMBER";
  @ApiProperty() @Matches(/^[a-z][a-z0-9_]{1,79}$/) key!: string;
  @ApiProperty() @IsString() @Length(2, 160) label!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(1, 500) helpText?: string;
  @ApiProperty() @IsBoolean() required!: boolean;
  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  values?: string[];
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(1, 200) defaultValue?: string;
  @ApiProperty({ default: 0 }) @IsInt() @Min(0) @Max(10000) displayOrder!: number;
  @ApiProperty({ pattern: "^[0-9]+$" }) @Matches(/^[0-9]+$/) additionalPriceAmount!: string;
  @ApiProperty({ default: 0 }) @IsInt() @Min(0) @Max(525600) additionalDurationMinutes!: number;
}

export class UpdateCatalogOptionDto {
  @ApiProperty() @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(2, 160) label?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsBoolean() required?: boolean;
  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  values?: string[];
  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  displayOrder?: number;
  @ApiProperty({ required: false, pattern: "^[0-9]+$" })
  @IsOptional()
  @Matches(/^[0-9]+$/)
  additionalPriceAmount?: string;
  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(525600)
  additionalDurationMinutes?: number;
  @ApiProperty({ required: false, enum: ["DRAFT", "ACTIVE", "ARCHIVED"] })
  @IsOptional()
  @IsIn(["DRAFT", "ACTIVE", "ARCHIVED"])
  status?: "DRAFT" | "ACTIVE" | "ARCHIVED";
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
