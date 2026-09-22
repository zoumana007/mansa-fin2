import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { getClientCapability, type ClientCapabilityDecision } from "../api/capabilities";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function ConfiguredSpaceScreen({
  capabilityKey,
  title,
  ...runtime
}: ClientRuntime & { capabilityKey: string; title: string }) {
  const [decision, setDecision] = useState<ClientCapabilityDecision | null>(null);
  useEffect(() => {
    const session = runtime.session;
    if (session === null || runtime.connectionState !== "online") return;
    let cancelled = false;
    void getClientCapability(session, capabilityKey)
      .then((value) => {
        if (!cancelled) setDecision(value);
      })
      .catch(() => {
        if (!cancelled) setDecision(null);
      });
    return () => {
      cancelled = true;
    };
  }, [capabilityKey, runtime.connectionState, runtime.session]);

  if (runtime.session === null)
    return <ContentState message="Connectez-vous pour accéder à cet espace." state="empty" />;
  if (runtime.connectionState !== "online")
    return (
      <ContentState
        message="Cet espace nécessite une connexion pour charger sa configuration."
        state="empty"
      />
    );
  if (decision === null)
    return <ContentState message="Chargement de la configuration…" state="loading" />;
  if (decision.mode === "MAINTENANCE")
    return (
      <ContentState
        message={decision.clientMessage ?? `${title} est temporairement en maintenance.`}
        state="empty"
      />
    );
  if (!decision.visible)
    return (
      <ContentState message={`${title} n’est pas disponible pour votre compte.`} state="empty" />
    );
  if (!decision.allowed && decision.clientPresentation === "COMING_SOON")
    return (
      <ContentState
        message={decision.clientMessage ?? `${title} sera bientôt disponible.`}
        state="empty"
      />
    );
  if (
    !decision.allowed &&
    decision.clientPresentation === "CUSTOM_MESSAGE" &&
    decision.clientMessage !== null
  )
    return <ContentState message={decision.clientMessage} state="empty" />;
  if (!decision.allowed)
    return (
      <ContentState
        message={decision.clientMessage ?? `${title} est indisponible pour votre compte.`}
        state="empty"
      />
    );
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <Text style={styles.body}>
          Les services de cet espace seront affichés selon les fonctionnalités publiées par Mansa
          Control.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg },
  card: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body },
});
