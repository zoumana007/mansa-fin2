import Svg, { Circle, Path, Rect } from "react-native-svg";

/**
 * Petite famille d’icônes vectorielles propre à l’interface MANSA.
 * Les symboles restent volontairement sobres : le libellé accessible porte
 * le sens complet, l’icône sert à la reconnaissance immédiate.
 */
export type MansaIconName =
  | "activity"
  | "calendar"
  | "camera"
  | "qr"
  | "savings"
  | "target"
  | "send"
  | "cards"
  | "chevronLeft"
  | "chevronRight"
  | "chevronDown"
  | "close"
  | "eye"
  | "eyeOff"
  | "finance"
  | "filter"
  | "globe"
  | "home"
  | "more"
  | "message"
  | "plus"
  | "profile"
  | "refresh"
  | "search"
  | "share"
  | "services"
  | "shield"
  | "sparkle"
  | "sim"
  | "bag"
  | "gift"
  | "armchair"
  | "plane"
  | "fast"
  | "heart"
  | "civic"
  | "vehicle"
  | "education"
  | "receipt"
  | "bus"
  | "train"
  | "water"
  | "wifi"
  | "television"
  | "electric"
  | "ticket"
  | "transfer";

export function MansaIcon({
  color = "currentColor",
  name,
  size = 21,
}: {
  color?: string;
  name: MansaIconName;
  size?: number;
}) {
  const props = {
    fill: "none",
    stroke: color,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    strokeWidth: 1.8,
  };

  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      {name === "civic" ? (
        <Path {...props} d="M3 9h18L12 3 3 9Zm2 11h14M3 22h18M6 9v8m4-8v8m4-8v8m4-8v8M4 17h16" />
      ) : name === "vehicle" ? (
        <Path
          {...props}
          d="m5 10 1.6-4a2 2 0 0 1 1.9-1.3h7a2 2 0 0 1 1.9 1.3l1.6 4m-14 0h14l2 3v5H3v-5l2-3Zm1 8v2m12-2v2M6.5 14h2m7 0h2"
        />
      ) : name === "education" ? (
        <Path {...props} d="m2 9 10-5 10 5-10 5L2 9Zm4 2v5c3 3 9 3 12 0v-5m3-1v6" />
      ) : name === "receipt" ? (
        <Path {...props} d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6m-6 4h3" />
      ) : name === "bus" ? (
        <Path
          {...props}
          d="M4 7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v11H4V7Zm0 5h16M8 18v2m8-2v2M8 15h.1m7.9 0h.1"
        />
      ) : name === "train" ? (
        <Path
          {...props}
          d="M6 7a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V7Zm0 5h12m-9 6-2 3m8-3 2 3M9 15h.1m5.9 0h.1"
        />
      ) : name === "water" ? (
        <Path
          {...props}
          d="M12 3c-3 4.1-6 7.3-6 11a6 6 0 0 0 12 0c0-3.7-3-6.9-6-11Zm-3 11c0 1.7 1.1 3 2.5 3.4"
        />
      ) : name === "wifi" ? (
        <Path
          {...props}
          d="M3 8a14 14 0 0 1 18 0M6 12a9.5 9.5 0 0 1 12 0m-9 4a5 5 0 0 1 6 0m-3 4h.1"
        />
      ) : name === "television" ? (
        <Path {...props} d="M3 7h18v12H3zm5-4 4 4 4-4M7 21h10" />
      ) : name === "electric" ? (
        <Path {...props} d="m13 2-8 12h6l-1 8 9-12h-6l1-8Z" />
      ) : name === "sim" ? (
        <Path
          {...props}
          d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm2 9h6v5H9zm3 0v5"
        />
      ) : name === "bag" ? (
        <Path
          {...props}
          d="M4.5 8.5h15l1 11a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1l1-11ZM8.5 11V7a3.5 3.5 0 0 1 7 0v4"
        />
      ) : name === "gift" ? (
        <Path
          {...props}
          d="M4 10h16v4H4zM5.5 14v6h13v-6M12 10v10m0-10c-4.5 0-7-1.6-5.8-3.7C7.6 4 11 6 12 10Zm0 0c4.5 0 7-1.6 5.8-3.7C16.4 4 13 6 12 10Z"
        />
      ) : name === "armchair" ? (
        <Path
          {...props}
          d="M6 11V8a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v3M5 11a2 2 0 0 1 2 2v2h10v-2a2 2 0 1 1 4 0v5H3v-5a2 2 0 0 1 2-2Zm0 7v2m14-2v2"
        />
      ) : name === "plane" ? (
        <Path
          {...props}
          d="M21 12c0 1-.7 1.5-2 1.5h-4l-4.3 6H8.5l2.4-6H6l-2 2H2.5L4 12l-1.5-3.5H4l2 2h4.9l-2.4-6h2.2l4.3 6h4c1.3 0 2 .5 2 1.5Z"
        />
      ) : name === "fast" ? (
        <Path {...props} d="m5 7 5 5-5 5m7-10 5 5-5 5" />
      ) : name === "heart" ? (
        <Path {...props} d="M12 20 4.7 12.8c-5.4-5.4 2-11 7.3-5.7 5.3-5.3 12.7.3 7.3 5.7L12 20Z" />
      ) : name === "home" ? (
        <>
          <Path {...props} d="m3.5 10 8.5-7 8.5 7" />
          <Path {...props} d="M5.5 9.5V21h13V9.5" />
          <Path {...props} d="M9.5 21v-6h5v6" />
        </>
      ) : name === "savings" ? (
        <Path
          {...props}
          d="M4 13H2v3h3l1 3h3l.6-2h5l.8 2H18l1.5-4A5 5 0 0 0 16 7l-4.5-2v3C7 8 4 9.5 4 13Zm13-1.5h.1M20 12h1.5L22 9"
        />
      ) : name === "target" ? (
        <>
          <Path
            {...props}
            d="M20 12a8 8 0 1 1-8-8m3.3 5.2a4.5 4.5 0 1 1-4-1.6M12 12l8-8m-4 0h4v4"
          />
        </>
      ) : name === "qr" ? (
        <Path
          {...props}
          d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3h3v3h-3M20 14v.1M14 20v.1"
        />
      ) : name === "send" ? (
        <Path {...props} d="m3.5 10 17-6-5.7 16-3.1-7.9L3.5 10Zm8.2 2.1 8.8-8.1" />
      ) : name === "camera" ? (
        <>
          <Path
            {...props}
            d="M4.5 7h3l1.5-2h6l1.5 2h3A1.5 1.5 0 0 1 21 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-10A1.5 1.5 0 0 1 4.5 7Z"
          />
          <Circle {...props} cx="12" cy="13" r="3.5" />
        </>
      ) : name === "transfer" ? (
        <>
          <Path {...props} d="M5 7h12" />
          <Path {...props} d="m14 3 4 4-4 4" />
          <Path {...props} d="M19 17H7" />
          <Path {...props} d="m10 13-4 4 4 4" />
        </>
      ) : name === "finance" ? (
        <>
          <Rect {...props} height="14" rx="2.5" transform="translate(3 5)" width="18" />
          <Path {...props} d="M3 10h18" />
          <Path {...props} d="M7 15h3" />
          <Path {...props} d="M14 15h3" />
        </>
      ) : name === "plus" ? (
        <>
          <Circle {...props} cx="12" cy="12" r="8.5" />
          <Path {...props} d="M12 8v8M8 12h8" />
        </>
      ) : name === "services" ? (
        <>
          <Rect {...props} height="6" rx="1.5" transform="translate(4 4)" width="6" />
          <Rect {...props} height="6" rx="1.5" transform="translate(14 4)" width="6" />
          <Rect {...props} height="6" rx="1.5" transform="translate(4 14)" width="6" />
          <Rect {...props} height="6" rx="1.5" transform="translate(14 14)" width="6" />
        </>
      ) : name === "ticket" ? (
        <>
          <Path
            {...props}
            d="M4 7.5A2.5 2.5 0 0 0 6.5 5h11A2.5 2.5 0 0 0 20 7.5v2a2.5 2.5 0 0 0 0 5v2a2.5 2.5 0 0 0-2.5 2.5h-11A2.5 2.5 0 0 0 4 16.5v-2a2.5 2.5 0 0 0 0-5v-2Z"
          />
          <Path {...props} d="M12 8v1M12 12v1M12 16v1" />
        </>
      ) : name === "shield" ? (
        <>
          <Path {...props} d="M12 3.5 19 6v5.7c0 4.2-2.7 7.2-7 8.8-4.3-1.6-7-4.6-7-8.8V6l7-2.5Z" />
          <Path {...props} d="m8.8 12 2 2 4.5-4.5" />
        </>
      ) : name === "sparkle" ? (
        <>
          <Path
            {...props}
            d="m12 3 1.55 5.45L19 10l-5.45 1.55L12 17l-1.55-5.45L5 10l5.45-1.55L12 3Z"
          />
          <Path
            {...props}
            d="m18.5 16 .65 2.35L21.5 19l-2.35.65L18.5 22l-.65-2.35L15.5 19l2.35-.65.65-2.35Z"
          />
        </>
      ) : name === "search" ? (
        <>
          <Circle {...props} cx="10.5" cy="10.5" r="5.5" />
          <Path {...props} d="m15 15 4.5 4.5" />
        </>
      ) : name === "share" ? (
        <>
          <Circle {...props} cx="18" cy="5.5" r="2.25" />
          <Circle {...props} cx="6" cy="12" r="2.25" />
          <Circle {...props} cx="18" cy="18.5" r="2.25" />
          <Path {...props} d="m7.9 10.9 8.15-4.2M7.9 13.1l8.15 4.2" />
        </>
      ) : name === "message" ? (
        <>
          <Path
            {...props}
            d="M4 5.75A2.75 2.75 0 0 1 6.75 3h10.5A2.75 2.75 0 0 1 20 5.75v7.5A2.75 2.75 0 0 1 17.25 16H10l-4.5 4v-4.35A2.75 2.75 0 0 1 4 13.25v-7.5Z"
          />
          <Path {...props} d="M8 9.5h8M8 12.5h5" />
        </>
      ) : name === "profile" ? (
        <>
          <Circle {...props} cx="12" cy="8" r="3.25" />
          <Path {...props} d="M5.25 20c.65-3.35 3.02-5 6.75-5s6.1 1.65 6.75 5" />
        </>
      ) : name === "eye" ? (
        <>
          <Path
            {...props}
            d="M2.8 12s3.2-5.3 9.2-5.3 9.2 5.3 9.2 5.3-3.2 5.3-9.2 5.3S2.8 12 2.8 12Z"
          />
          <Circle {...props} cx="12" cy="12" r="2.5" />
        </>
      ) : name === "eyeOff" ? (
        <>
          <Path
            {...props}
            d="M3.4 3.4 20.6 20.6M10.1 6.9A10.6 10.6 0 0 1 12 6.7c6 0 9.2 5.3 9.2 5.3a15.4 15.4 0 0 1-3.6 3.9M6.3 8.1A15.5 15.5 0 0 0 2.8 12s3.2 5.3 9.2 5.3c.7 0 1.4-.07 2-.2"
          />
          <Path {...props} d="M9.8 9.8a3.1 3.1 0 0 0 4.4 4.4" />
        </>
      ) : name === "refresh" ? (
        <>
          <Path {...props} d="M20 8.7A8.3 8.3 0 1 0 20.2 15" />
          <Path {...props} d="M20 4.5v4.7h-4.7" />
        </>
      ) : name === "activity" ? (
        <>
          <Path {...props} d="M4 17.5 8.1 13l3 2.8L16.8 8 20 10.5" />
          <Path {...props} d="M16.5 8H20v3.5" />
          <Path {...props} d="M4 20h16" />
        </>
      ) : name === "calendar" ? (
        <>
          <Rect {...props} height="16" rx="2.5" transform="translate(4 5)" width="16" />
          <Path {...props} d="M8 3v4M16 3v4M4 10h16" />
          <Circle fill={color} cx="9" cy="14" r="1" />
          <Circle fill={color} cx="15" cy="14" r="1" />
        </>
      ) : name === "cards" ? (
        <>
          <Rect {...props} height="13" rx="2.5" transform="translate(3 6)" width="17" />
          <Path {...props} d="M3 10h17" />
          <Path {...props} d="M7 15h4" />
          <Path {...props} d="M17 4.5h1.5A2.5 2.5 0 0 1 21 7v8" />
        </>
      ) : name === "chevronDown" ? (
        <Path {...props} d="m7 10 5 5 5-5" />
      ) : name === "chevronLeft" ? (
        <Path {...props} d="m14 7-5 5 5 5" />
      ) : name === "chevronRight" ? (
        <Path {...props} d="m10 7 5 5-5 5" />
      ) : name === "filter" ? (
        <>
          <Path {...props} d="M4 6h16M7 12h10M10 18h4" />
          <Circle fill={color} cx="7" cy="6" r="1.35" />
          <Circle fill={color} cx="16" cy="12" r="1.35" />
          <Circle fill={color} cx="12" cy="18" r="1.35" />
        </>
      ) : name === "globe" ? (
        <>
          <Circle {...props} cx="12" cy="12" r="8.5" />
          <Path
            {...props}
            d="M3.8 12h16.4M12 3.5c2.2 2.3 3.25 5.13 3.25 8.5S14.2 18.2 12 20.5c-2.2-2.3-3.25-5.13-3.25-8.5S9.8 5.8 12 3.5Z"
          />
        </>
      ) : name === "more" ? (
        <>
          <Circle fill={color} cx="6" cy="12" r="1.35" />
          <Circle fill={color} cx="12" cy="12" r="1.35" />
          <Circle fill={color} cx="18" cy="12" r="1.35" />
        </>
      ) : (
        <Path {...props} d="m7 7 10 10M17 7 7 17" />
      )}
    </Svg>
  );
}
