import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsISO8601, IsOptional, IsString, IsUUID, Length } from "class-validator";

export class PayEnvironmentQueryDto {
  @ApiProperty() @IsString() @Length(1, 30) environment!: string;
}

export class CreateTerminalBindingDto {
  @ApiProperty() @IsUUID() registerId!: string;
  @ApiProperty() @IsUUID() terminalId!: string;
  @ApiPropertyOptional() @IsOptional() @IsISO8601() expiresAt?: string;
}

export class RevokeTerminalBindingDto {
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
}

export class OpenOperatorSessionDto {
  @ApiProperty() @IsUUID() registerId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() terminalBindingId?: string;
  @ApiProperty() @IsISO8601() expiresAt!: string;
}

export class CloseOperatorSessionDto {
  @ApiProperty() @IsString() @Length(3, 500) reason!: string;
}
