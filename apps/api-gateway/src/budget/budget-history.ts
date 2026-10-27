import type { Prisma } from "../generated/prisma/client.js";

export const budgetHistoryActions = [
  "budget.created",
  "budget.settings.changed",
  "budget.status.changed",
  "budget.alerts.changed",
  "budget.transaction.linked",
  "budget.transaction.unlinked",
] as const;
export type BudgetHistoryAction = (typeof budgetHistoryActions)[number];

/** Never expose audit JSON, actor identities, transaction IDs or source hashes. */
export function budgetHistoryState(value: Prisma.JsonValue | null) {
  const result: {
    limitAmount?: string;
    status?: "ACTIVE" | "PAUSED" | "ARCHIVED";
    scope?: string;
    periodStart?: string;
    periodEnd?: string;
    thresholds?: number[];
    exceeded?: boolean;
    titleChanged?: boolean;
    removedProjectLinks?: number;
  } = {};
  if (value === null || typeof value !== "object" || Array.isArray(value)) return result;
  if (
    typeof value.limitAmount === "string" &&
    /^[1-9]\d{0,18}$/.test(value.limitAmount) &&
    BigInt(value.limitAmount) <= 9223372036854775807n
  )
    result.limitAmount = value.limitAmount;
  if (value.status === "ACTIVE" || value.status === "PAUSED" || value.status === "ARCHIVED")
    result.status = value.status;
  if (
    typeof value.scope === "string" &&
    ["CATEGORY", "PERIOD", "MERCHANT", "GROUP", "PROJECT", "CARD", "COUNTRY"].includes(value.scope)
  )
    result.scope = value.scope;
  for (const key of ["periodStart", "periodEnd"] as const) {
    const date = value[key];
    if (
      typeof date === "string" &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString() === date
    )
      result[key] = date;
  }
  if (
    Array.isArray(value.thresholds) &&
    value.thresholds.length <= 100 &&
    value.thresholds.every(
      (item) => typeof item === "number" && Number.isInteger(item) && item >= 1 && item <= 100,
    ) &&
    new Set(value.thresholds).size === value.thresholds.length
  )
    result.thresholds = (value.thresholds as number[]).toSorted((a, b) => a - b);
  for (const key of ["exceeded", "titleChanged"] as const)
    if (typeof value[key] === "boolean") result[key] = value[key];
  if (
    typeof value.removedProjectLinks === "number" &&
    Number.isSafeInteger(value.removedProjectLinks) &&
    value.removedProjectLinks >= 0
  )
    result.removedProjectLinks = value.removedProjectLinks;
  return result;
}
