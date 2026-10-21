import { statementCalendarDay } from "./wallet-statement-calendar";
import {
  prepareStatementCalendarRequest,
  type StatementCalendarRequest,
} from "./wallet-statement-periods";
import type { WalletStatementPeriod } from "./wallet-statements";

export const STATEMENT_PERIOD_CHOICES: readonly {
  readonly type: StatementCalendarRequest["type"];
  readonly label: string;
}[] = Object.freeze([
  { type: "DAY", label: "Jour" },
  { type: "WEEK", label: "Semaine" },
  { type: "MONTH", label: "Mois" },
  { type: "QUARTER", label: "Trimestre" },
  { type: "YEAR", label: "Année" },
  { type: "CUSTOM_RANGE", label: "Dates personnalisées" },
]);

/** Picked ISO values describe the phone's displayed civil dates, not account UTC offsets. */
export function prepareStatementCalendarSelection(
  type: StatementCalendarRequest["type"],
  start: string,
  end: string,
): Readonly<StatementCalendarRequest> {
  const first = statementCalendarDay(start).slice(0, 10);
  return prepareStatementCalendarRequest(
    type === "CUSTOM_RANGE"
      ? { type, startDate: first, endDate: statementCalendarDay(end).slice(0, 10) }
      : { type, anchorDate: first },
  );
}

/** Read frozen evidence, never resolve an old period again just to display it. */
export function describeWalletStatementPeriod(period: WalletStatementPeriod): string {
  if (period.calendar === undefined)
    return `Période UTC enregistrée : ${period.periodStart} → ${period.periodEnd} (fin exclue).`;
  const calendar = period.calendar;
  const display = (value: string) => value.split("-").reverse().join("/");
  return `Du ${display(calendar.startDate)} au ${display(calendar.endDate)} (fin exclue) · ${calendar.timeZone}`;
}
