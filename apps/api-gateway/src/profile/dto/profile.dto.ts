import { ApiProperty } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsString, Length, Matches, MaxLength } from "class-validator";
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
