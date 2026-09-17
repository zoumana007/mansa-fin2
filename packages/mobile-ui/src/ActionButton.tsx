import type { ReactNode } from "react";
import { StyleSheet, Text } from "react-native";
import { colors, radius, spacing, typography } from "./tokens";
import { MotionPressable } from "./MotionPressable";

export function ActionButton({
  accessibilityHint,
  children,
  disabled = false,
  onPress,
  variant = "primary",
}: {
  accessibilityHint: string;
  children: ReactNode;
  disabled?: boolean;
  onPress: () => void;
  variant?: "primary" | "secondary";
}) {
  return (
    <MotionPressable
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.base,
        variant === "secondary" ? styles.secondary : styles.primary,
      ]}
    >
      <Text style={variant === "secondary" ? styles.secondaryText : styles.primaryText}>
        {children}
      </Text>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    borderRadius: radius.md,
    minHeight: 52,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  primary: { backgroundColor: colors.primary },
  secondary: { borderColor: colors.border, borderWidth: 1 },
  primaryText: { color: colors.primaryText, fontSize: typography.body, fontWeight: "700" },
  secondaryText: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
});
