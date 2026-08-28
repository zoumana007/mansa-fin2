import { ActionButton, colors, spacing, typography } from "@mansa/mobile-ui";
import { StyleSheet, Text, View } from "react-native";
export function AgentOnboardingScreen({ onContinue }: { onContinue: () => void }) {
  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.brand}>
        MANSA Pro
      </Text>
      <Text style={styles.title}>Votre activité professionnelle, selon vos droits.</Text>
      <Text style={styles.body}>
        L’Espace Commerce dépend de votre KYB. L’Espace Agent reste séparé et apparaît uniquement
        lorsque l’entitlement agent.access est actif.
      </Text>
      <ActionButton accessibilityHint="Ouvre la connexion MANSA Pro" onPress={onContinue}>
        Continuer
      </ActionButton>
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", gap: spacing.lg, padding: spacing.lg },
  brand: { color: colors.primary, fontSize: typography.heading, fontWeight: "800" },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
});
