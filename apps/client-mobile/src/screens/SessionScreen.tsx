import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassIdentityBubble, GlassPanel, MotionPressable } from "@mansa/mobile-ui";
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
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { ClientMotionSettings } from "../components/ClientMotionSettings";

const profileTheme = clientSpaceThemes.home;

export function SessionScreen({
  connectionState,
  onOpenKyc,
  onOpenProfile,
  onOpenSupport,
  onOpenContactVerification,
  onOpenSecurityCenter,
  onOpenPrivacy,
  onOpenDocuments,
  onOpenAddresses,
  onOpenBillingProfile,
  onOpenNotificationPreferences,
  onOpenHomeAppearance,
  onLogout,
  session,
}: ClientRuntime & {
  onOpenKyc: (status: ClientProfileOverview["kyc"]) => void;
  onOpenProfile: (profile: ClientProfileOverview["profile"]) => void;
  onOpenSupport: () => void;
  onOpenContactVerification: () => void;
  onOpenSecurityCenter: () => void;
  onOpenPrivacy: () => void;
  onOpenDocuments: () => void;
  onOpenAddresses: () => void;
  onOpenBillingProfile: () => void;
  onOpenNotificationPreferences: () => void;
  onOpenHomeAppearance: () => void;
  onLogout: () => Promise<void>;
}) {
  const [overview, setOverview] = useState<ClientProfileOverview | null>(null);
  const [motionSettingsOpen, setMotionSettingsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [securitySessions, setSecuritySessions] = useState<ClientSecuritySession[]>([]);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      const [profileResult, sessionsResult] = await Promise.allSettled([
        getClientProfileOverview(session),
        listSecuritySessions(session),
      ]);
      if (profileResult.status === "rejected") throw profileResult.reason;
      setOverview(profileResult.value);
      setSecuritySessions(sessionsResult.status === "fulfilled" ? sessionsResult.value : []);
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
            <GlassPanel accentColor={profileTheme.accent} style={styles.identityCard}>
              <View style={styles.identityBubble}>
                <GlassIdentityBubble
                  initials={`${overview.profile.firstName.slice(0, 1)}${overview.profile.lastName.slice(
                    0,
                    1,
                  )}`.toLocaleUpperCase("fr-FR")}
                />
              </View>
              <View style={styles.identityCopy}>
                <Text style={styles.label}>COMPTE MANSA</Text>
                <Text style={styles.heading}>
                  {overview.profile.firstName} {overview.profile.lastName}
                </Text>
                <Text style={styles.body}>@{overview.profile.username}</Text>
                <Text selectable style={styles.reference}>
                  {overview.profile.mansaIdentifier}
                </Text>
              </View>
              <View style={styles.identityState}>
                <MansaIcon color={profileTheme.accent} name="shield" size={16} />
                <Text style={styles.identityStateText}>
                  {overview.kyc === null ? "À vérifier" : kycStatusLabel(overview.kyc.status)}
                </Text>
              </View>
            </GlassPanel>
          )}
          <View style={styles.quickActions}>
            <ProfileAction
              icon="profile"
              label="Mes informations"
              onPress={() => {
                onOpenProfile(overview?.profile ?? null);
              }}
            />
            <ProfileAction icon="shield" label="Sécurité" onPress={onOpenSecurityCenter} />
            <ProfileAction
              icon="calendar"
              label="Vérification"
              onPress={() => {
                onOpenKyc(overview?.kyc ?? null);
              }}
            />
          </View>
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
          {error === null ? null : <ContentState message={error} state="error" />}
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
          <Text style={styles.sectionTitle}>Mon compte</Text>
          <GlassPanel accentColor={profileTheme.accent} style={styles.accountPanel}>
            <ProfileRow
              icon="profile"
              label={
                overview?.profile === null || overview?.profile === undefined
                  ? "Créer mon profil public"
                  : "Informations personnelles"
              }
              detail="Nom, identifiant et paramètres du profil"
              onPress={() => {
                onOpenProfile(overview?.profile ?? null);
              }}
            />
            <ProfileRow
              icon="shield"
              label="Numéro et connexion"
              detail="Vérifier ou modifier votre numéro Mansa"
              onPress={onOpenContactVerification}
            />
            <ProfileRow
              icon="calendar"
              label="Identité et documents"
              detail="Niveau KYC, pièces et vérification"
              onPress={() => {
                onOpenKyc(overview?.kyc ?? null);
              }}
            />
            <ProfileRow
              icon="ticket"
              label="Mes relevés et documents"
              detail="Relevés, reçus et documents financiers émis"
              onPress={onOpenDocuments}
            />
            <ProfileRow
              icon="ticket"
              label="Coordonnées de facturation"
              detail="Nom, adresse et informations utilisées pour les prochaines factures"
              onPress={onOpenBillingProfile}
            />
            <ProfileRow
              icon="services"
              label="Adresses et livraison"
              detail="Adresses enregistrées et adresse de livraison"
              onPress={onOpenAddresses}
            />
            <ProfileRow
              icon="services"
              label="Confidentialité et données"
              detail="Demandes, téléchargement et contrôle de vos données"
              onPress={onOpenPrivacy}
            />
            <ProfileRow
              icon="activity"
              label="Notifications et communications"
              detail="Choisir les alertes et canaux que vous souhaitez recevoir"
              onPress={onOpenNotificationPreferences}
            />
            <ProfileRow
              icon="home"
              label="Apparence de l’accueil"
              detail="Changer l’ambiance ou le fond photo"
              onPress={onOpenHomeAppearance}
            />
          </GlassPanel>
          <Text style={styles.sectionTitle}>Aide et accès</Text>
          <GlassPanel accentColor={profileTheme.accent} style={styles.accountPanel}>
            <ProfileRow
              icon="ticket"
              label="Contacter le support"
              detail="Suivre une demande ou obtenir de l’aide"
              onPress={onOpenSupport}
            />
            <ProfileRow
              icon="shield"
              label="Sécurité de mon compte"
              detail="Appareils, sessions et alertes de sécurité"
              onPress={onOpenSecurityCenter}
            />
          </GlassPanel>
        </>
      )}
      <Text style={styles.sectionTitle}>Sur cet appareil</Text>
      <GlassPanel accentColor={profileTheme.accent} style={styles.accountPanel}>
        <ProfileRow
          icon="activity"
          label="Animations, vibrations et sons"
          detail="Choisir l’intensité et le retour tactile"
          onPress={() => {
            setMotionSettingsOpen(true);
          }}
        />
      </GlassPanel>
      <Text style={styles.body}>
        Votre session est protégée sur cet appareil et peut être révoquée à tout moment.
      </Text>
      {motionSettingsOpen ? (
        <ClientMotionSettings
          onClose={() => {
            setMotionSettingsOpen(false);
          }}
        />
      ) : null}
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

