export function isSerializationConflict(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "P2034") return true;
  if (!("cause" in error) || typeof error.cause !== "object" || error.cause === null) return false;
  return (
    "kind" in error.cause &&
    error.cause.kind === "TransactionWriteConflict" &&
    "originalCode" in error.cause &&
    error.cause.originalCode === "40001"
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
