import { ApiProperty } from "@nestjs/swagger";
import { IsString, Length } from "class-validator";

export class ExecuteSavingsRepairDto {
  @ApiProperty()
  @IsString()
  @Length(5, 1000)
  reason!: string;
}
