import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsInt, IsString, Length, Min } from "class-validator";

const privacyRequestTypes = [
  "ACCESS",
  "RECTIFICATION",
  "ERASURE",
  "RESTRICTION",
  "OBJECTION",
  "PORTABILITY",
  "WITHDRAWAL",
  "AUTOMATED_DECISION_CONTEST",
  "COMPLAINT",
] as const;

export class CreatePrivacyRequestDto {
  @ApiProperty({ enum: privacyRequestTypes })
  @IsIn(privacyRequestTypes)
  type!: (typeof privacyRequestTypes)[number];

  @ApiProperty({ minLength: 10, maxLength: 2000 })
  @IsString()
  @Length(10, 2000)
  description!: string;

  @ApiProperty({ minLength: 8, maxLength: 150 })
  @IsString()
  @Length(8, 150)
  idempotencyKey!: string;
}

export class CancelPrivacyRequestDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion!: number;
}
