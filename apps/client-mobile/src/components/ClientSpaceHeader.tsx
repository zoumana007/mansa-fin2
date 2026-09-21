import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { GlassActionButton, MotionPressable } from "@mansa/mobile-ui";
import { MansaIcon, type MansaIconName } from "./MansaIcon";
import {
  clientSpaceThemes,
  colors,
  radius,
  spacing,
  typography,
  type ClientSpaceVisualKey,
} from "../theme/tokens";

export interface ClientSpaceHeaderAction {
  accessibilityLabel: string;
  icon: MansaIconName;
  onPress: () => void;
}

export function ClientSpaceHeader({
  profileInitials,
  onOpenProfile,
  onOpenSearch,
  primaryAction,
  secondaryAction,
  space,
}: {
  /** Initiales issues du profil authentifié ; aucun avatar fictif n'est affiché. */
  profileInitials?: string;
  onOpenProfile: () => void;
  onOpenSearch: () => void;
  primaryAction: ClientSpaceHeaderAction;
  secondaryAction: ClientSpaceHeaderAction;
  space: ClientSpaceVisualKey;
}) {
  const theme = clientSpaceThemes[space];
  const [activeAction, setActiveAction] = useState<ClientSpaceHeaderAction | null>(null);
  const actionTitle = activeAction?.accessibilityLabel.replace(/^Ouvrir /, "") ?? "";
  return (
    <>
      <View style={styles.container}>
      <GlassActionButton
        accentColor={theme.accent}
        accessibilityLabel="Ouvrir mon profil Mansa"
        onPress={onOpenProfile}
        shape="circle"
      >
        {profileInitials ?? <MansaIcon color={theme.accent} name="profile" />}
      </GlassActionButton>
      <View style={styles.searchContainer}>
        <MotionPressable
          accessibilityHint="Ouvre la recherche dans l’application Mansa"
          accessibilityLabel="Recherche Mansa"
          onPress={onOpenSearch}
          style={[styles.search, { backgroundColor: theme.glow, borderColor: "rgba(244, 248, 245, 0.16)" }]}
        >
          <MansaIcon color={theme.accent} name="search" size={19} />
          <Text numberOfLines={1} style={styles.searchText}>
            Rechercher
          </Text>
        </MotionPressable>
      </View>
      <GlassActionButton
        accentColor={theme.accent}
        accessibilityLabel={primaryAction.accessibilityLabel}
        onPress={() => setActiveAction(primaryAction)}
        shape="circle"
      >
        <MansaIcon color={theme.accent} name={primaryAction.icon} />
      </GlassActionButton>
      <GlassActionButton
        accentColor={theme.accent}
        accessibilityLabel={secondaryAction.accessibilityLabel}
        onPress={() => setActiveAction(secondaryAction)}
        shape="circle"
      >
        <MansaIcon color={theme.accent} name={secondaryAction.icon} />
      </GlassActionButton>
      </View>
      {activeAction === null ? null : (
        <Modal animationType="fade" onRequestClose={() => setActiveAction(null)} transparent visible>
          <View style={styles.actionBackdrop}>
            <Pressable accessibilityLabel="Fermer" onPress={() => setActiveAction(null)} style={styles.actionDismiss} />
            <View accessibilityViewIsModal style={[styles.actionSheet, { borderColor: theme.accent }]}>
              <View style={[styles.actionGlyph, { backgroundColor: theme.glow }]}>
                <MansaIcon color={theme.accent} name={activeAction.icon} size={24} />
              </View>
              <View style={styles.actionCopy}>
                <Text accessibilityRole="header" style={styles.actionTitle}>{actionTitle}</Text>
                <Text style={styles.actionBody}>Ouvrez cet espace sans perdre le contexte de votre écran actuel.</Text>
              </View>
              <MotionPressable
                accessibilityLabel={`Ouvrir ${actionTitle}`}
                onPress={() => {
                  setActiveAction(null);
                  activeAction.onPress();
                }}
                style={[styles.actionOpen, { backgroundColor: theme.accent }]}
              >
                <Text style={styles.actionOpenText}>Ouvrir</Text>
              </MotionPressable>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    backgroundColor: colors.background,
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  searchContainer: { flex: 1 },
  search: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.md,
  },
  searchText: { color: colors.textMuted, flex: 1, fontSize: typography.body },
  actionBackdrop: { alignItems: "center", backgroundColor: "rgba(3, 8, 20, 0.38)", flex: 1, justifyContent: "center", padding: spacing.lg },
  actionDismiss: { ...StyleSheet.absoluteFill },
  actionSheet: {
    alignItems: "center",
    backgroundColor: "rgba(18, 24, 40, 0.92)",
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    maxWidth: 420,
    padding: spacing.md,
    width: "100%",
  },
  actionGlyph: { alignItems: "center", borderRadius: radius.pill, height: 48, justifyContent: "center", width: 48 },
  actionCopy: { flex: 1, gap: 3 },
  actionTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  actionBody: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 17 },
  actionOpen: { borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  actionOpenText: { color: colors.primaryText, fontSize: typography.caption, fontWeight: "800" },
});
