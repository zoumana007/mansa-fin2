import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassActionButton, GlassPanel } from "@mansa/mobile-ui";

import type { ClientRuntime } from "../api/client-session";
import { getClientLoyalty, type ClientLoyaltyMembership } from "../api/loyalty";
import { ContentState } from "../components/ContentState";
import { ActionButton } from "../components/ActionButton";
import { MansaIcon } from "../components/MansaIcon";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const plusTheme = clientSpaceThemes.plus;

function pointEntryLabel(type: ClientLoyaltyMembership["history"][number]["type"]) {
  return {
    EARN: "Points gagnés",
    REDEEM: "Points utilisés",
    EXPIRE: "Points expirés",
    REVERSE: "Points annulés",
    ADJUST: "Ajustement",
    TRANSFER_IN: "Points reçus",
    TRANSFER_OUT: "Points transférés",
    LOCK: "Points réservés",
    UNLOCK: "Points libérés",
  }[type];
}

export function LoyaltyScreen({
  onBack,
  onOpenPrograms,
  ...runtime
}: ClientRuntime & { onBack: () => void; onOpenPrograms: () => void }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [memberships, setMemberships] = useState<ClientLoyaltyMembership[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (runtime.session === null || runtime.connectionState !== "online") {
      setState("ready");
      return;
    }
    let active = true;
    void getClientLoyalty(runtime.session)
      .then((result) => {
        if (active) {
          setMemberships(result.memberships);
          setState("ready");
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : "La fidélité est indisponible.");
          setState("error");
        }
      });
    return () => {
      active = false;
    };
  }, [runtime.connectionState, runtime.session]);

  const pointMemberships = useMemo(
    () => memberships.filter((membership) => membership.program.type === "POINTS"),
    [memberships],
  );
  if (runtime.session === null)
    return <ContentState message="Connectez-vous pour consulter vos Points." state="empty" />;
  if (runtime.connectionState !== "online")
    return (
      <ContentState
        message="Les Points nécessitent une connexion pour garantir un solde exact."
        state="empty"
      />
    );
  if (state === "loading")
    return (
      <View style={styles.centered}>
        <Text style={styles.body}>Chargement de vos Points…</Text>
      </View>
    );
  if (state === "error")
    return (
      <View style={styles.centered}>
        <ContentState message={error ?? "La fidélité est indisponible."} state="empty" />
        <GlassActionButton accessibilityLabel="Retour à Mansa+" onPress={onBack}>
          <MansaIcon color={colors.text} name="chevronLeft" />
        </GlassActionButton>
      </View>
    );
  if (pointMemberships.length === 0)
    return (
      <View style={styles.centered}>
        <ContentState
          message="Vous n’avez pas encore de programme Mansa Points actif. Aucun solde n’est simulé."
          state="empty"
        />
        <GlassActionButton accessibilityLabel="Retour à Mansa+" onPress={onBack}>
          <MansaIcon color={colors.text} name="chevronLeft" />
        </GlassActionButton>
      </View>
    );
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <GlassActionButton accessibilityLabel="Retour à Mansa+" onPress={onBack}>
          <MansaIcon color={colors.text} name="chevronLeft" />
        </GlassActionButton>
        <Text accessibilityRole="header" style={styles.title}>
          Mansa Points
        </Text>
        <View style={styles.headerPlaceholder} />
      </View>
      <ActionButton
        accessibilityHint="Ouvre les programmes disponibles dans votre pays"
        onPress={onOpenPrograms}
        variant="secondary"
      >
        Découvrir les programmes
      </ActionButton>
      {pointMemberships.map((membership) => (
        <View key={membership.id} style={styles.program}>
          <GlassPanel accentColor={plusTheme.accent} style={styles.hero}>
            <Text style={styles.eyebrow}>{membership.program.name}</Text>
            <Text style={styles.balance}>{membership.points.balance} points</Text>
            {membership.points.pendingBalance === "0" ? null : (
              <Text style={styles.body}>
                {membership.points.pendingBalance} point
                {membership.points.pendingBalance === "1" ? "" : "s"} en attente
              </Text>
            )}
            {membership.points.nextExpiration === null ? null : (
              <Text style={styles.caption}>
                Expiration la plus proche :{" "}
                {new Date(membership.points.nextExpiration).toLocaleDateString("fr-FR")}
              </Text>
            )}
          </GlassPanel>
          <Text style={styles.sectionTitle}>Historique</Text>
          {membership.history.length === 0 ? (
            <GlassPanel>
              <Text style={styles.body}>Aucun mouvement de Points n’est encore confirmé.</Text>
            </GlassPanel>
          ) : (
            membership.history.map((entry) => (
              <View
                accessibilityHint={`${pointEntryLabel(entry.type)} le ${new Date(entry.createdAt).toLocaleDateString("fr-FR")}`}
                accessibilityLabel={`${entry.amount} points, ${pointEntryLabel(entry.type)}`}
                accessible
                key={entry.id}
                style={styles.historyRow}
              >
                <View style={styles.historyIcon}>
                  <MansaIcon color={plusTheme.accent} name="sparkle" size={18} />
                </View>
                <View style={styles.historyCopy}>
                  <Text style={styles.historyTitle}>{pointEntryLabel(entry.type)}</Text>
                  <Text style={styles.caption}>
                    {new Date(entry.createdAt).toLocaleDateString("fr-FR")}
                  </Text>
                </View>
                <Text
                  style={[styles.amount, entry.amount.startsWith("-") && styles.amountNegative]}
                >
                  {entry.amount.startsWith("-") ? "" : "+"}
                  {entry.amount}
                </Text>
              </View>
            ))
          )}
          <Text style={styles.caption}>
            Les Points sont distincts du wallet et ne constituent pas un montant disponible.
          </Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xxl },
  centered: {
    alignItems: "center",
    flex: 1,
    gap: spacing.lg,
    justifyContent: "center",
    padding: spacing.lg,
  },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  headerPlaceholder: { width: 44 },
  title: {
    color: colors.text,
    fontSize: typography.heading,
    fontWeight: "900",
    letterSpacing: -0.4,
  },
  program: { gap: spacing.md },
  hero: { gap: spacing.sm, padding: spacing.xl },
  eyebrow: {
    color: plusTheme.accent,
    fontSize: typography.caption,
    fontWeight: "800",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  balance: { color: colors.text, fontSize: 34, fontWeight: "900", letterSpacing: -1 },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  caption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
  historyRow: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 72,
    padding: spacing.md,
  },
  historyIcon: {
    alignItems: "center",
    backgroundColor: plusTheme.glow,
    borderRadius: radius.pill,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  historyCopy: { flex: 1, gap: 2 },
  historyTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  amount: { color: plusTheme.accent, fontSize: typography.body, fontWeight: "900" },
  amountNegative: { color: colors.textMuted },
});
