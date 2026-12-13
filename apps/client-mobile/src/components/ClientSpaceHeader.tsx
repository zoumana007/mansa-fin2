import { StyleSheet, Text, View } from "react-native";
import { GlassActionButton, MotionPressable } from "@mansa/mobile-ui";
import { MansaIcon, type MansaIconName } from "./MansaIcon";
import { HomeProfileAvatar } from "./HomeProfileAvatar";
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
  profilePhoto,
  onAddProfilePhoto,
  onOpenProfile,
  onOpenSearch,
  primaryAction,
  secondaryAction,
  space,
}: {
  /** Initiales issues du profil authentifié ; aucun avatar fictif n'est affiché. */
  profileInitials?: string;
  profilePhoto?: string;
  onAddProfilePhoto?: () => void;
  onOpenProfile: () => void;
  onOpenSearch: () => void;
  primaryAction: ClientSpaceHeaderAction;
  secondaryAction: ClientSpaceHeaderAction;
  space: ClientSpaceVisualKey;
}) {
  const theme = clientSpaceThemes[space];
  return (
    <View style={styles.container}>
      {space === "home" ? <HomeProfileAvatar initials={profileInitials} photo={profilePhoto} onProfile={onOpenProfile} onPhoto={onAddProfilePhoto} /> : <GlassActionButton
        accentColor={theme.accent}
        accessibilityLabel="Ouvrir mon profil Mansa"
        onPress={onOpenProfile}
        shape="circle"
      >
        {profileInitials ?? <MansaIcon color={theme.accent} name="profile" />}
      </GlassActionButton>}
      <View style={styles.searchContainer}>
        <MotionPressable
          accessibilityHint="Ouvre la recherche dans l’application Mansa"
          accessibilityLabel="Recherche Mansa"
          onPress={onOpenSearch}
          style={styles.search}
        >
          <MansaIcon color={theme.accent} name="search" size={19} />
          <Text numberOfLines={1} style={styles.searchText}>
            {space === "home" ? "Rechercher dans MANSA" : "Rechercher"}
          </Text>
        </MotionPressable>
      </View>
      <GlassActionButton
        accentColor={theme.accent}
        accessibilityLabel={primaryAction.accessibilityLabel}
        onPress={primaryAction.onPress}
        shape="circle"
      >
        <MansaIcon color={theme.accent} name={primaryAction.icon} />
      </GlassActionButton>
      <GlassActionButton
        accentColor={theme.accent}
        accessibilityLabel={secondaryAction.accessibilityLabel}
        onPress={secondaryAction.onPress}
        shape="circle"
      >
        <MansaIcon color={theme.accent} name={secondaryAction.icon} />
      </GlassActionButton>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    backgroundColor: colors.background,
    flexDirection: "row",
    gap: spacing.sm,
    paddingBottom: spacing.md,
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
    minHeight: 46,
    paddingHorizontal: spacing.md,
  },
  searchText: { color: colors.textMuted, flex: 1, fontSize: typography.body },
});
