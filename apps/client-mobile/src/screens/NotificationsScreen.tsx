import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import {
  archiveClientNotification,
  getClientNotificationPage,
  markAllClientNotificationsRead,
  markClientNotificationRead,
  notificationCategoryLabel,
  notificationPriorityLabel,
  notificationStatusLabel,
} from "../api/notifications";
import type { ClientNotification } from "../api/notifications";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

type StatusFilter = "ALL" | "UNREAD" | "READ";
const notificationTheme = clientSpaceThemes.home;

export function NotificationsScreen({
  connectionState,
  onBack,
  onOpenPreferences,
  session,
}: ClientRuntime & { onBack: () => void; onOpenPreferences: () => void }) {
  const [notifications, setNotifications] = useState<ClientNotification[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      const page = await getClientNotificationPage(session);
      setNotifications(page.items);
      setNextCursor(page.nextCursor);
    } catch (caught) {
      setNotifications(null);
      setNextCursor(null);
      setError(caught instanceof Error ? caught.message : "Notifications impossibles à charger.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);

  const loadMore = async () => {
    if (session === null || nextCursor === null || loading) return;
    setLoading(true);
    setError(null);
    try {
      const page = await getClientNotificationPage(session, { cursor: nextCursor });
      setNotifications((current) => [...(current ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Notifications impossibles à charger.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [load]);

  const unreadCount = notifications?.filter(({ status }) => status === "CREATED").length ?? 0;
  const categories = useMemo(
    () => [...new Set((notifications ?? []).map(({ category }) => category))],
    [notifications],
  );
  const priorities = useMemo(
    () => [...new Set((notifications ?? []).map(({ priority }) => priority))],
    [notifications],
  );
  const filtered = (notifications ?? []).filter((notification) => {
    const statusMatches =
      statusFilter === "ALL" ||
      (statusFilter === "UNREAD" && notification.status === "CREATED") ||
      (statusFilter === "READ" && notification.status === "READ");
    const query = searchQuery.trim().toLocaleLowerCase("fr-FR");
    const searchMatches =
      query.length === 0 ||
      [notification.title, notification.body, notification.type, notification.publicReference]
        .join(" ")
        .toLocaleLowerCase("fr-FR")
        .includes(query);
    return (
      statusMatches &&
      (categoryFilter === "ALL" || notification.category === categoryFilter) &&
      (priorityFilter === "ALL" || notification.priority === priorityFilter) &&
      searchMatches
    );
  });

  const markRead = async (notification: ClientNotification) => {
    if (session === null || notification.status !== "CREATED") return;
    setLoading(true);
    setError(null);
    try {
      const updated = await markClientNotificationRead(session, notification.id);
      setNotifications(
        (current) =>
          current?.map((candidate) => (candidate.id === updated.id ? updated : candidate)) ?? null,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Lecture impossible à enregistrer.");
    } finally {
      setLoading(false);
    }
  };

  const markAllRead = async () => {
    if (session === null || unreadCount === 0) return;
    setLoading(true);
    setError(null);
    try {
      await markAllClientNotificationsRead(session);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Lecture impossible à enregistrer.");
      setLoading(false);
    }
  };
  const archive = async (notification: ClientNotification) => {
    if (session === null) return;
    setLoading(true);
    setError(null);
    try {
      await archiveClientNotification(session, notification.id);
      setNotifications(
        (current) => current?.filter((candidate) => candidate.id !== notification.id) ?? null,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Archivage impossible.");
    } finally {
      setLoading(false);
    }
  };

  if (session === null)
    return (
      <ContentState message="Connectez-vous pour consulter vos notifications." state="empty" />
    );
  if (connectionState !== "online")
    return <ContentState message="Les notifications nécessitent une connexion." state="empty" />;
  if (loading && notifications === null)
    return <ContentState message="Chargement des notifications Mansa…" state="loading" />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Notifications
      </Text>
      <Text accessibilityLiveRegion="polite" style={styles.counter}>
        {unreadCount} non lue{unreadCount === 1 ? "" : "s"}
      </Text>
      <View style={styles.actions}>
        <ActionButton accessibilityHint="Retourne à l’accueil" onPress={onBack} variant="secondary">
          Retour
        </ActionButton>
        <ActionButton
          accessibilityHint="Ouvre les préférences de notification"
          onPress={onOpenPreferences}
          variant="secondary"
        >
          Préférences
        </ActionButton>
        <ActionButton
          accessibilityHint="Marque toutes les notifications non lues comme lues"
          disabled={loading || unreadCount === 0}
          onPress={() => void markAllRead()}
        >
          Tout marquer comme lu
        </ActionButton>
      </View>
      <TextInput
        accessibilityLabel="Rechercher dans les notifications"
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={setSearchQuery}
        placeholder="Rechercher une notification"
        placeholderTextColor={colors.textMuted}
        style={styles.searchInput}
        value={searchQuery}
      />
      <Text style={styles.filterTitle}>Statut</Text>
      <View style={styles.filters}>
        {(["ALL", "UNREAD", "READ"] as const).map((filter) => (
          <FilterButton
            active={statusFilter === filter}
            key={filter}
            label={{ ALL: "Toutes", READ: "Lues", UNREAD: "Non lues" }[filter]}
            onPress={() => {
              setStatusFilter(filter);
            }}
          />
        ))}
      </View>
      {categories.length === 0 ? null : (
        <>
          <Text style={styles.filterTitle}>Catégorie</Text>
          <View style={styles.filters}>
            <FilterButton
              active={categoryFilter === "ALL"}
              label="Toutes"
              onPress={() => {
                setCategoryFilter("ALL");
              }}
            />
            {categories.map((category) => (
              <FilterButton
                active={categoryFilter === category}
                key={category}
                label={notificationCategoryLabel(category)}
                onPress={() => {
                  setCategoryFilter(category);
                }}
              />
            ))}
          </View>
        </>
      )}
      {priorities.length === 0 ? null : (
        <>
          <Text style={styles.filterTitle}>Priorité</Text>
          <View style={styles.filters}>
            <FilterButton
              active={priorityFilter === "ALL"}
              label="Toutes"
              onPress={() => {
                setPriorityFilter("ALL");
              }}
            />
            {priorities.map((priority) => (
              <FilterButton
                active={priorityFilter === priority}
                key={priority}
                label={notificationPriorityLabel(priority)}
                onPress={() => {
                  setPriorityFilter(priority);
                }}
              />
            ))}
          </View>
        </>
      )}
      {error === null ? null : <ContentState message={error} state="error" />}
      {filtered.length === 0 ? (
        <ContentState message="Aucune notification pour ces filtres." state="empty" />
      ) : (
        filtered.map((notification) => (
          <GlassPanel
            accentColor={
              notification.status === "CREATED" ? notificationTheme.accent : colors.border
            }
            key={notification.id}
            style={[styles.card, notification.status === "CREATED" && styles.unreadCard]}
          >
            <View style={styles.cardContent}>
              <View style={styles.cardHeader}>
                <Text style={styles.category}>
                  {notificationCategoryLabel(notification.category)}
                </Text>
                <Text style={styles.priority}>
                  Priorité {notificationPriorityLabel(notification.priority).toLowerCase()}
                </Text>
              </View>
              <Text style={styles.heading}>{notification.title}</Text>
              <Text style={styles.body}>{notification.body}</Text>
              <Text style={styles.date}>{new Date(notification.createdAt).toLocaleString()}</Text>
              <Text style={styles.date}>
                Statut : {notificationStatusLabel(notification.status)}
              </Text>
              {notification.status === "CREATED" ? (
                <ActionButton
                  accessibilityHint={`Marque la notification ${notification.title} comme lue`}
                  disabled={loading}
                  onPress={() => void markRead(notification)}
                  variant="secondary"
                >
                  Marquer comme lue
                </ActionButton>
              ) : null}
              <ActionButton
                accessibilityHint={`Archive la notification ${notification.title}`}
                disabled={loading}
                onPress={() => void archive(notification)}
                variant="secondary"
              >
                Archiver
              </ActionButton>
            </View>
          </GlassPanel>
        ))
      )}
      <ActionButton
        accessibilityHint="Recharge les notifications depuis Mansa"
        disabled={loading}
        onPress={() => void load()}
        variant="secondary"
      >
        Actualiser
      </ActionButton>
      {nextCursor === null ? null : (
        <ActionButton
          accessibilityHint="Charge les notifications plus anciennes"
          disabled={loading}
          onPress={() => void loadMore()}
          variant="secondary"
        >
          Afficher plus
        </ActionButton>
      )}
    </ScrollView>
  );
}

function FilterButton({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <MotionPressable
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.filter, active && styles.activeFilter]}
    >
      <Text style={[styles.filterText, active && styles.activeFilterText]}>{label}</Text>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.md, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  counter: { color: notificationTheme.accent, fontSize: typography.body, fontWeight: "800" },
  actions: { gap: spacing.sm },
  searchInput: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  filterTitle: { color: colors.text, fontSize: typography.caption, fontWeight: "700" },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  filter: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  activeFilter: {
    backgroundColor: notificationTheme.glow,
    borderColor: notificationTheme.accent,
  },
  filterText: { color: colors.textMuted, fontSize: typography.caption },
  activeFilterText: { color: notificationTheme.accent, fontWeight: "800" },
  card: {
    gap: spacing.sm,
  },
  cardContent: { gap: spacing.sm },
  unreadCard: { backgroundColor: notificationTheme.glow },
  cardHeader: { flexDirection: "row", gap: spacing.sm, justifyContent: "space-between" },
  category: { color: notificationTheme.accent, fontSize: typography.caption, fontWeight: "800" },
  priority: { color: colors.textMuted, fontSize: typography.caption },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  body: { color: colors.text, fontSize: typography.body, lineHeight: 22 },
  date: { color: colors.textMuted, fontSize: typography.caption },
});
