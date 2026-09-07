import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsObject, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";

export class FinishPasskeyRegistrationDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  challengeId!: string;

  @ApiProperty({ type: "object", additionalProperties: true })
  @IsObject()
  response!: object;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;
}

export class FinishPasskeyAuthenticationDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  challengeId!: string;

  @ApiProperty({ type: "object", additionalProperties: true })
  @IsObject()
  response!: object;
}
