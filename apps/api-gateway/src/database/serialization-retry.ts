/** Retry only rolled-back serialization conflicts, never provider or business errors. */
export async function withSerializationRetry<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (
        attempt < 2 &&
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2034"
      )
        continue;
      throw error;
    }
  }
}
