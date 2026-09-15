import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing, typography } from "./tokens";

export function GlassActionButton({
  accessibilityHint,
  accessibilityLabel,
  children,
  disabled = false,
  onPress,
  shape = "circle",
}: {
  accessibilityHint?: string;
  accessibilityLabel: string;
  children: ReactNode;
  disabled?: boolean;
  onPress: () => void;
  shape?: "circle" | "pill";
}) {
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        shape === "circle" ? styles.circle : styles.pill,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      {typeof children === "string" ? <Text style={styles.icon}>{children}</Text> : children}
    </Pressable>
  );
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
    shadowOpacity: 0.14,
    shadowRadius: 14,
  },
  circle: { borderRadius: radius.pill, minWidth: 44 },
  pill: { borderRadius: radius.pill, paddingHorizontal: spacing.md },
  pressed: { opacity: 0.72, transform: [{ scale: 0.96 }] },
  disabled: { opacity: 0.45 },
  icon: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  initials: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
});
