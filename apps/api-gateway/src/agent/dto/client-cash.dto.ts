import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsString, IsUUID, Length, Matches } from "class-validator";

export class ClientCashFeeQuoteDto {
  @ApiProperty()
  @IsUUID()
  walletId!: string;

  @ApiProperty({ enum: ["DEPOSIT", "WITHDRAWAL"] })
  @IsIn(["DEPOSIT", "WITHDRAWAL"])
  operationType!: "DEPOSIT" | "WITHDRAWAL";

  @ApiProperty({ description: "Montant entier dans l’unité minimale" })
  @Matches(/^[1-9]\d*$/)
  amount!: string;
}

export class ClientCashWithdrawalAuthorizationDto {
  @ApiProperty()
  @IsUUID()
  walletId!: string;

  @ApiProperty()
  @IsString()
  @Length(5, 50)
  agentReference!: string;

  @ApiProperty({ description: "Montant entier dans l’unité minimale" })
  @Matches(/^[1-9]\d*$/)
  amount!: string;
}

export class ClientCashAgentListDto {
  @ApiProperty()
  @IsUUID()
  walletId!: string;
}

export class ClientCashSupportReasonDto {
  @ApiProperty()
  @IsString()
  @Length(3, 120)
  reason!: string;
}
