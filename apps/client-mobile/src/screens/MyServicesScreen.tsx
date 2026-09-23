import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";

import type { ClientRuntime } from "../api/client-session";
import {
  getServicesRuntime,
  type ClientServiceDefinition,
  type ServicesRuntime,
} from "../api/services";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { MansaIcon } from "../components/MansaIcon";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const servicesTheme = clientSpaceThemes.services;

export function MyServicesScreen({
  connectionState,
  onBack,
  onExplore,
  session,
}: ClientRuntime & { onBack: () => void; onExplore: () => void }) {
  const [runtime, setRuntime] = useState<ServicesRuntime | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      setRuntime(await getServicesRuntime(session));
    } catch (caught) {
      setRuntime(null);
      setError(caught instanceof Error ? caught.message : "Mes services sont indisponibles.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);

  useEffect(() => {
    void load();
  }, [load]);

  if (session === null) {
    return <ContentState message="Connectez-vous pour consulter vos services." state="empty" />;
  }
  if (connectionState !== "online") {
    return (
      <ContentState
        message="Une connexion est requise pour consulter les références et services publiés."
        state="empty"
      />
    );
  }
  if (loading && runtime === null) {
    return <ContentState message="Chargement de vos services…" state="loading" />;
  }
  if (error !== null && runtime === null) {
    return (
      <View style={styles.centered}>
        <ContentState message={error} state="error" />
        <ActionButton
          accessibilityHint="Relance le chargement de Mes services"
          onPress={() => void load()}
        >
          Réessayer
        </ActionButton>
      </View>
    );
  }

  const services = runtime?.snapshot?.services ?? [];
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <MotionPressable
        accessibilityLabel="Retour aux Services"
        onPress={onBack}
        style={styles.backButton}
      >
        <MansaIcon color={servicesTheme.accent} name="chevronLeft" size={19} />
        <Text style={styles.backText}>Services</Text>
      </MotionPressable>
      <GlassPanel accentColor={servicesTheme.accent} style={styles.hero}>
        <Text style={styles.eyebrow}>ESPACE PERSONNEL</Text>
        <Text accessibilityRole="header" style={styles.title}>
          Mes services
        </Text>
        <Text style={styles.body}>
          Vos références, dossiers, échéances, documents et reçus apparaissent uniquement quand une
          source autoritative les publie pour votre compte.
        </Text>
      </GlassPanel>
      <GlassPanel accentColor={servicesTheme.accent} style={styles.statusPanel}>
        <View style={styles.statusIcon}>
          <MansaIcon color={servicesTheme.accent} name="services" size={22} />
        </View>
        <View style={styles.statusCopy}>
          <Text style={styles.statusTitle}>Aucun élément personnel à afficher</Text>
          <Text style={styles.body}>
            Rien n’est créé localement : une référence, une démarche ou une échéance ne sera visible
            qu’après son raccordement et sa publication contrôlée.
          </Text>
        </View>
      </GlassPanel>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Services publiés pour votre contexte</Text>
        {services.length === 0 ? (
          <Text style={styles.body}>
            Aucun service actif n’est encore publié pour votre pays et votre compte.
          </Text>
        ) : (
          <View style={styles.grid}>
            {services.map((service) => (
              <ServiceCard key={service.serviceId} service={service} />
            ))}
          </View>
        )}
      </View>
      <ActionButton
        accessibilityHint="Revient au catalogue contrôlé des services"
        onPress={onExplore}
      >
        Explorer les services
      </ActionButton>
    </ScrollView>
  );
}

function ServiceCard({ service }: { service: ClientServiceDefinition }) {
  return (
    <View style={styles.serviceCard}>
      <Text style={styles.serviceTitle}>{service.name}</Text>
      <Text numberOfLines={2} style={styles.serviceBody}>
        {service.organizationName}
      </Text>
      <Text style={styles.serviceStatus}>{service.availability}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xxl },
  centered: { flex: 1, gap: spacing.md, justifyContent: "center", padding: spacing.lg },
  backButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: 5,
    padding: spacing.xs,
  },
  backText: { color: servicesTheme.accent, fontSize: typography.caption, fontWeight: "800" },
  hero: { gap: spacing.sm, padding: spacing.xl },
  eyebrow: { color: servicesTheme.accent, fontSize: 12, fontWeight: "900", letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800", letterSpacing: -0.8 },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 23 },
  statusPanel: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
  },
  statusIcon: {
    alignItems: "center",
    backgroundColor: servicesTheme.glow,
    borderRadius: radius.md,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  statusCopy: { flex: 1, gap: 4 },
  statusTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  section: { gap: spacing.sm },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  serviceCard: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    flexGrow: 1,
    gap: 5,
    minHeight: 118,
    minWidth: "47%",
    padding: spacing.md,
  },
  serviceTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  serviceBody: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
  serviceStatus: {
    color: servicesTheme.accent,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.7,
    marginTop: "auto",
  },
});
