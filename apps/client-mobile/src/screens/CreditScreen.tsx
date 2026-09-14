import { useEffect, useState } from "react";
import type { ClientRuntime } from "../api/client-session";
import { getClientCapabilities, type ClientCapabilityDecision } from "../api/capabilities";
import { CLIENT_CAPABILITY_KEYS } from "../api/capability-keys";
import { ContentState } from "../components/ContentState";
import { ProjectsScreen } from "./ProjectsScreen";
import { colors, radius, spacing, typography } from "../theme/tokens";
import { StyleSheet, Text, View } from "react-native";

export function CreditScreen(runtime: ClientRuntime) {
  const [decision, setDecision] = useState<ClientCapabilityDecision | null>(null);
  const [comingSoon, setComingSoon] = useState<ClientCapabilityDecision | null>(null);
  useEffect(() => {
    const session = runtime.session;
    if (session === null || runtime.connectionState !== "online") return;
    let cancelled = false;
    void getClientCapabilities(session, [CLIENT_CAPABILITY_KEYS.creditModule, CLIENT_CAPABILITY_KEYS.creditComingSoonCard])
      .then((values) => { if (!cancelled) { setDecision(values.creditModule ?? null); setComingSoon(values.creditComingSoonCard ?? null); } })
      .catch(() => { if (!cancelled) { setDecision(null); setComingSoon(null); } });
    return () => { cancelled = true; };
  }, [runtime.connectionState, runtime.session]);

  return <View style={styles.container}>
    {decision === null && runtime.session !== null && runtime.connectionState === "online" ? <ContentState message="Vérification de la disponibilité du crédit…" state="loading" /> : null}
    {decision !== null && decision.mode === "MAINTENANCE" ? <ContentState message="Le crédit est temporairement en maintenance." state="empty" /> : null}
    {decision !== null && decision.allowed && decision.servicingEnabled ? <Text style={styles.notice}>Vos crédits existants restent accessibles selon votre contrat.</Text> : null}
    {decision !== null && (!decision.allowed || !decision.visible) && comingSoon?.allowed === true && comingSoon.visible ? <View style={styles.card}><Text style={styles.title}>Crédit bientôt disponible</Text><Text style={styles.body}>Aucune offre, taux ou partenaire n’est annoncé tant que les conditions réglementaires et opérationnelles ne sont pas réunies.</Text></View> : null}
    <ProjectsScreen {...runtime} />
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: spacing.md, padding: spacing.md },
  card: { backgroundColor: colors.surfaceGlass, borderColor: colors.border, borderRadius: radius.lg, borderWidth: 1, gap: spacing.sm, padding: spacing.md },
  title: { color: colors.text, fontSize: typography.heading, fontWeight: "800" as const },
  body: { color: colors.textMuted, fontSize: typography.body },
  notice: { color: colors.primary, fontSize: typography.caption, paddingHorizontal: spacing.sm },
});
