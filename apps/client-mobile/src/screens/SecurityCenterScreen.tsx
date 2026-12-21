import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";

import type { ClientRuntime } from "../api/client-session";
import {
  listSecuritySessions,
  revokeAllSecuritySessions,
  revokeSecuritySession,
  type ClientSecuritySession,
} from "../api/security-sessions";
import { listPasskeys, revokePasskey, type ClientPasskey } from "../api/passkeys";
import { getClientNotifications, type ClientNotification } from "../api/notifications";
import { clientSpaceThemes, colors, spacing, typography } from "../theme/tokens";

const securityTheme = clientSpaceThemes.home;

export function SecurityCenterScreen(
  runtime: ClientRuntime & { onBack: () => void; onLogout: () => Promise<void> },
) {
  const [sessions, setSessions] = useState<ClientSecuritySession[] | null>(null);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [passkeys, setPasskeys] = useState<ClientPasskey[] | null>(null);
  const [securityAlerts, setSecurityAlerts] = useState<ClientNotification[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const sequence = useRef(0);
  const mutationBusy = useRef(false);

  const load = useCallback(async () => {
    const ticket = ++sequence.current;
    setSessions(null);
    setPasskeys(null);
    setSecurityAlerts(null);
    if (runtime.session === null || runtime.connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      const [nextSessions, nextPasskeys, notifications] = await Promise.allSettled([
        listSecuritySessions(runtime.session),
        listPasskeys(runtime.session),
        getClientNotifications(runtime.session),
      ]);
      if (ticket !== sequence.current) return;
      if (nextSessions.status === "fulfilled") setSessions(nextSessions.value);
      if (nextPasskeys.status === "fulfilled") setPasskeys(nextPasskeys.value);
      if (notifications.status === "fulfilled" && Array.isArray(notifications.value))
        setSecurityAlerts(
          notifications.value.filter(({ category }) => category === "SECURITY").slice(0, 5),
        );
      if ([nextSessions, nextPasskeys, notifications].some(({ status }) => status === "rejected"))
        setError("Certaines données de sécurité sont indisponibles. Vous pouvez les actualiser.");
    } catch (cause: unknown) {
      if (ticket !== sequence.current) return;
      setError(cause instanceof Error ? cause.message : "Centre de sécurité impossible à charger.");
    } finally {
      if (ticket === sequence.current) setLoading(false);
    }
  }, [runtime.connectionState, runtime.session]);

  useEffect(() => {
    void load();
    return () => {
      sequence.current += 1;
    };
  }, [load]);

  const confirmSessionRevocation = (securitySession: ClientSecuritySession) => {
    const ticket = sequence.current;
    Alert.alert(
      securitySession.current ? "Déconnecter cet appareil ?" : "Révoquer cette session ?",
      securitySession.current
        ? "Cette action met fin à votre session actuelle."
        : "Cet appareil devra se reconnecter à MANSA.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Révoquer",
          style: "destructive",
          onPress: () => {
            if (
              runtime.session === null ||
              runtime.connectionState !== "online" ||
              ticket !== sequence.current ||
              mutationBusy.current
            )
              return;
            mutationBusy.current = true;
            setBusyId(securitySession.id);
            void revokeSecuritySession(runtime.session, securitySession.id)
              .then(async (result) => {
                if (ticket !== sequence.current) return;
                if (result.current) await runtime.onLogout();
                else await load();
              })
              .catch((cause: unknown) => {
                if (ticket !== sequence.current) return;
                setError(cause instanceof Error ? cause.message : "Session impossible à révoquer.");
              })
              .finally(() => {
                mutationBusy.current = false;
                setBusyId(null);
              });
          },
        },
      ],
    );
  };

  const confirmGlobalLogout = () => {
    const ticket = sequence.current;
    Alert.alert(
      "Déconnecter tous les appareils ?",
      "Toutes vos sessions MANSA, y compris celle-ci, seront immédiatement révoquées.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Tout déconnecter",
          style: "destructive",
          onPress: () => {
            if (
              runtime.session === null ||
              runtime.connectionState !== "online" ||
              ticket !== sequence.current ||
              mutationBusy.current
            )
              return;
            mutationBusy.current = true;
            setBusyId("all-sessions");
            void revokeAllSecuritySessions(runtime.session)
              .then(async () => {
                if (ticket === sequence.current) await runtime.onLogout();
              })
              .catch((cause: unknown) => {
                if (ticket !== sequence.current) return;
                setError(
                  cause instanceof Error
                    ? cause.message
                    : "Les appareils n’ont pas pu être déconnectés.",
                );
              })
              .finally(() => {
                mutationBusy.current = false;
                setBusyId(null);
              });
          },
        },
      ],
    );
  };

  const confirmPasskeyRevocation = (passkey: ClientPasskey) => {
    const ticket = sequence.current;
    Alert.alert(
      "Révoquer cette passkey ?",
      "Les sessions actives pourront perdre leur niveau d’authentification forte et une nouvelle vérification pourra être demandée.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Révoquer",
          style: "destructive",
          onPress: () => {
            if (
              runtime.session === null ||
              runtime.connectionState !== "online" ||
              ticket !== sequence.current ||
              mutationBusy.current
            )
              return;
            mutationBusy.current = true;
            setBusyId(passkey.id);
            void revokePasskey(
              runtime.session,
              passkey.id,
              "Révocation demandée depuis le centre de sécurité MANSA",
            )
              .then(async () => {
                if (ticket === sequence.current) await load();
              })
              .catch((cause: unknown) => {
                if (ticket !== sequence.current) return;
                setError(cause instanceof Error ? cause.message : "Passkey impossible à révoquer.");
              })
              .finally(() => {
                mutationBusy.current = false;
                setBusyId(null);
              });
          },
        },
      ],
    );
  };

  if (runtime.session === null) {
    return (
      <View style={styles.center}>
        <Text style={styles.body}>Connectez-vous pour consulter le centre de sécurité.</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <MotionPressable
          accessibilityHint="Revient au profil"
          accessibilityLabel="Retour"
          onPress={runtime.onBack}
          style={styles.backButton}
        >
          <Text style={styles.backText}>‹</Text>
        </MotionPressable>
        <View style={styles.headerTextWrap}>
          <Text accessibilityRole="header" style={styles.title}>
            Centre de sécurité
          </Text>
          <Text style={styles.subtitle}>Appareils, sessions et passkeys MANSA</Text>
        </View>
      </View>

      {runtime.connectionState !== "online" ? (
        <GlassPanel accentColor={securityTheme.accent}>
          <Text style={styles.heading}>Connexion requise</Text>
          <Text style={styles.body}>
            Les données de sécurité ne sont pas affichées depuis un cache local.
          </Text>
        </GlassPanel>
      ) : loading ? (
        <>
          <View style={styles.skeleton} />
          <View style={styles.skeleton} />
        </>
      ) : (
        <>
          {error ? (
            <GlassPanel accentColor={securityTheme.accent}>
              <Text style={styles.error}>{error}</Text>
              <MotionPressable
                accessibilityLabel="Réessayer le chargement du centre de sécurité"
                disabled={busyId !== null}
                onPress={() => void load()}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryText}>Réessayer</Text>
              </MotionPressable>
            </GlassPanel>
          ) : null}

          <GlassPanel accentColor={securityTheme.accent} style={styles.panel}>
            <MotionPressable
              accessibilityRole="button"
              accessibilityState={{ expanded: sessionsOpen }}
              onPress={() => setSessionsOpen((open) => !open)}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryText}>
                {sessionsOpen ? "Masquer les appareils" : "Appareils et sessions"}
              </Text>
            </MotionPressable>
            {sessionsOpen ? (
              <>
                <Text style={styles.body}>
                  Révoquez immédiatement un appareil que vous ne reconnaissez plus.
                </Text>
                {sessions === null ? (
                  <Text style={styles.body}>Impossible de vérifier les sessions actives.</Text>
                ) : sessions.length === 0 ? (
                  <Text style={styles.body}>Aucune session active détectée.</Text>
                ) : (
                  sessions.map((securitySession) => (
                    <View key={securitySession.id} style={styles.item}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.itemTitle}>
                          {securitySession.device.name ?? "Appareil MANSA"}
                        </Text>
                        {securitySession.current ? (
                          <Text style={styles.badge}>Cet appareil</Text>
                        ) : null}
                      </View>
                      <Text style={styles.body}>
                        {securitySession.device.operatingSystem ?? "Système non communiqué"}
                      </Text>
                      {securitySession.device.applicationVersion ? (
                        <Text style={styles.caption}>
                          Version MANSA : {securitySession.device.applicationVersion}
                        </Text>
                      ) : null}
                      <Text style={styles.caption}>
                        Dernière activité :{" "}
                        {new Date(securitySession.lastActivityAt).toLocaleString()}
                      </Text>
                      <Text style={styles.caption}>
                        Expiration session : {new Date(securitySession.expiresAt).toLocaleString()}
                      </Text>
                      <MotionPressable
                        accessibilityLabel={`Révoquer la session ${securitySession.device.name ?? "Appareil MANSA"}`}
                        disabled={busyId !== null}
                        onPress={() => {
                          confirmSessionRevocation(securitySession);
                        }}
                        style={styles.dangerButton}
                      >
                        <Text style={styles.dangerText}>
                          {busyId === securitySession.id ? "Révocation…" : "Révoquer la session"}
                        </Text>
                      </MotionPressable>
                    </View>
                  ))
                )}
                {sessions !== null && sessions.length > 0 ? (
                  <MotionPressable
                    accessibilityLabel="Déconnecter tous les appareils"
                    disabled={busyId !== null}
                    onPress={confirmGlobalLogout}
                    style={styles.dangerFilledButton}
                  >
                    <Text style={styles.dangerFilledText}>
                      {busyId === "all-sessions"
                        ? "Déconnexion de tous les appareils…"
                        : "Déconnecter tous les appareils"}
                    </Text>
                  </MotionPressable>
                ) : null}
              </>
            ) : null}
          </GlassPanel>

          <GlassPanel accentColor={securityTheme.accent} style={styles.panel}>
            <Text style={styles.heading}>Alertes de sécurité récentes</Text>
            {securityAlerts === null ? (
              <Text style={styles.body}>Impossible de vérifier les alertes récentes.</Text>
            ) : securityAlerts.length === 0 ? (
              <Text style={styles.body}>Aucune alerte de sécurité récente.</Text>
            ) : (
              securityAlerts.map((notification) => (
                <View key={notification.id} style={styles.item}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.itemTitle}>{notification.title}</Text>
                    {notification.readAt === null ? (
                      <Text style={styles.badge}>Nouvelle</Text>
                    ) : null}
                  </View>
                  <Text style={styles.body}>{notification.body}</Text>
                  <Text style={styles.caption}>
                    {new Date(notification.createdAt).toLocaleString()}
                  </Text>
                </View>
              ))
            )}
          </GlassPanel>

          <GlassPanel accentColor={securityTheme.accent} style={styles.panel}>
            <Text style={styles.heading}>Passkeys</Text>
            <Text style={styles.body}>
              Les passkeys utilisent WebAuthn côté serveur. L’ajout d’une nouvelle passkey ne sera
              proposé dans l’app que lorsque le pont natif compatible sera raccordé et vérifié.
            </Text>
            {passkeys === null ? (
              <Text style={styles.body}>Impossible de vérifier les passkeys actives.</Text>
            ) : passkeys.length === 0 ? (
              <Text style={styles.body}>Aucune passkey active.</Text>
            ) : (
              passkeys.map((passkey) => (
                <View key={passkey.id} style={styles.item}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.itemTitle}>{passkey.name ?? "Passkey MANSA"}</Text>
                    <Text style={styles.badge}>{passkey.backedUp ? "Sauvegardée" : "Locale"}</Text>
                  </View>
                  <Text style={styles.body}>Type : {passkey.deviceType}</Text>
                  <Text style={styles.caption}>
                    Créée : {new Date(passkey.createdAt).toLocaleString()}
                  </Text>
                  <Text style={styles.caption}>
                    Dernière utilisation :{" "}
                    {passkey.lastUsedAt ? new Date(passkey.lastUsedAt).toLocaleString() : "Jamais"}
                  </Text>
                  <MotionPressable
                    accessibilityLabel={`Révoquer ${passkey.name ?? "Passkey MANSA"}`}
                    disabled={busyId !== null}
                    onPress={() => {
                      confirmPasskeyRevocation(passkey);
                    }}
                    style={styles.dangerButton}
                  >
                    <Text style={styles.dangerText}>
                      {busyId === passkey.id ? "Révocation…" : "Révoquer la passkey"}
                    </Text>
                  </MotionPressable>
                </View>
              ))
            )}
          </GlassPanel>

          <GlassPanel accentColor={securityTheme.accent} style={styles.panel}>
            <Text style={styles.heading}>Protection de l’application</Text>
            <Text style={styles.body}>
              L’application se verrouille au retour d’arrière-plan et demande la biométrie native de
              l’appareil. L’ajout de passkey et la protection anti-capture restent désactivés tant
              que leurs ponts natifs ne sont pas raccordés et vérifiés.
            </Text>
          </GlassPanel>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.xxl },
  center: { alignItems: "center", flex: 1, justifyContent: "center", padding: spacing.lg },
  headerRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  headerTextWrap: { flex: 1 },
  backButton: {
    alignItems: "center",
    backgroundColor: securityTheme.glow,
    borderColor: securityTheme.accent,
    borderWidth: 1,
    borderRadius: 22,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  backText: { color: colors.text, fontSize: 30, lineHeight: 32 },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: typography.caption },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 23 },
  caption: { color: colors.textMuted, fontSize: typography.caption },
  error: { color: colors.danger, fontSize: typography.body },
  panel: { gap: spacing.md },
  item: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    gap: spacing.xs,
    paddingTop: spacing.md,
  },
  rowBetween: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  itemTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  badge: { color: securityTheme.accent, fontSize: typography.caption, fontWeight: "800" },
  dangerButton: {
    alignItems: "center",
    borderColor: colors.danger,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: spacing.xs,
    minHeight: 44,
  },
  dangerText: { color: colors.danger, fontWeight: "800" },
  dangerFilledButton: {
    alignItems: "center",
    backgroundColor: colors.danger,
    borderRadius: 18,
    justifyContent: "center",
    marginTop: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  dangerFilledText: { color: colors.text, fontWeight: "800" },
  secondaryButton: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: spacing.sm,
    minHeight: 44,
  },
  secondaryText: { color: colors.text, fontWeight: "800" },
  skeleton: { backgroundColor: securityTheme.glow, borderRadius: 22, height: 180 },
});
