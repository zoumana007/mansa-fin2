import { StyleSheet, Text, View } from "react-native";
import { ActionButton } from "../components/ActionButton";
import { colors, spacing, typography } from "../theme/tokens";

export function SessionScreen({ onLogout }: { onLogout: () => Promise<void> }) {
  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Profil
      </Text>
      <Text style={styles.body}>
        Votre session est protégée sur cet appareil et peut être révoquée à tout moment.
      </Text>
      <ActionButton
        accessibilityHint="Révoque cette session et efface les jetons de cet appareil"
        onPress={() => void onLogout()}
        variant="secondary"
      >
        Se déconnecter
      </ActionButton>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
});
