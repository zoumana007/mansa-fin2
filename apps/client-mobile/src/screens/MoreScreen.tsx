import { StyleSheet, Text, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import { ActionButton } from "../components/ActionButton";
import { clientSpaceThemes, colors, spacing, typography } from "../theme/tokens";

const accountTheme = clientSpaceThemes.home;

export function MoreScreen({
  onOpenHub,
  onOpenProfile,
}: {
  onOpenHub: () => void;
  onOpenProfile: () => void;
}) {
  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Plus
      </Text>
      <Text style={styles.body}>
        Retrouvez vos réglages, votre sécurité, l’assistance et les autres espaces Mansa.
      </Text>
      <GlassPanel accentColor={accountTheme.accent} style={styles.card}>
        <Text style={styles.heading}>Mon profil et sécurité</Text>
        <Text style={styles.body}>Profil, KYC, appareils connectés, support et déconnexion.</Text>
        <ActionButton
          accessibilityHint="Ouvre le profil et la sécurité du compte"
          onPress={onOpenProfile}
        >
          Ouvrir mon profil
        </ActionButton>
      </GlassPanel>
      <GlassPanel accentColor={accountTheme.accent} style={styles.card}>
        <Text style={styles.heading}>Mansa Hub</Text>
        <Text style={styles.body}>Découvrir les services, partenaires et offres disponibles.</Text>
        <ActionButton accessibilityHint="Ouvre Mansa Hub" onPress={onOpenHub} variant="secondary">
          Ouvrir Mansa Hub
        </ActionButton>
      </GlassPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  card: {
    gap: spacing.md,
  },
});
