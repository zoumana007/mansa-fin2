import { Pressable, StyleSheet, Text, View } from "react-native";
import { GlassActionButton } from "@mansa/mobile-ui";
import { colors, radius, spacing, typography } from "../theme/tokens";

export type ClientSpaceHeaderAction = {
  accessibilityLabel: string;
  glyph: string;
  onPress: () => void;
};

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
      <Pressable
        accessibilityHint="Ouvre la recherche dans l’application Mansa"
        accessibilityLabel="Recherche Mansa"
        accessibilityRole="button"
        onPress={onOpenSearch}
        style={({ pressed }) => [styles.search, pressed && styles.pressed]}
      >
        <Text style={styles.searchGlyph}>⌕</Text>
        <Text numberOfLines={1} style={styles.searchText}>
          Rechercher
        </Text>
      </Pressable>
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
  search: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.md,
  },
  pressed: { opacity: 0.78, transform: [{ scale: 0.985 }] },
  searchGlyph: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  searchText: { color: colors.textMuted, flex: 1, fontSize: typography.body },
});
