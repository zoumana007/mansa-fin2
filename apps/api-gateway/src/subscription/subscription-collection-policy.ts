export interface SubscriptionCollectionPolicy {
  retryDelaysHours: number[];
  gracePeriodHours: number;
}

const DEFAULT_COLLECTION_POLICY: SubscriptionCollectionPolicy = {
  retryDelaysHours: [24, 72, 168],
  gracePeriodHours: 168,
};

/** Parses only bounded, deterministic collection policies from a plan version. */
export function parseSubscriptionCollectionPolicy(value: unknown): SubscriptionCollectionPolicy {
  if (value === null || value === undefined) return DEFAULT_COLLECTION_POLICY;
  if (typeof value !== "object" || Array.isArray(value))
    throw new Error("Collection policy must be an object");
  const candidate = value as Record<string, unknown>;
  const retryDelaysHours: unknown = candidate.retryDelaysHours;
  const gracePeriodHours = candidate.gracePeriodHours;
  if (
    !Array.isArray(retryDelaysHours) ||
    retryDelaysHours.length === 0 ||
    retryDelaysHours.length > 10
  )
    throw new Error("Collection policy requires one to ten retry delays");
  if (
    !retryDelaysHours.every(
      (delay: unknown): delay is number =>
        typeof delay === "number" && Number.isInteger(delay) && delay > 0 && delay <= 24 * 90,
    )
  )
    throw new Error("Collection retry delays must be bounded positive hours");
  if (
    typeof gracePeriodHours !== "number" ||
    !Number.isInteger(gracePeriodHours) ||
    gracePeriodHours < 0 ||
    gracePeriodHours > 24 * 365
  )
    throw new Error("Collection grace period must be bounded hours");
  return { retryDelaysHours: [...retryDelaysHours], gracePeriodHours };
}

export function collectionRecoveryDates(
  failedAt: Date,
  failedAttemptNumber: number,
  policy: SubscriptionCollectionPolicy,
) {
  const retryDelayHours = policy.retryDelaysHours[failedAttemptNumber - 1] ?? null;
  return {
    nextRetryAt:
      retryDelayHours === null
        ? null
        : new Date(failedAt.getTime() + retryDelayHours * 60 * 60 * 1000),
    gracePeriodEndsAt: new Date(failedAt.getTime() + policy.gracePeriodHours * 60 * 60 * 1000),
  };
}
