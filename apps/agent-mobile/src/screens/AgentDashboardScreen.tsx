import {
  ActionButton,
  colors,
  ContentState,
  formatMinorAmount,
  radius,
  spacing,
  typography,
} from "@mansa/mobile-ui";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { AgentRuntime } from "../api/agent-session";
import { agentStatusLabel, cashOperationStatusLabel, getAgentDashboard } from "../api/dashboard";
import type { AgentDashboard } from "../api/dashboard";

export function AgentDashboardScreen({
  connectionState,
  onLogout,
  session,
}: AgentRuntime & { onLogout: () => Promise<void> }) {
  const [dashboard, setDashboard] = useState<AgentDashboard | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      setDashboard(await getAgentDashboard(session));
    } catch (caught) {
      setDashboard(null);
      setError(caught instanceof Error ? caught.message : "Tableau de bord impossible à charger.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);

  useEffect(() => {
    void load();
  }, [load]);

  if (connectionState !== "online")
    return (
      <ContentState
        message="Les données opérationnelles Agent ne sont pas affichées hors ligne."
        state="empty"
      />
    );
  if (loading && dashboard === null)
    return <ContentState message="Chargement du point de service…" state="loading" />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Point de service
      </Text>
      {dashboard === null ? null : (
        <View style={styles.status}>
          <Text style={styles.label}>Statut opérationnel</Text>
          <Text style={dashboard.agentStatus === "ACTIVE" ? styles.active : styles.value}>
            {agentStatusLabel(dashboard.agentStatus)}
          </Text>
        </View>
      )}
      <ActionButton
        accessibilityHint="Recharge le float et l’activité Agent"
        disabled={loading}
        onPress={() => void load()}
      >
        Actualiser
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      <Text accessibilityRole="header" style={styles.heading}>
        Float disponible
      </Text>
      {dashboard === null && error !== null ? null : dashboard === null ||
        dashboard.positions.length === 0 ? (
        <ContentState message="Aucune position de float configurée." state="empty" />
      ) : (
        dashboard.positions.map((position) => (
          <View key={position.id} style={styles.card}>
            <Text style={styles.label}>{position.currencyCode}</Text>
            <Text style={styles.amount}>
              {formatMinorAmount(position.availableAmount, position.currencyCode)}
            </Text>
            <Text style={styles.detail}>Statut : {position.status}</Text>
          </View>
        ))
      )}
      <Text accessibilityRole="header" style={styles.heading}>
        Activité récente
      </Text>
      {dashboard === null && error !== null ? null : dashboard === null ||
        dashboard.activity.length === 0 ? (
        <ContentState message="Aucune opération cash initiée." state="empty" />
      ) : (
        dashboard.activity.map((operation) => (
          <View key={`${operation.kind}-${operation.id}`} style={styles.card}>
            <Text style={styles.heading}>{operation.kind === "DEPOSIT" ? "Dépôt" : "Retrait"}</Text>
            <Text style={styles.amount}>
              {formatMinorAmount(operation.amount, operation.currencyCode)}
            </Text>
            <Text style={styles.detail}>Statut : {cashOperationStatusLabel(operation.status)}</Text>
            <Text style={styles.detail}>{operation.description}</Text>
            <Text selectable style={styles.detail}>
              Référence : {operation.publicReference}
            </Text>
            <Text style={styles.detail}>{new Date(operation.createdAt).toLocaleString()}</Text>
          </View>
        ))
      )}
      <ActionButton
        accessibilityHint="Efface la session Agent de cet appareil"
        onPress={() => void onLogout()}
        variant="secondary"
      >
        Se déconnecter
      </ActionButton>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  status: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  label: { color: colors.textMuted, fontSize: typography.caption },
  value: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  active: { color: colors.focus, fontSize: typography.heading, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  detail: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
});
