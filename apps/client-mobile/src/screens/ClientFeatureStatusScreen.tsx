import { ScrollView, StyleSheet, Text } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import { ActionButton } from "../components/ActionButton";
import { colors, spacing, typography } from "../theme/tokens";

export function ClientFeatureStatusScreen({
  body,
  onBack,
  title,
}: {
  body: string;
  onBack: () => void;
  title: string;
}) {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ActionButton
        accessibilityHint="Retourne à l’espace précédent"
        onPress={onBack}
        variant="secondary"
      >
        Retour
      </ActionButton>
      <GlassPanel>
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
