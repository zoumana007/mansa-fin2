import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsString, IsUUID, Length } from "class-validator";

export class ProposeSavingsReviewDto {
  @ApiProperty({ enum: ["WITHDRAWAL", "RULE_RUN"] })
  @IsIn(["WITHDRAWAL", "RULE_RUN"])
  kind!: "WITHDRAWAL" | "RULE_RUN";

  @ApiProperty()
  @IsUUID()
  operationId!: string;

  @ApiProperty()
  @IsString()
  @Length(5, 1000)
  reason!: string;
}

export class DecideSavingsReviewDto {
  @ApiProperty()
  @IsBoolean()
  approved!: boolean;

  @ApiProperty()
  @IsString()
  @Length(5, 1000)
  reason!: string;
}
