export { colors, radius, spacing, typography } from "@mansa/mobile-ui/tokens";

export type ClientSpaceVisualKey = "home" | "transfers" | "finance" | "plus" | "services";

export const clientSpaceThemes: Record<ClientSpaceVisualKey, { accent: string; glow: string }> = {
  home: { accent: "#9B87FF", glow: "rgba(155, 135, 255, 0.16)" },
  transfers: { accent: "#5EEAD4", glow: "rgba(94, 234, 212, 0.14)" },
  finance: { accent: "#79B8FF", glow: "rgba(121, 184, 255, 0.14)" },
  plus: { accent: "#FFC766", glow: "rgba(255, 199, 102, 0.14)" },
  services: { accent: "#5CE0A1", glow: "rgba(92, 224, 161, 0.14)" },
};
