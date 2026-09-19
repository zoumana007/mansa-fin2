import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";

import type { ClientRuntime } from "../api/client-session";
import {
  getMansaPlusRuntime,
  MANSA_PLUS_COMPONENT_TYPES,
  type MansaPlusDestination,
  type MansaPlusRuntime,
  type MansaPlusSection,
} from "../api/mansa-plus";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const supportedTypes = new Set<string>(MANSA_PLUS_COMPONENT_TYPES);
const plusTheme = clientSpaceThemes.plus;

function SkeletonBlock({ height = 104 }: { height?: number }) {
  return <View accessibilityLabel="Chargement" style={[styles.skeleton, { height }]} />;
}

function SectionCard({
  section,
  onNavigate,
}: {
  section: MansaPlusSection;
  onNavigate: (destination: MansaPlusDestination) => void;
}) {
  if (!supportedTypes.has(section.componentType)) return null;
  if (section.items.length === 0 && section.emptyBehavior === "COLLAPSE") return null;

  if (section.items.length === 0) {
    return (
      <GlassPanel accentColor={plusTheme.accent}>
        <Text style={styles.sectionTitle}>Mansa+</Text>
        <Text style={styles.body}>Aucun contenu disponible dans cette section.</Text>
      </GlassPanel>
    );
  }

  if (
    section.componentType === "DISCOVERY_CHIP_ROW" ||
    section.componentType === "FILTER_CHIP_ROW"
  ) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {section.items.map((item) => (
          <MotionPressable
            accessibilityLabel={item.title}
            accessibilityState={{ disabled: !item.destination }}
            disabled={!item.destination}
            key={item.id}
            onPress={() => {
              if (item.destination) onNavigate(item.destination);
            }}
            style={styles.chip}
          >
            <Text style={styles.chipText}>{item.title}</Text>
          </MotionPressable>
        ))}
      </ScrollView>
    );
  }

  const horizontal = [
    "SMART_BANNER_CAROUSEL",
    "PARTNER_HORIZONTAL_RAIL",
    "PRIMARY_ACTION_ROW",
  ].includes(section.componentType);

  const content = section.items.map((item) => (
    <MotionPressable
      accessibilityLabel={item.title}
      accessibilityRole={item.destination ? "button" : "text"}
      key={item.id}
      disabled={!item.destination}
      onPress={() => {
        if (item.destination) onNavigate(item.destination);
      }}
      style={styles.itemCard}
    >
      <View style={styles.itemHeader}>
        <Text style={styles.itemTitle}>{item.title}</Text>
        {item.badge ? <Text style={styles.badge}>{item.badge}</Text> : null}
      </View>
      {item.subtitle ? <Text style={styles.body}>{item.subtitle}</Text> : null}
      {item.pointsLabel ? <Text style={styles.points}>{item.pointsLabel}</Text> : null}
    </MotionPressable>
  ));

  return (
    <View style={styles.section}>
      <Text style={styles.eyebrow}>{section.placementKey.replaceAll("_", " ")}</Text>
      {horizontal ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalRail}
        >
          {content}
        </ScrollView>
      ) : (
        <View style={styles.grid}>{content}</View>
      )}
    </View>
  );
}

