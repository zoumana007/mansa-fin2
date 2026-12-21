/** Match only our named PostgreSQL check violation, never arbitrary business text. */
export function isProtectedLedgerBalanceViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  let cause: unknown = "cause" in error ? error.cause : undefined;
  if (
    "meta" in error &&
    typeof error.meta === "object" &&
    error.meta !== null &&
    "driverAdapterError" in error.meta
  ) {
    const adapter = error.meta.driverAdapterError;
    if (typeof adapter === "object" && adapter !== null && "cause" in adapter)
      cause = adapter.cause;
  }
  return (
    typeof cause === "object" &&
    cause !== null &&
    "originalCode" in cause &&
    cause.originalCode === "23514" &&
    "originalMessage" in cause &&
    cause.originalMessage === "protected ledger balance must not be negative"
  );
}
