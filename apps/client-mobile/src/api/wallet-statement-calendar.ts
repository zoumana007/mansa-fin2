/** Encode the picker's displayed civil day at UTC midnight; this does not resolve account timezone offsets. */
export function statementCalendarDay(value: string): string {
  const selected = new Date(value);
  if (!Number.isFinite(selected.getTime())) throw new Error("Choisissez les deux dates du relevé.");
  return new Date(
    Date.UTC(selected.getFullYear(), selected.getMonth(), selected.getDate()),
  ).toISOString();
}
