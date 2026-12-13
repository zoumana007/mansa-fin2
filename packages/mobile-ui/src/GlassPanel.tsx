import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors, radius, spacing } from "./tokens";

/**
 * Surface de profondeur pour les éléments de contexte non critiques.
 * La transparence constitue le repli performant lorsque le blur natif n'est
 * pas disponible ; les écrans financiers conservent des surfaces opaques.
 */
export function GlassPanel({
  accentColor,
  children,
  style,
}: {
  accentColor?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        styles.panel,
        accentColor === undefined
          ? null
          : {
              backgroundColor: withOpacity(accentColor, 0.025),
              borderColor: withOpacity(accentColor, 0.15),
            },
        style,
      ]}
    >
      <View pointerEvents="none" style={styles.highlight} />
      {children}
    </View>
  );
}

function withOpacity(color: string, opacity: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(color);
  if (match === null) return color;
  const channels = match[1];
  if (channels === undefined) return color;
  const red = Number.parseInt(channels.slice(0, 2), 16);
  const green = Number.parseInt(channels.slice(2, 4), 16);
  const blue = Number.parseInt(channels.slice(4, 6), 16);
  return `rgba(${String(red)}, ${String(green)}, ${String(blue)}, ${String(opacity)})`;
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    padding: spacing.md,
  },
  highlight: {
    backgroundColor: "rgba(255, 255, 255, 0.07)",
    height: StyleSheet.hairlineWidth,
    left: spacing.md,
    position: "absolute",
    right: spacing.md,
    top: 0,
  },
});
