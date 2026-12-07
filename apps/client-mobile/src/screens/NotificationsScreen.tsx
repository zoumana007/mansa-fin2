import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  paymentRequestNotificationReference,
} from "../api/notifications";
import type { ClientNotification } from "../api/notifications";
import { expenseNotificationReference } from "../api/expense-activity";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import { createDocumentRequestGate } from "../utils/document-request-gate";

type StatusFilter = "ALL" | "UNREAD" | "READ";
const notificationTheme = clientSpaceThemes.home;

type NotificationsProps = ClientRuntime & {
  onBack: () => void;
  onOpenPreferences: () => void;
  onOpenExpenseActivity: (reference: string) => void;
  onOpenPaymentRequest: (reference: string) => void;
};

export function NotificationsScreen(props: NotificationsProps) {
  return (
    <NotificationsContent
      key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function NotificationsContent({
  connectionState,
  onBack,
  onOpenPreferences,
  onOpenExpenseActivity,
  onOpenPaymentRequest,
  session,
}: NotificationsProps) {
  const [notifications, setNotifications] = useState<ClientNotification[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requests] = useState(createDocumentRequestGate);
  const active = useRef<symbol | null>(null);

  const run = useCallback(
    async (task: (current: () => boolean) => Promise<void>) => {
      if (session === null || connectionState !== "online" || active.current !== null) return;
      const operation = Symbol();
      active.current = operation;
      const current = requests.begin("notifications");
      setLoading(true);
      setError(null);
      try {
        await task(current);
      } catch (caught) {
        if (current())
          setError(
            caught instanceof Error ? caught.message : "Notifications impossibles à charger.",
          );
      } finally {
        if (active.current === operation) {
          active.current = null;
          if (current()) setLoading(false);
        }
      }
    },
    [connectionState, requests, session],
  );

  const load = useCallback(async () => {
    if (session === null) return;
    await run(async (current) => {
      const page = await getClientNotificationPage(session);
      if (!current()) return;
      setNotifications(page.items);
      setNextCursor(page.nextCursor);
    });
  }, [run, session]);

  const loadMore = async () => {
    if (session === null || nextCursor === null) return;
    await run(async (current) => {
      const page = await getClientNotificationPage(session, { cursor: nextCursor });
      if (!current()) return;
      if (page.nextCursor === nextCursor)
        throw new Error("La suite des notifications est indisponible.");
      setNotifications((items) => [
        ...new Map([...(items ?? []), ...page.items].map((item) => [item.id, item])).values(),
      ]);
      setNextCursor(page.nextCursor);
    });
  };

  useEffect(() => {
    void load();
    return () => {
      requests.invalidate();
      active.current = null;
    };
  }, [load, requests]);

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
    await run(async (current) => {
      const updated = await markClientNotificationRead(session, notification.id);
      if (!current()) return;
      if (updated.id !== notification.id)
        throw new Error("La notification retournée est incorrecte.");
      setNotifications(
        (current) =>
          current?.map((candidate) => (candidate.id === updated.id ? updated : candidate)) ?? null,
      );
    });
  };

  const markAllRead = async () => {
    if (session === null || unreadCount === 0) return;
    await run(async (current) => {
      await markAllClientNotificationsRead(session);
      if (!current()) return;
      const page = await getClientNotificationPage(session);
      if (!current()) return;
      setNotifications(page.items);
      setNextCursor(page.nextCursor);
    });
  };
  const archive = async (notification: ClientNotification) => {
    if (session === null) return;
    await run(async (current) => {
      await archiveClientNotification(session, notification.id);
      if (!current()) return;
      setNotifications(
        (items) => items?.filter((candidate) => candidate.id !== notification.id) ?? null,
      );
      // The API rejects cursors whose notification has since been archived.
      if (nextCursor === notification.id) {
        setNextCursor(null);
        const page = await getClientNotificationPage(session);
        if (!current()) return;
        setNotifications(page.items);
        setNextCursor(page.nextCursor);
      }
    });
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
        filtered.map((notification) => {
          const expenseReference = expenseNotificationReference(notification);
          const requestReference = paymentRequestNotificationReference(notification);
          return (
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
                {expenseReference === null ? null : (
                  <ActionButton
                    accessibilityHint="Ouvre le suivi de cette dépense sans lancer de paiement"
                    variant="secondary"
                    onPress={() => {
                      void markRead(notification);
                      onOpenExpenseActivity(expenseReference);
                    }}
                  >
                    Voir dans Activité
                  </ActionButton>
                )}
                {requestReference === null ? null : (
                  <ActionButton
                    variant="secondary"
                    accessibilityHint="Consulte uniquement cette demande, sans déclencher de paiement"
                    onPress={() => {
                      void markRead(notification);
                      onOpenPaymentRequest(requestReference);
                    }}
                  >
                    Voir la demande
                  </ActionButton>
                )}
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
          );
        })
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