function ProfileAction({
  icon,
  label,
  onPress,
}: {
  icon: MansaIconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <MotionPressable accessibilityLabel={label} onPress={onPress} style={styles.quickAction}>
      <MansaIcon color={profileTheme.accent} name={icon} size={20} />
      <Text style={styles.quickActionText}>{label}</Text>
    </MotionPressable>
  );
}

function ProfileRow({
  detail,
  icon,
  label,
  onPress,
}: {
  detail: string;
  icon: MansaIconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <MotionPressable
      accessibilityHint={detail}
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.profileRow}
    >
      <View style={styles.rowIcon}>
        <MansaIcon color={profileTheme.accent} name={icon} size={19} />
      </View>
      <View style={styles.rowCopy}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </View>
      <MansaIcon color={colors.textMuted} name="chevronRight" size={18} />
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  label: { color: colors.textMuted, fontSize: typography.caption },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  reference: { color: colors.focus, fontSize: typography.caption },
  sectionTitle: {
    color: colors.text,
    fontSize: typography.heading,
    fontWeight: "800",
    marginTop: spacing.xs,
  },
  identityCard: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  identityBubble: { transform: [{ scale: 1.32 }] },
  identityCopy: { flex: 1, gap: 2 },
  identityState: {
    alignItems: "center",
    backgroundColor: profileTheme.glow,
    borderColor: "rgba(244, 248, 245, 0.16)",
    borderRadius: 99,
    borderWidth: 1,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  identityStateText: { color: colors.text, fontSize: 11, fontWeight: "800" },
  quickActions: { flexDirection: "row", gap: spacing.sm },
  quickAction: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    gap: spacing.xs,
    minHeight: 74,
    justifyContent: "center",
    padding: spacing.sm,
  },
  quickActionText: { color: colors.text, fontSize: 11, fontWeight: "700", textAlign: "center" },
  accountPanel: { gap: spacing.xs, padding: spacing.xs },
  profileRow: {
    alignItems: "center",
    borderBottomColor: "rgba(244, 248, 245, 0.1)",
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 72,
    padding: spacing.md,
  },
  rowIcon: {
    alignItems: "center",
    backgroundColor: profileTheme.glow,
    borderRadius: 16,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  rowCopy: { flex: 1, gap: 2 },
  rowLabel: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  rowDetail: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 17 },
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
