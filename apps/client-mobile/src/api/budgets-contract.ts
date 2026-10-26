import type { ClientBudget, ClientBudgetUsage } from "./budgets";
import { assertExactProjection, type ExactMinorAmount } from "./wallet-exact";
const invalid = () =>
  new Error("La réponse du budget est invalide. Actualisez avant toute nouvelle action.");
function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
}
function text(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 500 ||
    Array.from(value).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    throw invalid();
  return value;
}
function money(value: unknown): string {
  const result = text(value);
  if (!/^(0|[1-9]\d{0,77})$/.test(result)) throw invalid();
  return result;
}
function date(value: unknown): string {
  const result = text(value);
  if (!Number.isFinite(Date.parse(result)) || new Date(result).toISOString() !== result)
    throw invalid();
  return result;
}
function choice<T extends string>(value: unknown, choices: readonly T[]): T {
  if (typeof value !== "string" || !choices.includes(value as T)) throw invalid();
  return value as T;
}
export function parseClientBudget(value: unknown): ClientBudget {
  const v = record(value);
  const result: ClientBudget = {
    id: text(v.id),
    walletId: v.walletId === null ? null : text(v.walletId),
    title: text(v.title),
    scope: choice(v.scope, [
      "CATEGORY",
      "PERIOD",
      "MERCHANT",
      "CARD",
      "PROJECT",
      "GROUP",
      "COUNTRY",
    ]),
    scopeValue: v.scopeValue === null ? null : text(v.scopeValue),
    currencyCode: text(v.currencyCode),
    limitAmount: money(v.limitAmount),
    periodStart: date(v.periodStart),
    periodEnd: date(v.periodEnd),
    status: choice(v.status, ["ACTIVE", "PAUSED", "ARCHIVED"]),
  };
  if (
    !/^[A-Z]{3}$/.test(result.currencyCode) ||
    result.limitAmount === "0" ||
    Date.parse(result.periodEnd) <= Date.parse(result.periodStart)
  )
    throw invalid();
  return result;
}
function list<T>(value: unknown, parse: (item: unknown) => T, identity: (item: T) => string): T[] {
  if (!Array.isArray(value)) throw invalid();
  const result = value.map(parse);
  if (new Set(result.map(identity)).size !== result.length) throw invalid();
  return result;
}
export function parseClientBudgets(value: unknown): ClientBudget[] {
  return list(value, parseClientBudget, (item) => item.id);
}
export function parseClientBudgetUsage(value: unknown): ClientBudgetUsage[] {
  return list(
    value,
    (item) => {
      const v = record(item);
      const limitAmount = money(v.limitAmount),
        spentAmount = money(v.spentAmount),
        remainingAmount = money(v.remainingAmount);
      const limit = BigInt(limitAmount),
        spent = BigInt(spentAmount);
      const hasExact =
        v.precisionVersion !== undefined ||
        v.exactSpentAmount !== undefined ||
        v.exactRemainingAmount !== undefined;
      if (hasExact) {
        if (v.precisionVersion !== 2) throw invalid();
        const spentExact = v.exactSpentAmount as ExactMinorAmount;
        const remainingExact = v.exactRemainingAmount as ExactMinorAmount;
        const spentAtoms = assertExactProjection(spentAmount, spentExact);
        const remainingAtoms = assertExactProjection(remainingAmount, remainingExact);
        const limitAtoms = limit * 10000n;
        if (
          limit <= 0n ||
          spentAtoms < 0n ||
          remainingAtoms < 0n ||
          typeof v.exceeded !== "boolean" ||
          v.exceeded !== spentAtoms > limitAtoms ||
          remainingAtoms !== (limitAtoms > spentAtoms ? limitAtoms - spentAtoms : 0n)
        )
          throw invalid();
        const projectExact = (exact: ExactMinorAmount): ExactMinorAmount => ({
          version: 1,
          unit: "MINOR_UNIT",
          numerator: exact.numerator,
          denominator: exact.denominator,
        });
        return {
          budgetId: text(v.budgetId),
          limitAmount,
          spentAmount,
          remainingAmount,
          exceeded: v.exceeded,
          precisionVersion: 2,
          exactSpentAmount: projectExact(spentExact),
          exactRemainingAmount: projectExact(remainingExact),
        };
      }
      if (
        limit <= 0n ||
        typeof v.exceeded !== "boolean" ||
        v.exceeded !== spent > limit ||
        BigInt(remainingAmount) !== (limit > spent ? limit - spent : 0n)
      )
        throw invalid();
      return {
        budgetId: text(v.budgetId),
        limitAmount,
        spentAmount,
        remainingAmount,
        exceeded: v.exceeded,
      };
    },
    (item) => item.budgetId,
  );
}
