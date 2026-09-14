import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { DimensionValue } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { getClientCapability, type ClientCapabilityDecision } from "../api/capabilities";
import { CLIENT_CAPABILITY_KEYS } from "../api/capability-keys";
import { listClientProjects, type ClientProject } from "../api/projects";
import { formatMinorAmount } from "../api/wallet";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";

const statusLabels: Record<ClientProject["status"], string> = {
  DRAFT: "Brouillon",
  ACTIVE: "Actif",
  PAUSED: "En pause",
  COMPLETED: "Terminé",
  CANCELLED: "Annulé",
  ARCHIVED: "Archivé",
};

export function ProjectsScreen({ connectionState, session }: ClientRuntime) {
  const [projects, setProjects] = useState<ClientProject[] | null>(null);
  const [capability, setCapability] = useState<ClientCapabilityDecision | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      const decision = await getClientCapability(session, CLIENT_CAPABILITY_KEYS.projects);
      setCapability(decision);
      if (!decision.visible || !decision.allowed) return;
      setProjects(await listClientProjects(session));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Projets indisponibles.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);
  useEffect(() => { void load(); }, [load]);

  if (session === null) return <ContentState message="Connectez-vous pour accéder à vos projets." state="empty" />;
  if (connectionState !== "online") return <ContentState message="Les projets nécessitent une connexion pour rester à jour." state="empty" />;
  if (loading && capability === null) return <ContentState message="Chargement de vos projets…" state="loading" />;
  if (capability !== null && !capability.visible) return <ContentState message="Cette fonctionnalité n’est pas proposée pour votre compte." state="empty" />;
  if (capability !== null && capability.mode === "MAINTENANCE") return <ContentState message="Les projets sont temporairement en maintenance." state="empty" />;
  if (capability !== null && !capability.allowed) return <ContentState message="Les projets sont actuellement indisponibles." state="empty" />;
  if (error !== null && projects === null) return <ContentState message={error} state="error" />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>Mes projets</Text>
      <Text style={styles.subtitle}>Planifiez une dépense sans promesse de crédit.</Text>
      {projects?.length === 0 ? (
        <ContentState message="Aucun projet pour le moment. Créez un objectif depuis l’espace Projets." state="empty" />
      ) : projects?.map((project) => (
        <Pressable accessibilityLabel={`Projet ${project.title}`} key={project.id} style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.cardTitle}>{project.title}</Text>
            <Text style={styles.status}>{statusLabels[project.status]}</Text>
          </View>
          <Text style={styles.category}>{project.category}</Text>
          <Text style={styles.amount}>{formatMinorAmount(project.currentAmount, project.currencyCode)} / {formatMinorAmount(project.targetAmount, project.currencyCode)}</Text>
          <View accessibilityLabel="Progression du projet" style={styles.progressTrack}>
            <View style={[styles.progress, { width: `${String(Math.min(100, Number((BigInt(project.currentAmount) * 100n) / BigInt(project.targetAmount))))}%` as DimensionValue }]} />
          </View>
          {project.targetDate === null ? null : <Text style={styles.date}>Objectif : {new Date(project.targetDate).toLocaleDateString()}</Text>}
        </Pressable>
      ))}
      {error === null ? null : <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: typography.body },
  card: { backgroundColor: colors.surfaceGlass, borderColor: colors.border, borderRadius: radius.lg, borderWidth: 1, gap: spacing.xs, padding: spacing.md },
  row: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  cardTitle: { color: colors.text, flex: 1, fontSize: typography.body, fontWeight: "700" },
  status: { color: colors.primary, fontSize: typography.caption, fontWeight: "700" },
  category: { color: colors.textMuted, fontSize: typography.caption },
  amount: { color: colors.text, fontSize: typography.body },
  date: { color: colors.textMuted, fontSize: typography.caption },
  error: { color: colors.danger, fontSize: typography.caption },
  progressTrack: { backgroundColor: colors.border, borderRadius: radius.sm, height: 8, overflow: "hidden" },
  progress: { backgroundColor: colors.primary, borderRadius: radius.sm, height: "100%" },
});
