import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

export class AddressLocationDto {
  @IsLatitude() latitude!: number;
  @IsLongitude() longitude!: number;
  @IsOptional() @IsInt() @Min(1) @Max(100_000) accuracyMeters?: number;
}
export class UpsertProfileDto {
  @ApiProperty() @Matches(/^[a-z][a-z0-9_]{2,29}$/) username!: string;
  @ApiProperty() @IsString() @Length(1, 100) firstName!: string;
  @ApiProperty() @IsString() @Length(1, 100) lastName!: string;
}
export class ResolvePhoneContactsDto {
  @ApiProperty({ type: [String], maxItems: 500 })
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  contacts!: string[];

  @ApiProperty({ pattern: "^[A-Z]{2}$", required: false })
  @Matches(/^[A-Z]{2}$/)
  defaultCountryCode?: string;
}

export class CreateClientAddressDto {
  @ApiProperty() @IsString() @Length(1, 80) label!: string;
  @ApiProperty() @IsString() @Length(1, 200) recipientName!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 200) line1?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 200) line2?: string;
  @ApiProperty() @IsString() @Length(1, 100) city!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) region?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 30) postalCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) neighborhood?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 200) landmark?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\+[1-9]\d{6,14}$/) contactPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 500) deliveryInstructions?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 160) pickupPointLabel?: string;
  @ApiProperty({ pattern: "^[A-Z]{2}$" }) @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDelivery?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AddressLocationDto)
  location?: AddressLocationDto;
}

export class UpdateClientAddressDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 80) label?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 200) recipientName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 200) line1?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 200) line2?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) region?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 30) postalCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) neighborhood?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 200) landmark?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\+[1-9]\d{6,14}$/) contactPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 500) deliveryInstructions?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 160) pickupPointLabel?: string;
  @ApiPropertyOptional({ pattern: "^[A-Z]{2}$" })
  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDelivery?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => AddressLocationDto)
  location?: AddressLocationDto;
}
