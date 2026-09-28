/**
 * Canonical visual direction for future Mansa Client screen work.
 *
 * This is intentionally a non-rendering contract. Do not import it into an
 * existing screen until that screen has received an explicit visual approval.
 * It records the approved direction without restyling the live application
 * prematurely or changing any functional journey.
 */

export const MANSA_CLIENT_SPACES = [
  "home",
  "transfers",
  "finance",
  "plus",
  "services",
] as const;

export type MansaClientSpace = (typeof MANSA_CLIENT_SPACES)[number];

export const canonicalMansaClientVisualDirection = {
  status: "screen-by-screen-approval-required",
  foundations: {
    canvas: "#070809",
    surface: "#101216",
    raisedSurface: "#171A1F",
    border: "rgba(255, 255, 255, 0.10)",
    textPrimary: "#F6F7F9",
    textSecondary: "#A9AFB9",
    textTertiary: "#747B86",
    primaryCta: "#F5F6F7",
    primaryCtaText: "#101216",
    identityGold: "#CFA457",
    positive: "#42C598",
    danger: "#EE6A6A",
  },
  /**
   * Space accents are intentionally small: selected navigation, an indicator,
   * a focused control, a limited ambient glow, or a data visualization detail.
   * They must not be used as a default full-screen or large-card fill.
   */
  spaces: {
    home: {
      label: "Accueil",
      accent: "#CFA457",
      ambientGlow: "rgba(207, 164, 87, 0.14)",
    },
    transfers: {
      label: "Virements",
      accent: "#80AEEA",
      ambientGlow: "rgba(128, 174, 234, 0.12)",
    },
    finance: {
      label: "Finances",
      accent: "#45BD98",
      ambientGlow: "rgba(69, 189, 152, 0.12)",
    },
    plus: {
      label: "Mansa+",
      accent: "#A989D4",
      ambientGlow: "rgba(169, 137, 212, 0.12)",
    },
    services: {
      label: "Services",
      accent: "#D6A75B",
      ambientGlow: "rgba(214, 167, 91, 0.12)",
    },
  } satisfies Record<MansaClientSpace, { label: string; accent: string; ambientGlow: string }>,
  componentPrinciples: {
    density: "compact",
    cards: "Use rows, small tiles and editorial media only when information needs it; avoid large decorative cards.",
    glass: "Use selectively for transient chrome, pickers, camera overlays or navigation—not as a default surface.",
    hierarchy: "Create contrast through graphite surfaces, spacing and type before adding colour.",
    primaryAction: "A white CTA with dark text is the default high-emphasis action.",
    feedback: "Use green only for success and red only for error, warning or destructive feedback.",
    motion: "Keep movement short, deliberate, reduced-motion aware and never required to understand state.",
  },
} as const;
