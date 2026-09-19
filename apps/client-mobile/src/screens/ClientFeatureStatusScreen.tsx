import { ScrollView, StyleSheet, Text } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import { ActionButton } from "../components/ActionButton";
import {
  clientSpaceThemes,
  colors,
  spacing,
  typography,
  type ClientSpaceVisualKey,
} from "../theme/tokens";

export function ClientFeatureStatusScreen({
  body,
  onBack,
  space,
  title,
}: {
  body: string;
  onBack: () => void;
  space: ClientSpaceVisualKey;
  title: string;
}) {
  const theme = clientSpaceThemes[space];
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ActionButton
        accessibilityHint="Retourne à l’espace précédent"
        onPress={onBack}
        variant="secondary"
      >
        Retour
      </ActionButton>
      <GlassPanel accentColor={theme.accent}>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <Text style={styles.body}>{body}</Text>
      </GlassPanel>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: {
    color: colors.textMuted,
    fontSize: typography.body,
    lineHeight: 24,
    marginTop: spacing.sm,
  },
});
