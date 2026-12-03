export const clientMotion = {
  space: { duration: 250, opacity: 0.92, offset: 0 },
  detail: { duration: 280, opacity: 0.9, offset: 8 },
  entry: { duration: 250, opacity: 0.92, offset: 6 },
  settled: { duration: 0, opacity: 1, offset: 0 },
} as const;

export const clientMotionLevels = ["reduced", "subtle", "full"] as const;
export type ClientMotionLevel = (typeof clientMotionLevels)[number];
export interface ClientMotionPreferences {
  level: ClientMotionLevel;
  vibration: boolean;
  activitySound: boolean;
}

export const defaultMotionPreferences: ClientMotionPreferences = {
  level: "subtle",
  vibration: false,
  activitySound: false,
};

export function parseClientMotionPreferences(raw: string | null): ClientMotionPreferences {
  try {
    const value: unknown = raw === null ? null : JSON.parse(raw);
    if (
      typeof value === "object" &&
      value !== null &&
      "version" in value &&
      value.version === 1 &&
      "level" in value &&
      (value.level === "reduced" || value.level === "subtle" || value.level === "full") &&
      "vibration" in value &&
      typeof value.vibration === "boolean"
    )
      return {
        level: value.level,
        vibration: value.vibration,
        activitySound: "activitySound" in value && value.activitySound === true,
      };
  } catch {
    /* A corrupt setting never enables extra motion or feedback. */
  }
  return defaultMotionPreferences;
}

export function clientMotionIsReduced(
  level: ClientMotionLevel,
  systemReduced: boolean,
  ready = true,
) {
  return !ready || systemReduced || level === "reduced";
}

const completeMotion = {
  space: { duration: 280, opacity: 0.89, offset: 4 },
  detail: { duration: 300, opacity: 0.88, offset: 12 },
  entry: { duration: 280, opacity: 0.89, offset: 8 },
} as const;

export type ClientMotionKind = Exclude<keyof typeof clientMotion, "settled">;

export function resolveClientMotion(
  kind: ClientMotionKind,
  reduced: boolean,
  routeChanged: boolean,
  level: ClientMotionLevel = "subtle",
) {
  return reduced || level === "reduced" || !routeChanged
    ? clientMotion.settled
    : level === "full"
      ? completeMotion[kind]
      : clientMotion[kind];
}
