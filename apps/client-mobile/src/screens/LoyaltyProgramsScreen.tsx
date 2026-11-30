import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassActionButton, GlassPanel, MotionPressable } from "@mansa/mobile-ui";

import type { ClientRuntime } from "../api/client-session";
import {
  getAvailableLoyaltyPrograms,
  joinLoyaltyProgram,
  leaveLoyaltyProgram,
  type AvailableLoyaltyProgram,
} from "../api/loyalty";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { MansaIcon } from "../components/MansaIcon";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const plusTheme = clientSpaceThemes.plus;

export function LoyaltyProgramsScreen({
  onBack,
  ...runtime
}: ClientRuntime & { onBack: () => void }) {
  const [programs, setPrograms] = useState<AvailableLoyaltyProgram[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [consentByProgram, setConsentByProgram] = useState<Record<string, boolean>>({});
  const [pendingProgramId, setPendingProgramId] = useState<string | null>(null);
  const load = useCallback(() => {
    if (runtime.session === null || runtime.connectionState !== "online") {
      setState("ready");
      return;
    }
    setState("loading");
    setError(null);
    void getAvailableLoyaltyPrograms(runtime.session)
      .then((result) => {
        setPrograms(result);
        setState("ready");
      })
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : "Les programmes sont indisponibles.");
        setState("error");
      });
  }, [runtime.connectionState, runtime.session]);
  useEffect(() => {
    load();
  }, [load]);

  const changeMembership = async (program: AvailableLoyaltyProgram) => {
    if (runtime.session === null) return;
    setPendingProgramId(program.id);
    setError(null);
    try {
      if (program.membership?.status === "ACTIVE")
        await leaveLoyaltyProgram(runtime.session, program.id);
      else
        await joinLoyaltyProgram(
          runtime.session,
          program.id,
          consentByProgram[program.id] ?? false,
        );
      load();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "La mise à jour de l’adhésion a échoué.");
    } finally {
      setPendingProgramId(null);
    }
  };

  if (runtime.session === null)
    return <ContentState message="Connectez-vous pour voir les programmes Mansa+." state="empty" />;
  if (runtime.connectionState !== "online")
    return (
      <ContentState
        message="Une connexion est requise pour vérifier les programmes disponibles."
        state="empty"
      />
    );
  if (state === "loading")
    return (
      <View style={styles.centered}>
        <Text style={styles.body}>Chargement des programmes…</Text>
      </View>
    );
  if (state === "error")
    return (
      <View style={styles.centered}>
        <ContentState message={error ?? "Les programmes sont indisponibles."} state="empty" />
        <ActionButton
          accessibilityHint="Relance le chargement des programmes"
          onPress={load}
          variant="secondary"
        >
          Réessayer
        </ActionButton>
      </View>
    );
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <GlassActionButton accessibilityLabel="Retour à Mansa Points" onPress={onBack}>
          <MansaIcon color={colors.text} name="chevronLeft" />
        </GlassActionButton>
        <Text accessibilityRole="header" style={styles.title}>
          Programmes
        </Text>
        <View style={styles.placeholder} />
      </View>
      <Text style={styles.intro}>
        Les programmes affichés sont actifs et disponibles pour le pays de votre compte.
      </Text>
      {error === null ? null : (
        <GlassPanel accentColor={colors.danger}>
          <Text style={styles.error}>{error}</Text>
        </GlassPanel>
      )}
      {programs.length === 0 ? (
        <ContentState
          message="Aucun programme de fidélité actif n’est publié pour votre compte."
          state="empty"
        />
      ) : (
        programs.map((program) => {
          const enrolled = program.membership?.status === "ACTIVE";
          const needsConsent = program.requiresConsent && !enrolled;
          const consented = consentByProgram[program.id] ?? false;
          return (
            <GlassPanel accentColor={plusTheme.accent} key={program.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View>
                  <Text style={styles.programTitle}>{program.name}</Text>
                  <Text style={styles.caption}>Conditions · version {program.termsVersion}</Text>
                </View>
                <View style={styles.icon}>
                  <MansaIcon color={plusTheme.accent} name="sparkle" />
                </View>
              </View>
              <Text style={styles.body}>
                {program.type === "POINTS" ? "Programme de Points" : "Programme de fidélité"}
              </Text>
              {needsConsent ? (
                <MotionPressable
                  accessibilityLabel={`Accepter les conditions du programme ${program.name}`}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: consented }}
                  onPress={() => {
                    setConsentByProgram((current) => ({ ...current, [program.id]: !consented }));
                  }}
                  style={[styles.consent, consented && styles.consentChecked]}
                >
                  <MansaIcon
                    color={consented ? colors.text : colors.textMuted}
                    name={consented ? "shield" : "plus"}
                    size={17}
                  />
                  <Text style={styles.consentText}>J’accepte les conditions de ce programme.</Text>
                </MotionPressable>
              ) : null}
              <ActionButton
                accessibilityHint={
                  enrolled ? "Quitte ce programme de fidélité" : "Adhère à ce programme de fidélité"
                }
                disabled={pendingProgramId !== null || (needsConsent && !consented)}
                onPress={() => {
                  void changeMembership(program);
                }}
                variant={enrolled ? "secondary" : "primary"}
              >
                {pendingProgramId === program.id
                  ? "Mise à jour…"
                  : enrolled
                    ? "Se désinscrire"
                    : "Adhérer"}
              </ActionButton>
            </GlassPanel>
          );
        })
      )}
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
  placeholder: { width: 44 },
  title: { color: colors.text, fontSize: typography.heading, fontWeight: "900" },
  intro: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  card: { gap: spacing.md, padding: spacing.lg },
  cardTop: { alignItems: "flex-start", flexDirection: "row", justifyContent: "space-between" },
  programTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "900" },
  icon: {
    alignItems: "center",
    backgroundColor: plusTheme.glow,
    borderRadius: radius.pill,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  caption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
  consent: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
  },
  consentChecked: { backgroundColor: plusTheme.glow, borderColor: plusTheme.accent },
  consentText: {
    color: colors.text,
    flex: 1,
    fontSize: typography.caption,
    fontWeight: "700",
    lineHeight: 18,
  },
  error: { color: colors.danger, fontSize: typography.body, lineHeight: 20 },
});
