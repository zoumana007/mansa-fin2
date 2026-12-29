import {
  canonicalMansaClientVisualDirection,
  MANSA_CLIENT_SPACES,
  type MansaClientSpace,
} from "./canonical-visual-direction";

/** Optional Standard accents, not background colors. The first five preserve Mansa's canonical space identity. */
const canonical = canonicalMansaClientVisualDirection.spaces;
export const standardSpaceAccents = {
  champagne: { label: "Champagne", dark: canonical.home.accent, light: "#805B14" },
  sky: { label: "Bleu ciel", dark: canonical.transfers.accent, light: "#225F96" },
  jade: { label: "Jade", dark: canonical.finance.accent, light: "#176856" },
  lavender: { label: "Lavande", dark: canonical.plus.accent, light: "#6846A4" },
  peach: { label: "Pêche", dark: canonical.services.accent, light: "#9D4D28" },
  rose: { label: "Rose poudré", dark: "#E6A1C8", light: "#943F70" },
  pearl: { label: "Perle", dark: "#F5F5F5", light: "#51565D" },
  silver: { label: "Argent", dark: "#A9B6C7", light: "#4D596B" },
  coral: { label: "Corail", dark: "#E99C89", light: "#9C4536" },
  olive: { label: "Olive", dark: "#B9CA92", light: "#546C2D" },
  sand: { label: "Sable", dark: "#D3B7A1", light: "#77543D" },
  mineral: { label: "Bleu minéral", dark: "#9CB6DE", light: "#41628F" },
  amethyst: { label: "Améthyste", dark: "#C2A0FF", light: "#70449E" },
  turquoise: { label: "Turquoise", dark: "#91D7CF", light: "#246A64" },
} as const;

export type StandardSpaceAccentId = keyof typeof standardSpaceAccents;
export type SpaceAccentPreferences = Partial<Record<MansaClientSpace, StandardSpaceAccentId>>;
export type SpaceAppearanceMode = "light" | "dark";
export const defaultSpaceAccentIds = {
  home: "champagne",
  transfers: "sky",
  finance: "jade",
  plus: "lavender",
  services: "peach",
} as const satisfies Record<MansaClientSpace, StandardSpaceAccentId>;

function isStandardAccent(value: unknown): value is StandardSpaceAccentId {
  return typeof value === "string" && Object.hasOwn(standardSpaceAccents, value);
}

/** Only known spaces and published built-in Standard options are accepted; no paid or arbitrary colors. */
export function parseSpaceAccentPreferences(value: unknown): SpaceAccentPreferences {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const prefs: SpaceAccentPreferences = {};
  const record = value as Record<string, unknown>;
  for (const space of MANSA_CLIENT_SPACES) {
    const candidate = record[space];
    if (Object.hasOwn(record, space) && isStandardAccent(candidate)) prefs[space] = candidate;
  }
  return prefs;
}

export function resolveSpaceAccent(
  space: MansaClientSpace,
  preferences: SpaceAccentPreferences,
  mode: SpaceAppearanceMode,
) {
  const selected = preferences[space];
  const id = isStandardAccent(selected) ? selected : defaultSpaceAccentIds[space];
  const option = standardSpaceAccents[id];
  const accent = option[mode];
  const rgb = [1, 3, 5].map((offset) => Number.parseInt(accent.slice(offset, offset + 2), 16));
  return {
    id,
    accent,
    glow:
      mode === "dark" && id === defaultSpaceAccentIds[space]
        ? canonical[space].ambientGlow
        : `rgba(${rgb.join(", ")}, ${mode === "dark" ? "0.14" : "0.08"})`,
  };
}
