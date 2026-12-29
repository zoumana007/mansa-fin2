import { canonicalMansaClientVisualDirection } from "./canonical-visual-direction";

/** Neutral surfaces, with the existing Mansa+ identity reserved for small interactive accents. */
const plusAccent = canonicalMansaClientVisualDirection.spaces.plus.accent;
export const mansaPlusPalette = {
  light: {
    background: "#FFFFFF",
    surface: "#F4F4F4",
    border: "#D8D8D8",
    text: "#111111",
    secondary: "#565656",
    selected: "#F4F4F4",
    onSelected: "#111111",
    // The canonical lavender is too pale against white; use a deeper hue for contrast.
    accent: "#6846A4",
  },
  dark: {
    background: "#090909",
    surface: "#1C1C1C",
    border: "#393939",
    text: "#F5F5F5",
    secondary: "#B3B3B3",
    selected: "#1C1C1C",
    onSelected: "#F5F5F5",
    accent: plusAccent,
  },
} as const;
