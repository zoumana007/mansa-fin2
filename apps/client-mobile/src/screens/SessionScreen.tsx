import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import { getClientProfileOverview, kycStatusLabel } from "../api/profile";
import {
  listSecuritySessions,
  revokeSecuritySession,
  type ClientSecuritySession,
} from "../api/security-sessions";
import type { ClientProfileOverview } from "../api/profile";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, spacing, typography } from "../theme/tokens";

const profileTheme = clientSpaceThemes.home;

export function SessionScreen({
  connectionState,
  onOpenKyc,
  onOpenProfile,
  onOpenSupport,
  onOpenContactVerification,
  onOpenSecurityCenter,
  onLogout,
  session,
}: ClientRuntime & {
  onOpenKyc: (status: ClientProfileOverview["kyc"]) => void;
  onOpenProfile: (profile: ClientProfileOverview["profile"]) => void;
  onOpenSupport: () => void;
  onOpenContactVerification: () => void;
  onOpenSecurityCenter: () => void;
  onLogout: () => Promise<void>;
}) {
  const [overview, setOverview] = useState<ClientProfileOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [securitySessions, setSecuritySessions] = useState<ClientSecuritySession[]>([]);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      const [nextOverview, nextSessions] = await Promise.all([
        getClientProfileOverview(session),
        listSecuritySessions(session),
      ]);
      setOverview(nextOverview);
      setSecuritySessions(nextSessions);
    } catch (caught) {
      setOverview(null);
      setSecuritySessions([]);
      setError(caught instanceof Error ? caught.message : "Profil impossible à charger.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);

  const revoke = async (sessionId: string) => {
    if (session === null) return;
    setRevokingSessionId(sessionId);
    setError(null);
    try {
      const result = await revokeSecuritySession(session, sessionId);
      if (result.current) await onLogout();
      else await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Session impossible à révoquer.");
    } finally {
      setRevokingSessionId(null);
    }
  };

  useEffect(() => {
    void load();
  }, [load]);

  if (session === null)
    return <ContentState message="Connectez-vous pour consulter votre profil." state="empty" />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Profil
      </Text>
      {connectionState !== "online" ? (
        <ContentState
          message="Le profil et le statut KYC nécessitent une connexion."
          state="empty"
        />
      ) : loading && overview === null ? (
        <ContentState message="Chargement du profil Mansa…" state="loading" />
      ) : error !== null && overview === null ? (
        <ContentState message={error} state="error" />
      ) : (
        <>
          {overview?.profile === null || overview?.profile === undefined ? (
            <ContentState
              message="Votre profil public Mansa n’est pas encore configuré."
              state="empty"
            />
          ) : (
            <GlassPanel accentColor={profileTheme.accent} style={styles.card}>
              <Text style={styles.label}>Identité Mansa</Text>
              <Text style={styles.heading}>
                {overview.profile.firstName} {overview.profile.lastName}
              </Text>
              <Text style={styles.body}>@{overview.profile.username}</Text>
              <Text selectable style={styles.reference}>
                {overview.profile.mansaIdentifier}
              </Text>
            </GlassPanel>
          )}
          <GlassPanel accentColor={profileTheme.accent} style={styles.card}>
            <Text style={styles.label}>Vérification KYC</Text>
            <Text style={styles.heading}>
              {overview?.kyc === null || overview?.kyc === undefined
                ? "Non démarré"
                : kycStatusLabel(overview.kyc.status)}
            </Text>
            {overview?.kyc === null || overview?.kyc === undefined ? null : (
              <>
                <Text style={styles.body}>Niveau actuel : {overview.kyc.level}</Text>
                <Text style={styles.body}>Niveau demandé : {overview.kyc.requestedLevel}</Text>
                <Text style={styles.body}>Pays : {overview.kyc.countryCode}</Text>
                {overview.kyc.expiresAt === null ? null : (
                  <Text style={styles.body}>
                    Échéance : {new Date(overview.kyc.expiresAt).toLocaleDateString()}
                  </Text>
                )}
              </>
            )}
          </GlassPanel>
          <ActionButton
            accessibilityHint="Recharge le profil et le statut KYC depuis Mansa"
            disabled={loading}
            onPress={() => void load()}
          >
            Actualiser
          </ActionButton>
          <GlassPanel accentColor={profileTheme.accent} style={styles.card}>
            <Text style={styles.label}>Appareils et sessions</Text>
            {securitySessions.length === 0 ? (
              <Text style={styles.body}>Aucune session active détectée.</Text>
            ) : (
              securitySessions.map((securitySession) => (
                <View key={securitySession.id} style={styles.sessionRow}>
                  <Text style={styles.heading}>
                    {securitySession.device.name ?? "Appareil Mansa"}
                    {securitySession.current ? " · Cet appareil" : ""}
                  </Text>
                  <Text style={styles.body}>
                    {securitySession.device.operatingSystem ?? "Système non communiqué"} · dernière
                    activité {new Date(securitySession.lastActivityAt).toLocaleString()}
                  </Text>
                  <ActionButton
                    accessibilityHint="Révoque cette session sur l’appareil concerné"
                    disabled={revokingSessionId !== null}
                    onPress={() => void revoke(securitySession.id)}
                    variant="secondary"
                  >
                    {revokingSessionId === securitySession.id ? "Révocation…" : "Révoquer"}
                  </ActionButton>
                </View>
              ))
            )}
          </GlassPanel>
          <ActionButton
            accessibilityHint="Ouvre les appareils, sessions et passkeys"
            onPress={onOpenSecurityCenter}
            variant="secondary"
          >
            Centre de sécurité
          </ActionButton>
          <ActionButton
            accessibilityHint="Ouvre le formulaire du profil public Mansa"
            onPress={() => {
              onOpenProfile(overview?.profile ?? null);
            }}
            variant="secondary"
          >
            {overview?.profile === null || overview?.profile === undefined
              ? "Créer mon profil"
              : "Modifier mon profil"}
          </ActionButton>
          <ActionButton
            accessibilityHint="Ouvre le suivi de vérification d’identité"
            onPress={() => {
              onOpenKyc(overview?.kyc ?? null);
            }}
            variant="secondary"
          >
            Gérer ma vérification
          </ActionButton>
          <ActionButton
            accessibilityHint="Vérifie un numéro de téléphone par code Mansa"
            onPress={onOpenContactVerification}
            variant="secondary"
          >
            Vérifier mon numéro
          </ActionButton>
          <ActionButton
            accessibilityHint="Ouvre les demandes adressées au support Mansa"
            onPress={onOpenSupport}
            variant="secondary"
          >
            Contacter le support
          </ActionButton>
        </>
      )}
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  label: { color: colors.textMuted, fontSize: typography.caption },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  reference: { color: colors.focus, fontSize: typography.caption },
  card: {
    gap: spacing.sm,
  },
  sessionRow: {
    borderTopColor: profileTheme.accent,
    borderTopWidth: 1,
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
});
