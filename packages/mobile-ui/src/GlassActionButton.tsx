import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing, typography } from "./tokens";
import { MotionPressable } from "./MotionPressable";

export function GlassActionButton({
  accentColor,
  accessibilityHint,
  accessibilityLabel,
  children,
  disabled = false,
  onPress,
  shape = "circle",
}: {
  accentColor?: string;
  accessibilityHint?: string;
  accessibilityLabel: string;
  children: ReactNode;
  disabled?: boolean;
  onPress: () => void;
  shape?: "circle" | "pill";
}) {
  return (
    <MotionPressable
      {...(accessibilityHint === undefined ? {} : { accessibilityHint })}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.base,
        shape === "circle" ? styles.circle : styles.pill,
        accentColor === undefined
          ? null
          : {
              backgroundColor: withOpacity(accentColor, 0.09),
              borderColor: withOpacity(accentColor, 0.5),
            },
      ]}
    >
      {typeof children === "string" ? (
        <Text style={[styles.icon, accentColor === undefined ? null : { color: accentColor }]}>
          {children}
        </Text>
      ) : (
        children
      )}
    </MotionPressable>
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

export function GlassIdentityBubble({ initials }: { initials: string }) {
  return (
    <View accessibilityLabel={`Profil ${initials}`} style={[styles.base, styles.circle]}>
      <Text style={styles.initials}>{initials}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 44,
    shadowColor: "#000000",
    shadowOffset: { height: 6, width: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
  },
  circle: { borderRadius: radius.pill, minWidth: 44 },
  pill: { borderRadius: radius.pill, paddingHorizontal: spacing.md },
  icon: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  initials: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
});
