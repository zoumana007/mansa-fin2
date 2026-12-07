import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  IsArray,
  IsBoolean,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";

export class QuoteMansaTransferDto {
  @ApiProperty() @IsUUID() senderWalletId!: string;
  @ApiProperty({ description: "Identifiant Mansa ou nom d’utilisateur" })
  @IsString()
  @Length(3, 30)
  @Matches(/^[a-z0-9_.-]+$/)
  recipientHandle!: string;
  @ApiProperty({ description: "Montant entier dans l’unité minimale" })
  @Matches(/^[1-9]\d*$/)
  amount!: string;
}
export class DecideTransferReviewDto {
  @ApiProperty({ enum: ["APPROVE", "REJECT"] }) @IsString() decision!: "APPROVE" | "REJECT";
  @ApiProperty() @IsString() @Length(5, 500) reason!: string;
}

export class CreateMansaTransferDto {
  @ApiProperty() @IsUUID() senderWalletId!: string;
  @ApiProperty({ description: "Identifiant Mansa ou nom d’utilisateur" })
  @IsString()
  @Length(3, 30)
  @Matches(/^[a-z0-9_.-]+$/)
  recipientHandle!: string;
  @ApiProperty({ description: "Montant entier dans l’unité minimale" })
  @Matches(/^[1-9]\d*$/)
  amount!: string;
  @ApiProperty({ pattern: "^[A-Z]{3}$" }) @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @ApiProperty({ pattern: "^[A-Z]{2}$" }) @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @ApiProperty() @IsString() @Length(2, 30) environment!: string;
  @ApiProperty()
  @IsString()
  @Length(8, 150)
  @Matches(/^(?!scheduled:)/u)
  idempotencyKey!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 280) message?: string;
  @ApiPropertyOptional({ description: "Total débité confirmé par le client, en unité minimale" })
  @IsOptional()
  @Matches(/^[1-9]\d{0,38}$/)
  expectedTotalDebit?: string;
}

export class ReconcileMansaTransferDto extends CreateMansaTransferDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  reviewedTransferId?: string;
}

export class CreateScheduledTransferDto extends CreateMansaTransferDto {
  @ApiProperty({ enum: ["ONCE", "WEEKLY", "MONTHLY", "CUSTOM_DAYS"] })
  @IsIn(["ONCE", "WEEKLY", "MONTHLY", "CUSTOM_DAYS"])
  frequency!: "ONCE" | "WEEKLY" | "MONTHLY" | "CUSTOM_DAYS";
  @ApiProperty({ description: "Date et heure UTC de la première exécution" })
  @IsDateString()
  firstExecutionAt!: string;
  @ApiPropertyOptional({ description: "Obligatoire pour CUSTOM_DAYS" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  intervalDays?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endsAt?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000)
  maxOccurrences?: number;
}

export class CreateClientPaymentRequestDto {
  @ApiPropertyOptional({
    description: "Identifiant Mansa ou nom d’utilisateur; absent pour un lien personnel",
  })
  @IsOptional()
  @IsString()
  @Length(3, 30)
  @Matches(/^[a-z0-9_.-]+$/)
  recipientHandle?: string;
  @ApiPropertyOptional({
    description: "Montant entier dans l’unité minimale; absent pour un montant libre",
  })
  @IsOptional()
  @Matches(/^[1-9]\d*$/)
  amount?: string;
  @ApiProperty({ pattern: "^[A-Z]{3}$" }) @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @ApiProperty({ pattern: "^[A-Z]{2}$" }) @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @ApiProperty() @IsString() @Length(2, 30) environment!: string;
  @ApiProperty() @IsString() @Length(8, 150) idempotencyKey!: string;
  @ApiPropertyOptional({
    description:
      "Compatibilité des demandes déjà enregistrées ; le serveur fixe la nouvelle échéance.",
  })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 280) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) reference?: string;
  @ApiPropertyOptional({ default: 1, maximum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1)
  maxUses?: number;
}

export class AcceptClientPaymentRequestDto {
  @ApiProperty() @IsUUID() payerWalletId!: string;
  @ApiPropertyOptional({ description: "Obligatoire uniquement pour une demande à montant libre" })
  @IsOptional()
  @Matches(/^[1-9]\d*$/)
  amount?: string;
  @ApiProperty() @IsString() @Length(8, 150) idempotencyKey!: string;
  @ApiProperty() @IsUUID() pricingRuleId!: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[1-9]\d{0,38}$/) expectedTotalDebit?: string;
}

export class QuoteClientPaymentRequestDto {
  @ApiPropertyOptional() @IsOptional() @Matches(/^[1-9]\d*$/) amount?: string;
}

export class CreateClientBeneficiaryDto {
  @ApiProperty() @IsString() @Length(3, 30) @Matches(/^[a-z0-9_.-]+$/) recipientHandle!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 80) nickname?: string;
}
export class UpdateClientBeneficiaryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 80) nickname?: string;
  @ApiPropertyOptional() @IsOptional() isFavorite?: boolean;
  @ApiPropertyOptional() @IsOptional() status?: "ACTIVE" | "HIDDEN" | "BLOCKED";
}
export class CreateBeneficiaryReportDto {
  @ApiProperty() @IsString() @Length(5, 500) reason!: string;
  @ApiProperty({ pattern: "^[A-Z]{2}$" }) @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @ApiProperty() @IsString() @Length(2, 30) environment!: string;
  @ApiProperty({ example: "fr-FR" }) @Matches(/^[a-z]{2}(?:-[A-Z]{2})?$/) locale!: string;
}
export class UpdateBeneficiaryReportDto {
  @ApiProperty({ enum: ["IN_REVIEW", "RESOLVED", "DISMISSED"] }) @IsString() status!:
    "IN_REVIEW" | "RESOLVED" | "DISMISSED";
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 1000) resolutionNote?: string;
}
export class ExpenseShareParticipantDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() externalGuest?: boolean;
  @ApiProperty() @IsString() @Length(1, 100) participantRef!: string;
  @ApiProperty() @Matches(/^[1-9]\d*$/) amount!: string;
}
export class CreateExpenseShareDto {
  @ApiPropertyOptional() @IsOptional() @Matches(/^esh_[a-f0-9]{32}$/) clientRequestKey?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() sourceTransactionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(4, 50) expenseGroupReference?: string;
  @ApiProperty() @Matches(/^[1-9]\d*$/) totalAmount!: string;
  @ApiProperty({ pattern: "^[A-Z]{3}$" }) @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @ApiProperty({ pattern: "^[A-Z]{2}$" }) @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @ApiProperty() @IsString() @Length(2, 30) environment!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 280) description?: string;
  @ApiProperty({ type: [ExpenseShareParticipantDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExpenseShareParticipantDto)
  participants!: ExpenseShareParticipantDto[];
}
export class CreateExpenseGroupDto {
  @ApiProperty() @IsString() @Length(1, 80) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 280) description?: string;
  @ApiProperty({ pattern: "^[A-Z]{2}$" }) @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @ApiProperty() @IsString() @Length(2, 30) environment!: string;
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  @Length(1, 100, { each: true })
  memberHandles!: string[];
}
export class BindMansaTransferPricingLedgerDto {
  @ApiProperty() @IsUUID() operatingContextId!: string;
  @ApiProperty() @IsUUID() feeRevenueLedgerAccountId!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() taxLedgerAccountId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() commissionLedgerAccountId?: string;
}
