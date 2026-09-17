import { StyleSheet, Text, View } from "react-native";
import { GlassActionButton, MotionPressable } from "@mansa/mobile-ui";
import { colors, radius, spacing, typography } from "../theme/tokens";

export interface ClientSpaceHeaderAction {
  accessibilityLabel: string;
  glyph: string;
  onPress: () => void;
}

export function ClientSpaceHeader({
  onOpenProfile,
  onOpenSearch,
  primaryAction,
  secondaryAction,
}: {
  onOpenProfile: () => void;
  onOpenSearch: () => void;
  primaryAction: ClientSpaceHeaderAction;
  secondaryAction: ClientSpaceHeaderAction;
}) {
  return (
    <View style={styles.container}>
      <GlassActionButton
        accessibilityLabel="Ouvrir mon profil Mansa"
        onPress={onOpenProfile}
        shape="circle"
      >
        P
      </GlassActionButton>
      <View style={styles.searchContainer}>
        <MotionPressable
          accessibilityHint="Ouvre la recherche dans l’application Mansa"
          accessibilityLabel="Recherche Mansa"
          onPress={onOpenSearch}
          style={styles.search}
        >
          <Text style={styles.searchGlyph}>⌕</Text>
          <Text numberOfLines={1} style={styles.searchText}>
            Rechercher
          </Text>
        </MotionPressable>
      </View>
      <GlassActionButton
        accessibilityLabel={primaryAction.accessibilityLabel}
        onPress={primaryAction.onPress}
        shape="circle"
      >
        {primaryAction.glyph}
      </GlassActionButton>
      <GlassActionButton
        accessibilityLabel={secondaryAction.accessibilityLabel}
        onPress={secondaryAction.onPress}
        shape="circle"
      >
        {secondaryAction.glyph}
      </GlassActionButton>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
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
  searchGlyph: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  searchText: { color: colors.textMuted, flex: 1, fontSize: typography.body },
});
