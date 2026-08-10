import { randomUUID } from "node:crypto";

import { BadRequestException } from "@nestjs/common";

import type { Prisma } from "../generated/prisma/client.js";
import { canStartCashDailyUsage } from "./cash-limit-policy.js";

export interface CashDailyLimitRule {
  id: string;
  operationType: "DEPOSIT" | "WITHDRAWAL";
  countryCode: string;
  currencyCode: string;
  environment: string;
  timeZone: string;
  dailyAmountLimit: bigint | null;
  dailyCountLimit: number | null;
}

export async function consumeCashDailyLimit(
  database: Prisma.TransactionClient,
  rule: CashDailyLimitRule,
  walletId: string,
  amount: bigint,
): Promise<void> {
  if (!canStartCashDailyUsage(amount, rule))
    throw new BadRequestException("Cash operation daily limit has been reached");
  const consumed = await database.$queryRaw<{ id: string }[]>`
    INSERT INTO "cash_limit_counters" (
      "id", "limit_rule_id", "wallet_id", "operation_type", "country_code", "currency_code", "environment",
      "window_date", "consumed_amount", "consumed_count", "created_at", "updated_at"
    ) VALUES (
      ${randomUUID()}::uuid, ${rule.id}::uuid, ${walletId}::uuid, ${rule.operationType}::"CashFeeOperationType",
      ${rule.countryCode}, ${rule.currencyCode}, ${rule.environment},
      (CURRENT_TIMESTAMP AT TIME ZONE ${rule.timeZone})::date, ${amount}, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    )
    ON CONFLICT ("wallet_id", "operation_type", "country_code", "currency_code", "environment", "window_date") DO UPDATE SET
      "limit_rule_id" = EXCLUDED."limit_rule_id",
      "consumed_amount" = "cash_limit_counters"."consumed_amount" + EXCLUDED."consumed_amount",
      "consumed_count" = "cash_limit_counters"."consumed_count" + 1,
      "updated_at" = CURRENT_TIMESTAMP
    WHERE (${rule.dailyAmountLimit}::bigint IS NULL OR "cash_limit_counters"."consumed_amount" + EXCLUDED."consumed_amount" <= ${rule.dailyAmountLimit}::bigint)
      AND (${rule.dailyCountLimit}::integer IS NULL OR "cash_limit_counters"."consumed_count" + 1 <= ${rule.dailyCountLimit}::integer)
    RETURNING "id"
  `;
  if (consumed.length !== 1)
    throw new BadRequestException("Cash operation daily limit has been reached");
}
