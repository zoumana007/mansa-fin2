export const budgetPeriodOptions = [
  { value: "WEEK", label: "Semaine" },
  { value: "MONTH", label: "Mois" },
  { value: "QUARTER", label: "Trimestre" },
  { value: "CUSTOM", label: "Personnalisée" },
] as const;
export type BudgetPeriodKind = (typeof budgetPeriodOptions)[number]["value"];
export interface BudgetPeriodDraft {
  kind: BudgetPeriodKind;
  anchor: string;
  periodStart: string;
  periodEnd: string;
}

function date(value: string): Date {
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || parsed.getFullYear() < 1 || parsed.getFullYear() > 9999)
    throw new Error("Date de budget invalide.");
  return parsed;
}

/** Calendar dates use the device's local zone when selected. Persisted UTC instants
 * are frozen in the draft; retries must not recompute them after travel or DST. */
export function calendarBudgetPeriod(
  kind: Exclude<BudgetPeriodKind, "CUSTOM">,
  anchor: string,
): BudgetPeriodDraft {
  if (!(["WEEK", "MONTH", "QUARTER"] as readonly string[]).includes(kind))
    throw new Error("Période de budget invalide.");
  const first = date(anchor);
  first.setHours(0, 0, 0, 0);
  if (kind === "WEEK") first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  else if (kind === "MONTH") first.setDate(1);
  else {
    first.setDate(1);
    first.setMonth(Math.floor(first.getMonth() / 3) * 3);
  }
  const next = new Date(first);
  if (kind === "WEEK") next.setDate(next.getDate() + 7);
  else next.setMonth(next.getMonth() + (kind === "MONTH" ? 1 : 3));
  // Budget queries already use inclusive bounds. End one millisecond before
  // the next local period: do not double-count its first transaction.
  const last = new Date(next.getTime() - 1);
  date(first.toISOString());
  date(last.toISOString());
  return { kind, anchor, periodStart: first.toISOString(), periodEnd: last.toISOString() };
}

export function selectBudgetPeriod(
  current: BudgetPeriodDraft,
  kind: BudgetPeriodKind,
): BudgetPeriodDraft {
  return kind === "CUSTOM" ? { ...current, kind } : calendarBudgetPeriod(kind, current.anchor);
}

export function changeBudgetPeriodDate(
  current: BudgetPeriodDraft,
  boundary: "start" | "end",
  value: string,
): BudgetPeriodDraft {
  if (current.kind !== "CUSTOM") {
    if (boundary !== "start") throw new Error("Choisissez une période personnalisée.");
    return calendarBudgetPeriod(current.kind, value);
  }
  const selected = date(value);
  if (boundary === "start") selected.setHours(0, 0, 0, 0);
  else selected.setHours(23, 59, 59, 999);
  return boundary === "start"
    ? { ...current, anchor: value, periodStart: selected.toISOString() }
    : { ...current, periodEnd: selected.toISOString() };
}
