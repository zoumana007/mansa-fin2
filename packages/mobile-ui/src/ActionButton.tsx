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
  palette = colors,
}: {
  accessibilityHint: string;
  children: ReactNode;
  disabled?: boolean;
  onPress: () => void;
  variant?: "primary" | "secondary";
  palette?: Pick<typeof colors, "primary" | "primaryText" | "border" | "text">;
}) {
  return (
    <MotionPressable
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.base,
        variant === "secondary"
          ? { borderColor: palette.border, borderWidth: 1 }
          : { backgroundColor: palette.primary },
      ]}
    >
      <Text
        style={[
          styles.label,
          { color: variant === "secondary" ? palette.text : palette.primaryText },
        ]}
      >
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
  label: { fontSize: typography.body, fontWeight: "700" },
});
