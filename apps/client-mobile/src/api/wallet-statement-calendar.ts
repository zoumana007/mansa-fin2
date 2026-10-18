/** The native picker displays civil days locally; this form explicitly requests UTC days. */
export function statementCalendarDay(value: string): string {
  const selected = new Date(value);
  if (!Number.isFinite(selected.getTime())) throw new Error("Choisissez les deux dates du relevé.");
  return new Date(
    Date.UTC(selected.getFullYear(), selected.getMonth(), selected.getDate()),
  ).toISOString();
}
