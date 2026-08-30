import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, Length, Matches } from "class-validator";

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
}
