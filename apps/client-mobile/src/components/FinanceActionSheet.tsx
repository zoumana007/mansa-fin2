import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ClientModal as Modal } from "./ClientModal";
import { GlassActionButton } from "@mansa/mobile-ui";

import { MansaIcon } from "./MansaIcon";
import { colors, radius, spacing, typography } from "../theme/tokens";

/** A scoped action sheet, reserved for creation and configuration, never navigation. */
export function FinanceActionSheet({
  children,
  onClose,
  title,
  visible,
}: {
  children: ReactNode;
  onClose: () => void;
  title: string;
  visible: boolean;
}) {
  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={visible}>
      <Pressable onPress={onClose} style={styles.scrim}>
        <Pressable
          onPress={(event) => {
            event.stopPropagation();
          }}
          style={styles.sheet}
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <GlassActionButton accessibilityLabel="Fermer" onPress={onClose}>
              <MansaIcon color={colors.text} name="close" size={18} />
            </GlassActionButton>
          </View>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: colors.scrim, flex: 1, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.md,
    maxHeight: "88%",
    padding: spacing.lg,
  },
  handle: {
    alignSelf: "center",
    backgroundColor: colors.grip,
    borderRadius: radius.pill,
    height: 4,
    width: 42,
  },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  title: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
});