export function MansaPlusScreen({
  onNavigate,
  ...runtime
}: ClientRuntime & { onNavigate: (destination: MansaPlusDestination) => void }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [data, setData] = useState<MansaPlusRuntime | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (runtime.session === null) {
      setState("ready");
      setData(null);
      return;
    }
    if (runtime.connectionState !== "online") {
      setState("ready");
      return;
    }
    let active = true;
    setState("loading");
    setError(null);
    void getMansaPlusRuntime(runtime.session)
      .then((value) => {
        if (!active) return;
        setData(value);
        setState("ready");
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : "Mansa+ est indisponible.");
        setState("error");
      });
    return () => {
      active = false;
    };
  }, [refreshKey, runtime.connectionState, runtime.session]);

  const sections = useMemo(
    () => [...(data?.snapshot?.sections ?? [])].sort((a, b) => a.position - b.position),
    [data?.snapshot?.sections],
  );

  if (runtime.session === null) {
    return <ContentState message="Connectez-vous pour accéder à Mansa+." state="empty" />;
  }

  if (runtime.connectionState !== "online" && data === null) {
    return (
      <ContentState
        message="Mansa+ nécessite une première connexion pour charger un snapshot publié."
        state="empty"
      />
    );
  }

  if (state === "loading") {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <SkeletonBlock height={144} />
        <SkeletonBlock height={72} />
        <SkeletonBlock height={180} />
        <SkeletonBlock height={116} />
      </ScrollView>
    );
  }

  if (state === "error") {
    return (
      <View style={styles.centered}>
        <ContentState message={error ?? "Mansa+ est indisponible."} state="empty" />
        <ActionButton
          accessibilityHint="Recharge Mansa+"
          onPress={() => {
            setRefreshKey((value) => value + 1);
          }}
        >
          Réessayer
        </ActionButton>
      </View>
    );
  }

  if (data === null) {
    return <ContentState message="Mansa+ n’a pas encore de contenu disponible." state="empty" />;
  }

  if (data.state === "UNAVAILABLE") {
    return <ContentState message={data.message} state="empty" />;
  }

  if (data.state === "EMPTY" || data.snapshot === null) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <GlassPanel accentColor={plusTheme.accent}>
          <Text accessibilityRole="header" style={styles.title}>
            Mansa+
          </Text>
          <Text style={styles.body}>{data.message}</Text>
          <Text style={styles.caption}>
            Aucun point, avantage, partenaire ou offre n’est simulé : ils apparaîtront uniquement
            depuis un snapshot publié et éligible.
          </Text>
        </GlassPanel>
        <View style={styles.safeActions}>
          <ActionButton
            accessibilityHint="Ouvre votre activité"
            onPress={() => {
              onNavigate("ACTIVITY");
            }}
            variant="secondary"
          >
            Voir mon activité
          </ActionButton>
          <ActionButton
            accessibilityHint="Ouvre l’assistance"
            onPress={() => {
              onNavigate("SUPPORT");
            }}
            variant="secondary"
          >
            Aide Mansa+
          </ActionButton>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <GlassPanel accentColor={plusTheme.accent} style={styles.snapshotMeta}>
        <Text accessibilityRole="header" style={styles.title}>
          Mansa+
        </Text>
        <Text style={styles.caption}>
          Version {data.snapshot.version} · publiée{" "}
          {new Date(data.snapshot.publishedAt).toLocaleDateString("fr-FR")}
        </Text>
      </GlassPanel>
      {sections.map((section) => (
        <SectionCard key={section.sectionId} section={section} onNavigate={onNavigate} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xxl },
  centered: { flex: 1, gap: spacing.md, justifyContent: "center", padding: spacing.lg },
  skeleton: {
    backgroundColor: plusTheme.glow,
    borderColor: plusTheme.accent,
    borderRadius: radius.lg,
    borderWidth: 1,
    opacity: 0.65,
  },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "900" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  caption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  section: { gap: spacing.sm },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  eyebrow: {
    color: plusTheme.accent,
    fontSize: typography.caption,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  chips: { gap: spacing.sm, paddingRight: spacing.lg },
  chip: {
    backgroundColor: plusTheme.glow,
    borderColor: plusTheme.accent,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  chipText: { color: colors.text, fontSize: typography.caption, fontWeight: "700" },
  horizontalRail: { gap: spacing.md, paddingRight: spacing.lg },
  grid: { gap: spacing.md },
  itemCard: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.sm,
    minWidth: 196,
    padding: spacing.lg,
  },
  itemHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  itemTitle: { color: colors.text, flex: 1, fontSize: typography.body, fontWeight: "800" },
  badge: {
    backgroundColor: plusTheme.glow,
    borderRadius: radius.pill,
    color: plusTheme.accent,
    fontSize: typography.caption,
    overflow: "hidden",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  points: { color: plusTheme.accent, fontSize: typography.heading, fontWeight: "900" },
  safeActions: { gap: spacing.sm },
  snapshotMeta: { gap: spacing.xs },
});
