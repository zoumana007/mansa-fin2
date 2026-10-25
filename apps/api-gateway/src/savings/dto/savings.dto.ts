import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsISO8601,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
} from "class-validator";

export class CreateSavingsVaultDto {
  @ApiProperty()
  @IsUUID()
  sourceWalletId!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 150)
  title!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 80)
  category!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string;

  @ApiPropertyOptional({ description: "Montant cible en unité mineure" })
  @IsOptional()
  @Matches(/^[1-9]\d*$/)
  targetAmount?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  targetDate?: string;

  @ApiPropertyOptional({ description: "Contribution initiale en unité mineure" })
  @IsOptional()
  @Matches(/^[1-9]\d*$/)
  initialContribution?: string;

  @ApiProperty({ description: "Clé d'idempotence de création du coffre" })
  @IsString()
  @Length(8, 100)
  idempotencyKey!: string;
}

export class SavingsVaultMovementDto {
  @ApiProperty()
  @IsUUID()
  walletId!: string;

  @ApiProperty({ description: "Montant en unité mineure" })
  @Matches(/^[1-9]\d*$/)
  amount!: string;

  @ApiProperty()
  @IsString()
  @Length(8, 100)
  idempotencyKey!: string;
}

export class UpdateSavingsVaultStatusDto {
  @ApiProperty({ enum: ["ACTIVE", "PAUSED", "ARCHIVED"] })
  @Matches(/^(ACTIVE|PAUSED|ARCHIVED)$/)
  status!: "ACTIVE" | "PAUSED" | "ARCHIVED";
}

export class AddSavingsVaultParticipantDto {
  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiProperty({ enum: ["CONTRIBUTOR", "VIEWER"] })
  @Matches(/^(CONTRIBUTOR|VIEWER)$/)
  role!: "CONTRIBUTOR" | "VIEWER";
}

export class DecideSavingsVaultWithdrawalDto {
  @ApiProperty()
  @IsBoolean()
  approved!: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(280)
  reason?: string;
}

export class CreateSavingsRuleDto {
  @IsUUID()
  sourceWalletId!: string;
  @Matches(/^[1-9]\d*$/)
  amount!: string;
  @Matches(/^(WEEKLY|MONTHLY|CUSTOM_DAYS)$/)
  frequency!: "WEEKLY" | "MONTHLY" | "CUSTOM_DAYS";
  @IsISO8601()
  firstExecutionAt!: string;
  @IsOptional()
  @Matches(/^\d+$/)
  intervalDays?: string;
  @IsOptional()
  @IsISO8601()
  endsAt?: string;
  @IsOptional()
  @Matches(/^[1-9]\d*$/)
  maxOccurrences?: string;
  @IsString()
  @Length(8, 100)
  idempotencyKey!: string;
}

export class UpdateSavingsRuleStatusDto {
  @Matches(/^(ACTIVE|PAUSED)$/)
  status!: "ACTIVE" | "PAUSED";

  @IsOptional()
  @IsISO8601()
  resumeAt?: string;
}
