/** Public editorial event data only. Never contains access credentials or booking authority. */
export const EVENT_CATEGORIES = [
  "CONCERT",
  "SHOWCASE",
  "CHILL",
  "FESTIVAL",
  "PRIVATE_SALE",
  "PARTY",
  "SPORT",
  "PERFORMANCE",
  "CINEMA",
  "CULTURE",
  "CONFERENCE",
  "FAIR",
  "OTHER",
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export interface PublicEventSummary {
  visibility: "PUBLIC";
  category: EventCategory;
  city: string;
  venue: string;
  organizer: string;
  startsAt: string;
  endsAt?: string;
}

const categories = new Set<string>(EVENT_CATEGORIES);
const fields = new Set([
  "visibility",
  "category",
  "city",
  "venue",
  "organizer",
  "startsAt",
  "endsAt",
]);

function isText(value: unknown): value is string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 160) return false;
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 32 || code === 127) return false;
  }
  return true;
}

function isDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === (value.includes(".") ? value : value.replace(/Z$/, ".000Z"))
  );
}

export function isPublicEventSummary(value: unknown): value is PublicEventSummary {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const data = value as Record<string, unknown>;
  return (
    Object.keys(data).every((key) => fields.has(key)) &&
    data.visibility === "PUBLIC" &&
    typeof data.category === "string" &&
    categories.has(data.category) &&
    isText(data.city) &&
    isText(data.venue) &&
    isText(data.organizer) &&
    isDate(data.startsAt) &&
    (data.endsAt === undefined ||
      (isDate(data.endsAt) && Date.parse(data.endsAt) >= Date.parse(data.startsAt)))
  );
}
