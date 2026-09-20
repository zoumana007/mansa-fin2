/**
 * Source de vérité des primitives visuelles MANSA.
 *
 * Les produits consomment ces rôles sémantiques, jamais une couleur liée à un
 * pays ou à une campagne. Les valeurs pourront évoluer depuis Mansa Control
 * sans nécessiter la réécriture des composants.
 */
export const designPrimitives = {
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 },
  radius: { sm: 10, md: 18, lg: 28, pill: 999 },
  typography: { title: 30, heading: 22, body: 16, caption: 14 },
  motion: {
    fast: 140,
    standard: 220,
    slow: 360,
  },
} as const;

interface ProductTheme {
  background: string;
  surface: string;
  surfaceRaised: string;
  surfaceGlass: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  accent: string;
  success: string;
  warning: string;
  danger: string;
  focus: string;
}

/**
 * Les thèmes produit partagent les mêmes rôles mais non la même identité.
 * Les surfaces critiques doivent utiliser `surface` ou `surfaceRaised` :
 * `surfaceGlass` est réservée aux éléments de contexte non critiques.
 */
export const productThemes: Record<
  "mansa" | "pro" | "pay" | "hub" | "services" | "control",
  { dark: ProductTheme }
> = {
  mansa: {
    dark: {
      background: "#090D0D",
      surface: "#111918",
      surfaceRaised: "#1C2826",
      surfaceGlass: "rgba(24, 38, 36, 0.62)",
      border: "#3B4C49",
      text: "#F4F8F5",
      textMuted: "#B3C0BB",
      primary: "#D2AE73",
      primaryText: "#21170A",
      accent: "#7BD8C3",
      success: "#79D5A8",
      warning: "#E8BE70",
      danger: "#F0A2A0",
      focus: "#8FBFFF",
    },
  },
  pro: {
    dark: {
      background: "#0B1020",
      surface: "#151D32",
      surfaceRaised: "#202B48",
      surfaceGlass: "rgba(31, 43, 72, 0.58)",
      border: "#3B4969",
      text: "#F5F8FF",
      textMuted: "#B8C3DA",
      primary: "#69A7FF",
      primaryText: "#06182E",
      accent: "#78E0C2",
      success: "#67DFA7",
      warning: "#FFCD70",
      danger: "#FF9FA7",
      focus: "#98C5FF",
    },
  },
  pay: {
    dark: {
      background: "#10111A",
      surface: "#1B1F2C",
      surfaceRaised: "#292F42",
      surfaceGlass: "rgba(41, 47, 66, 0.45)",
      border: "#48506A",
      text: "#FAFAFF",
      textMuted: "#C0C3D2",
      primary: "#77E5C2",
      primaryText: "#062318",
      accent: "#9F8BFF",
      success: "#77E5C2",
      warning: "#FFD06F",
      danger: "#FF9DA5",
      focus: "#9EC8FF",
    },
  },
  hub: {
    dark: {
      background: "#110B1C",
      surface: "#211637",
      surfaceRaised: "#30214E",
      surfaceGlass: "rgba(48, 33, 78, 0.56)",
      border: "#594575",
      text: "#FFF7FF",
      textMuted: "#D2BDDB",
      primary: "#D48CFF",
      primaryText: "#2C093F",
      accent: "#FFB57D",
      success: "#70E0B0",
      warning: "#FFD06F",
      danger: "#FF9DA5",
      focus: "#AAB7FF",
    },
  },
  services: {
    dark: {
      background: "#0D1320",
      surface: "#18243A",
      surfaceRaised: "#243451",
      surfaceGlass: "rgba(36, 52, 81, 0.5)",
      border: "#465A7C",
      text: "#F5F8FF",
      textMuted: "#BBC8DD",
      primary: "#8EB6FF",
      primaryText: "#081A37",
      accent: "#85DCCF",
      success: "#6DDBA8",
      warning: "#FFD070",
      danger: "#FF9FA7",
      focus: "#A3C9FF",
    },
  },
  control: {
    dark: {
      background: "#0C101B",
      surface: "#171E2D",
      surfaceRaised: "#222C40",
      surfaceGlass: "rgba(34, 44, 64, 0.42)",
      border: "#3D4A63",
      text: "#F5F7FB",
      textMuted: "#B9C2D3",
      primary: "#8EA9FF",
      primaryText: "#0B1733",
      accent: "#7BDFC7",
      success: "#72D8A6",
      warning: "#FFD070",
      danger: "#FF9FA7",
      focus: "#A9C6FF",
    },
  },
};
