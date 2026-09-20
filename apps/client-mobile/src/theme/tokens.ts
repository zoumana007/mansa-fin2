export { colors, radius, spacing, typography } from "@mansa/mobile-ui/tokens";

export type ClientSpaceVisualKey = "home" | "transfers" | "finance" | "plus" | "services";

export const clientSpaceThemes: Record<ClientSpaceVisualKey, { accent: string; glow: string }> = {
  home: { accent: "#D8B476", glow: "rgba(216, 180, 118, 0.13)" },
  transfers: { accent: "#7BD8C3", glow: "rgba(123, 216, 195, 0.12)" },
  finance: { accent: "#91BCFF", glow: "rgba(145, 188, 255, 0.12)" },
  plus: { accent: "#DEA39C", glow: "rgba(222, 163, 156, 0.12)" },
  services: { accent: "#ABC98B", glow: "rgba(171, 201, 139, 0.12)" },
};
