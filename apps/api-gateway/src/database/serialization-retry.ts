export function isSerializationConflict(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "P2034") return true;
  if (
    "code" in error &&
    error.code === "P2010" &&
    "meta" in error &&
    typeof error.meta === "object" &&
    error.meta !== null
  ) {
    if ("code" in error.meta && (error.meta.code === "40001" || error.meta.code === "40P01"))
      return true;
    if ("driverAdapterError" in error.meta) {
      const adapter = error.meta.driverAdapterError;
      if (typeof adapter === "object" && adapter !== null && "cause" in adapter) {
        const cause = adapter.cause;
        if (
          typeof cause === "object" &&
          cause !== null &&
          "originalCode" in cause &&
          (cause.originalCode === "40001" || cause.originalCode === "40P01")
        )
          return true;
      }
    }
  }
  if (!("cause" in error) || typeof error.cause !== "object" || error.cause === null) return false;
  return (
    "kind" in error.cause &&
    (error.cause.kind === "TransactionWriteConflict" || error.cause.kind === "postgres") &&
    "originalCode" in error.cause &&
    (error.cause.originalCode === "40001" || error.cause.originalCode === "40P01")
  );
}

/** Retry only rolled-back serialization conflicts, never provider or business errors. */
export async function withSerializationRetry<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt < 2 && isSerializationConflict(error)) continue;
      throw error;
    }
  }
}
