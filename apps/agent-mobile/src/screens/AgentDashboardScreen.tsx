import { ActionButton, colors, ContentState, radius, spacing, typography } from "@mansa/mobile-ui";
import { StyleSheet, Text, View } from "react-native";
import type { AgentRuntime } from "../api/agent-session";

export function AgentDashboardScreen({
  connectionState,
  onLogout,
}: AgentRuntime & { onLogout: () => Promise<void> }) {
  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Point de service
      </Text>
      <View style={styles.status}>
        <Text style={styles.label}>Session Agent</Text>
        <Text style={styles.value}>Authentifiée</Text>
        <Text style={styles.detail}>
          Les données de caisse et de float seront chargées exclusivement depuis le backend Mansa.
        </Text>
      </View>
      <Text accessibilityRole="header" style={styles.heading}>
        Activité
      </Text>
      <ContentState
        message={
          connectionState === "online"
            ? "Aucune donnée opérationnelle chargée pour le moment."
            : "Les opérations cash sont bloquées hors ligne."
        }
        state="empty"
      />
      <ActionButton
        accessibilityHint="Efface la session Agent de cet appareil"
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
  status: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  label: { color: colors.textMuted, fontSize: typography.caption },
  value: { color: colors.focus, fontSize: typography.heading, fontWeight: "800" },
  detail: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
});
