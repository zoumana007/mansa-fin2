import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Min } from "class-validator";

export class CreateSupportTicketDto {
  @ApiProperty() @IsString() @Length(2, 100) @Matches(/^[a-z0-9_.-]+$/) productCode!: string;
  @ApiProperty() @IsString() @Length(2, 100) @Matches(/^[a-z0-9_.-]+$/) categoryCode!: string;
  @ApiProperty() @IsString() @Length(3, 150) subject!: string;
  @ApiProperty() @IsString() @Length(10, 2000) description!: string;
  @ApiProperty({ enum: ["LOW", "NORMAL", "HIGH", "URGENT", "CRITICAL"] })
  @IsIn(["LOW", "NORMAL", "HIGH", "URGENT", "CRITICAL"])
  priority!: "LOW" | "NORMAL" | "HIGH" | "URGENT" | "CRITICAL";
  @ApiProperty({ pattern: "^[A-Z]{2}$" }) @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @ApiProperty() @IsString() @Length(2, 30) environment!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) correlationId?: string;
}

export class AddSupportMessageDto {
  @ApiProperty() @IsString() @Length(1, 2000) body!: string;
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) expectedVersion!: number;
}
