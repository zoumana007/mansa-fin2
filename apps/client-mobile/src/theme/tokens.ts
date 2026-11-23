import { canonicalMansaClientVisualDirection } from "./canonical-visual-direction";
import type { MansaClientSpace } from "./canonical-visual-direction";

export { radius, spacing, typography } from "@mansa/mobile-ui/tokens";

const { foundations, spaces } = canonicalMansaClientVisualDirection;

export const colors = {
  background: foundations.canvas,
  surface: foundations.surface,
  surfaceRaised: foundations.raisedSurface,
  surfaceGlass: "rgba(23, 26, 31, 0.94)",
  scrim: "rgba(0, 0, 0, 0.58)",
  border: foundations.border,
  grip: "#777E89",
  text: foundations.textPrimary,
  textMuted: foundations.textSecondary,
  primary: foundations.primaryCta,
  primaryText: foundations.primaryCtaText,
  accent: foundations.identityGold,
  success: foundations.positive,
  warning: "#DFC08A",
  danger: foundations.danger,
  focus: spaces.transfers.accent,
} as const;

export type ClientSpaceVisualKey = MansaClientSpace;

function spaceTheme(space: ClientSpaceVisualKey) {
  const { accent, ambientGlow: glow } = spaces[space];
  return { accent, glow };
}

export const clientSpaceThemes = {
  home: spaceTheme("home"),
  transfers: spaceTheme("transfers"),
  finance: spaceTheme("finance"),
  plus: spaceTheme("plus"),
  services: spaceTheme("services"),
} satisfies Record<ClientSpaceVisualKey, { accent: string; glow: string }>;
