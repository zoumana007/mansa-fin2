import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import {
  getClientNotificationPreferences,
  type ClientNotificationPreference,
  updateClientNotificationPreference,
} from "../api/notification-preferences";
import { notificationCategoryLabel } from "../api/notifications";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import { createDocumentRequestGate } from "../utils/document-request-gate";

const labels = { EMAIL: "E-mail", PUSH: "Push", SMS: "SMS" } as const;

type PreferencesProps = ClientRuntime & { onBack: () => void };

export function NotificationPreferencesScreen(props: PreferencesProps) {
  return (
    <NotificationPreferencesContent
      key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function NotificationPreferencesContent({ connectionState, onBack, session }: PreferencesProps) {
  const [items, setItems] = useState<ClientNotificationPreference[] | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requests] = useState(createDocumentRequestGate);
  const active = useRef<symbol | null>(null);
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online" || active.current !== null) return;
    const operation = Symbol();
    active.current = operation;
    const current = requests.begin("preferences");
    setItems(null);
    setUpdating(null);
    setError(null);
    try {
      const loaded = await getClientNotificationPreferences(session);
      if (current()) setItems(loaded);
    } catch (caught) {
      if (current())
        setError(caught instanceof Error ? caught.message : "Préférences indisponibles.");
    } finally {
      if (active.current === operation) active.current = null;
    }
  }, [connectionState, requests, session]);
  useEffect(() => {
    void load();
    return () => {
      requests.invalidate();
      active.current = null;
    };
  }, [load, requests]);
  const groups = useMemo(() => {
    const result = new Map<string, ClientNotificationPreference[]>();
    for (const item of items ?? [])
      result.set(item.category, [...(result.get(item.category) ?? []), item]);
    return [...result.entries()];
  }, [items]);
  const toggle = async (item: ClientNotificationPreference) => {
    if (
      session === null ||
      connectionState !== "online" ||
      item.mandatory ||
      active.current !== null ||
      error !== null
    )
      return;
    const operation = Symbol();
    active.current = operation;
    const current = requests.begin("preferences");
    const key = `${item.category}:${item.channel}`;
    setUpdating(key);
    setError(null);
    try {
      const saved = await updateClientNotificationPreference(session, {
        category: item.category,
        channel: item.channel,
        enabled: !item.enabled,
      });
      if (!current()) return;
      setItems(
        (items) =>
          items?.map((candidate) =>
            candidate.category === saved.category && candidate.channel === saved.channel
              ? saved
              : candidate,
          ) ?? null,
      );
    } catch {
      if (current()) {
        setItems(null);
        setError(
          "Impossible de confirmer la modification. Actualisez les préférences avant de réessayer.",
        );
      }
    } finally {
      if (active.current === operation) {
        active.current = null;
        if (current()) setUpdating(null);
      }
    }
  };
  if (session === null || connectionState !== "online")
    return <ContentState message="Connectez-vous pour régler vos notifications." state="empty" />;
  if (items === null && error === null)
    return <ContentState message="Chargement des préférences…" state="loading" />;
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Préférences de notification
      </Text>
      <Text style={styles.intro}>
        Choisissez les canaux autorisés. Les alertes de sécurité, de transaction et de conformité
        restent toujours actives.
      </Text>
      <ActionButton
        accessibilityHint="Retourne au centre de notifications"
        onPress={onBack}
        variant="secondary"
      >
        Retour
      </ActionButton>
      {error === null ? null : (
        <>
          <ContentState message={error} state="error" />
          <ActionButton
            accessibilityHint="Recharge les réglages enregistrés auprès de Mansa"
            onPress={() => void load()}
            variant="secondary"
          >
            Actualiser les préférences
          </ActionButton>
        </>
      )}
      {groups.map(([category, preferences]) => (
        <GlassPanel accentColor={clientSpaceThemes.home.accent} key={category} style={styles.group}>
          <Text style={styles.category}>{notificationCategoryLabel(category)}</Text>
          {preferences.map((item) => {
            const key = `${item.category}:${item.channel}`;
            return (
              <MotionPressable
                accessibilityLabel={`${labels[item.channel]} ${item.enabled ? "activé" : "désactivé"}`}
                accessibilityRole="switch"
                accessibilityState={{
                  checked: item.enabled,
                  disabled: item.mandatory || updating !== null,
                }}
                disabled={item.mandatory || updating !== null}
                key={key}
                onPress={() => void toggle(item)}
                style={[
                  styles.row,
                  item.enabled && styles.rowEnabled,
                  item.mandatory && styles.rowLocked,
                ]}
              >
                <View>
                  <Text style={styles.channel}>{labels[item.channel]}</Text>
                  <Text style={styles.detail}>
                    {item.mandatory
                      ? "Essentiel — toujours activé"
                      : item.enabled
                        ? "Activé"
                        : "Désactivé"}
                  </Text>
                </View>
                <Text style={styles.state}>{item.enabled ? "●" : "○"}</Text>
              </MotionPressable>
            );
          })}
        </GlassPanel>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.md, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  intro: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  group: { gap: spacing.sm },
  category: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  row: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: spacing.md,
  },
  rowEnabled: { borderColor: clientSpaceThemes.home.accent },
  rowLocked: { opacity: 0.7 },
  channel: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  detail: { color: colors.textMuted, fontSize: typography.caption, marginTop: 2 },
  state: { color: clientSpaceThemes.home.accent, fontSize: 22 },
});
