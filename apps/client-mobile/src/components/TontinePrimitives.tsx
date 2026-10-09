import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";
import { MansaIcon } from "./MansaIcon";
import { clientSpaceThemes } from "../theme/tokens";

export const tontineColors = {
  background: "#0B0B0D",
  surface: "#17171A",
  border: "#303034",
  text: "#F5F5F7",
  muted: "#B7B7BD",
  accent: clientSpaceThemes.finance.accent,
  success: "#79D5A8",
  danger: "#F0A2A0",
};
export const tontineStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tontineColors.background },
  content: { padding: 20, gap: 20, paddingBottom: 40 },
  title: { color: tontineColors.text, fontSize: 24, fontWeight: "600" },
  subtitle: { color: tontineColors.muted, fontSize: 14, lineHeight: 21 },
  heading: { color: tontineColors.text, fontSize: 17, fontWeight: "600" },
  amount: {
    color: tontineColors.text,
    fontSize: 28,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  section: { gap: 12 },
  row: {
    paddingVertical: 14,
    borderBottomColor: tontineColors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  error: { color: tontineColors.danger, fontSize: 14, lineHeight: 21 },
  notice: { color: tontineColors.success, fontSize: 14, lineHeight: 21 },
});
export function TontineButton({
  children,
  onPress,
  disabled = false,
  secondary = false,
}: {
  children: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <MotionPressable
      accessibilityLabel={children}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, secondary ? styles.secondary : styles.primary]}
    >
      <Text style={[styles.buttonText, { color: secondary ? tontineColors.text : "#101012" }]}>
        {children}
      </Text>
    </MotionPressable>
  );
}
export function TontineHeader({
  title,
  onBack,
  onRefresh,
  disabled = false,
}: {
  title: string;
  onBack: () => void;
  onRefresh?: () => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.header}>
      <MotionPressable accessibilityLabel="Retour" onPress={onBack} style={styles.icon}>
        <MansaIcon name="chevronLeft" color={tontineColors.text} />
      </MotionPressable>
      <Text accessibilityRole="header" numberOfLines={2} style={styles.headerTitle}>
        {title}
      </Text>
      {onRefresh === undefined ? null : (
        <MotionPressable
          accessibilityLabel="Actualiser la tontine"
          onPress={onRefresh}
          disabled={disabled}
          style={styles.icon}
        >
          <MansaIcon name="refresh" color={tontineColors.text} />
        </MotionPressable>
      )}
    </View>
  );
}
export function TontineSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={tontineStyles.section}>
      <Text accessibilityRole="header" style={tontineStyles.heading}>
        {title}
      </Text>
      {children}
    </View>
  );
}
export function TontineFact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={tontineStyles.subtitle}>{label}</Text>
      <Text selectable style={styles.value}>
        {value}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomColor: tontineColors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { flex: 1, color: tontineColors.text, fontSize: 18, fontWeight: "600" },
  icon: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.055)",
    borderColor: "rgba(255,255,255,0.09)",
    borderWidth: 1,
  },
  button: {
    minHeight: 46,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 23,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  primary: { backgroundColor: "#F5F5F7" },
  secondary: {
    backgroundColor: tontineColors.surface,
    borderColor: tontineColors.border,
    borderWidth: 1,
  },
  buttonText: { fontSize: 14, fontWeight: "600" },
  fact: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  value: { color: tontineColors.text, fontSize: 14, flexShrink: 1, fontVariant: ["tabular-nums"] },
});
