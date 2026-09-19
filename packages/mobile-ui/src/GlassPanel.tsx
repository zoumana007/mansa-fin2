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
        accentColor === undefined ? null : { borderColor: accentColor },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    elevation: 8,
    padding: spacing.lg,
    shadowColor: "#000000",
    shadowOffset: { height: 12, width: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
  },
});
