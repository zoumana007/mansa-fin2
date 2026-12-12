import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "@mansa/mobile-ui";
import { useClientMotionSettings } from "./ClientMotionPreferences";
import { colors, spacing, typography } from "../theme/tokens";

type CopyStatus = "copied" | "failed";
const messages: Record<CopyStatus, string> = { copied: "Copié", failed: "Impossible de copier" };

export function useClipboardFeedback() {
  const [notice, setNotice] = useState<{ status: CopyStatus; version: number } | null>(null);
  const attempt = useRef(0);
  const motion = useClientMotionSettings();
  useEffect(
    () => () => {
      attempt.current++;
    },
    [],
  );
  useEffect(() => {
    if (notice === null) return;
    const timer = setTimeout(() => {
      setNotice(null);
    }, 2000);
    return () => {
      clearTimeout(timer);
    };
  }, [notice]);
  const copy = async (value: string) => {
    const version = ++attempt.current;
    let status: CopyStatus;
    try {
      const { setStringAsync } = await import("expo-clipboard");
      status = (await setStringAsync(value)) ? "copied" : "failed";
    } catch {
      status = "failed";
    }
    if (version !== attempt.current) return;
    setNotice({ status, version });
    AccessibilityInfo.announceForAccessibility(messages[status]);
    if (status === "copied" && motion?.preferences.vibration === true)
      void import("expo-haptics")
        .then(({ selectionAsync }) => selectionAsync())
        .catch(() => undefined);
  };
  return { copy, notice };
}

export function ClipboardFeedback({ status }: { status: CopyStatus }) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) return;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 180,
      useNativeDriver: true,
    });
    animation.start();
    return () => {
      animation.stop();
    };
  }, [progress, reduced]);
  return (
    <View pointerEvents="none" style={styles.overlay}>
      <Animated.View
        style={[
          styles.capsule,
          status === "copied" ? styles.copiedCapsule : styles.failedCapsule,
          reduced
            ? null
            : {
                opacity: progress,
                transform: [
                  { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
                ],
              },
        ]}
      >
        <Text
          accessible={false}
          importantForAccessibility="no"
          style={[styles.icon, status === "copied" ? styles.positive : styles.negative]}
        >
          {status === "copied" ? "✓" : "×"}
        </Text>
        <Text style={styles.label}>{messages[status]}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    bottom: spacing.lg,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 2,
  },
  capsule: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 28,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  copiedCapsule: {
    backgroundColor: "rgba(17, 34, 29, 0.96)",
    borderColor: "rgba(66, 197, 152, 0.55)",
  },
  failedCapsule: {
    backgroundColor: "rgba(37, 24, 27, 0.96)",
    borderColor: "rgba(238, 106, 106, 0.55)",
  },
  label: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  icon: { fontSize: typography.body, fontWeight: "800" },
  positive: { color: colors.success },
  negative: { color: colors.danger },
});
