import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, useColorScheme, View } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";
import { getMansaPlusRuntime, type MansaPlusRuntime } from "../api/mansa-plus";
import type { ClientRuntime } from "../api/client-session";
import type { EventCategory } from "../api/public-event-summary";
import { MansaIcon } from "../components/MansaIcon";
import { PlusEditorialImage } from "../components/PlusEditorialImage";
import { ClientMotionFrame } from "../components/ClientMotionFrame";
import { mansaPlusPalette } from "../theme/mansa-plus-palette";
import {
  activePlusSections,
  EVENT_CATEGORY_LABELS,
  filterPublicEvents,
  publicEventCatalogue,
} from "../utils/mansa-plus-live-content";

interface LoadState {
  scope: string;
  runtime: MansaPlusRuntime | null;
  error: boolean;
}

/** Read-only discovery. Ticket purchase/issuance requires the authoritative ticketing service. */
export function MansaPlusEventsScreen({
  session,
  connectionState,
  onBack,
}: ClientRuntime & { onBack: () => void }) {
  const palette = mansaPlusPalette[useColorScheme() === "light" ? "light" : "dark"];
  const [tab, setTab] = useState<"discover" | "tickets">("discover");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<EventCategory | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState<LoadState | null>(null);
  const scroll = useRef<ScrollView>(null);
  const scope = JSON.stringify([session?.apiBaseUrl, session?.payerWalletId, retry]);
  useEffect(() => {
    setLoaded(null);
    if (!session || connectionState !== "online") return;
    let active = true;
    void getMansaPlusRuntime(session).then(
      (runtime) => {
        if (active) setLoaded({ scope, runtime, error: false });
      },
      () => {
        if (active) setLoaded({ scope, runtime: null, error: true });
      },
    );
    return () => {
      active = false;
    };
  }, [session, connectionState, scope]);
  const result =
    session !== null && connectionState === "online" && loaded?.scope === scope ? loaded : null;
  const events = publicEventCatalogue(activePlusSections(result?.runtime ?? null));
  const categories = [...new Set(events.map(({ publicEvent }) => publicEvent.category))];
  const currentCategory = category !== null && categories.includes(category) ? category : null;
  const filtered = filterPublicEvents(events, query, currentCategory);
  const selected = selectedId === null ? undefined : events.find(({ id }) => id === selectedId);
  const selectTab = (next: "discover" | "tickets") => {
    setSelectedId(null);
    setTab(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const dateLabel = (value: string) =>
    new Date(value).toLocaleString("fr-FR", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "UTC",
    }) + " UTC";
  const muted = { color: palette.secondary };
  const ink = { color: palette.text };
  const card = { backgroundColor: palette.surface, borderColor: palette.border };
  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      <ClientMotionFrame kind="detail" route={selected?.id ?? tab}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.top}>
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel={selected ? "Retour aux événements" : "Retour à Mansa+"}
              onPress={() => {
                if (selected) setSelectedId(null);
                else onBack();
              }}
              style={styles.touch}
            >
              <MansaIcon name="chevronLeft" color={palette.text} size={24} />
            </MotionPressable>
            <Text accessibilityRole="header" style={[styles.title, ink]}>
              {selected ? "Événement" : "Événements"}
            </Text>
          </View>
          {selected ? (
            <View style={styles.section}>
              <PlusEditorialImage imageUrl={selected.imageUrl} />
              <Text style={[styles.eyebrow, muted]}>
                {EVENT_CATEGORY_LABELS[selected.publicEvent.category]}
              </Text>
              <Text accessibilityRole="header" style={[styles.heroTitle, ink]}>
                {selected.title}
              </Text>
              <Text style={[styles.body, muted]}>{dateLabel(selected.publicEvent.startsAt)}</Text>
              <Text style={[styles.body, ink]}>
                {selected.publicEvent.venue} · {selected.publicEvent.city}
              </Text>
              <Text style={[styles.body, muted]}>{selected.publicEvent.organizer}</Text>
              {selected.subtitle ? (
                <Text style={[styles.body, ink]}>{selected.subtitle}</Text>
              ) : null}
              {selected.priceLabel ? (
                <Text style={[styles.price, ink]}>{selected.priceLabel}</Text>
              ) : null}
              <View style={[styles.info, card]}>
                <Text style={[styles.label, ink]}>Billetterie</Text>
                <Text style={[styles.body, muted]}>
                  Les places, prix définitifs, conditions et billets doivent être confirmés par le
                  service de réservation. Aucun achat n’est encore possible depuis cette fiche.
                </Text>
              </View>
            </View>
          ) : (
            <>
              <View accessibilityRole="tablist" style={styles.tabs}>
                {(
                  [
                    ["discover", "Découvrir"],
                    ["tickets", "Mes billets"],
                  ] as const
                ).map(([key, title]) => (
                  <MotionPressable
                    key={key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: tab === key }}
                    onPress={() => {
                      selectTab(key);
                    }}
                    style={[styles.tab, tab === key && { borderBottomColor: palette.accent }]}
                  >
                    <Text style={[styles.label, tab === key ? ink : muted]}>{title}</Text>
                  </MotionPressable>
                ))}
              </View>
              {tab === "tickets" ? (
                <View style={[styles.info, card]}>
                  <MansaIcon name="ticket" size={32} color={palette.accent} />
                  <Text style={[styles.label, ink]}>Mes billets</Text>
                  <Text style={[styles.body, muted]}>
                    Le service de récupération des billets n’est pas encore raccordé. Aucun billet
                    ni QR code ne sera créé par la maquette.
                  </Text>
                </View>
              ) : (
                <>
                  <View style={[styles.search, card]}>
                    <MansaIcon name="search" color={palette.secondary} />
                    <TextInput
                      accessibilityLabel="Rechercher un événement, un lieu ou un organisateur"
                      style={[styles.input, ink]}
                      placeholder="Rechercher un événement"
                      placeholderTextColor={palette.secondary}
                      value={query}
                      onChangeText={setQuery}
                      maxLength={100}
                    />
                  </View>
                  {categories.length > 0 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.chips}
                    >
                      {([null, ...categories] as const).map((next) => {
                        const active = currentCategory === next;
                        return (
                          <MotionPressable
                            key={next ?? "all"}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => {
                              setCategory(next);
                            }}
                            style={[
                              styles.chip,
                              {
                                borderColor: active ? palette.accent : palette.border,
                                backgroundColor: active ? palette.selected : palette.background,
                              },
                            ]}
                          >
                            <Text style={{ color: active ? palette.accent : palette.text }}>
                              {next === null ? "Tout" : EVENT_CATEGORY_LABELS[next]}
                            </Text>
                          </MotionPressable>
                        );
                      })}
                    </ScrollView>
                  ) : null}
                  {!session ||
                  connectionState !== "online" ||
                  result?.error ||
                  result?.runtime?.state === "UNAVAILABLE" ? (
                    <View style={[styles.info, card]}>
                      <Text style={[styles.body, muted]}>
                        Catalogue indisponible. Reconnectez-vous pour vérifier les événements
                        publiés.
                      </Text>
                      {session && connectionState === "online" ? (
                        <MotionPressable
                          accessibilityRole="button"
                          onPress={() => {
                            setRetry((value) => value + 1);
                          }}
                          style={styles.touch}
                        >
                          <Text style={[styles.label, ink]}>Réessayer</Text>
                        </MotionPressable>
                      ) : null}
                    </View>
                  ) : result === null ? (
                    <Text accessibilityLiveRegion="polite" style={[styles.body, muted]}>
                      Chargement des événements…
                    </Text>
                  ) : filtered.length === 0 ? (
                    <Text style={[styles.body, muted]}>
                      {events.length === 0
                        ? "Aucun événement publié n’est disponible pour votre compte."
                        : "Aucun événement ne correspond à votre recherche."}
                    </Text>
                  ) : (
                    <View style={styles.section}>
                      {filtered.map((event) => (
                        <MotionPressable
                          key={event.id}
                          accessibilityRole="button"
                          accessibilityLabel={`Voir ${event.title}`}
                          onPress={() => {
                            setSelectedId(event.id);
                            scroll.current?.scrollTo({ y: 0, animated: false });
                          }}
                          style={styles.event}
                        >
                          <PlusEditorialImage imageUrl={event.imageUrl} />
                          <Text style={[styles.eyebrow, muted]}>
                            {EVENT_CATEGORY_LABELS[event.publicEvent.category]}
                          </Text>
                          <Text style={[styles.eventTitle, ink]}>{event.title}</Text>
                          <Text style={[styles.body, muted]}>
                            {dateLabel(event.publicEvent.startsAt)} · {event.publicEvent.city}
                          </Text>
                          {event.priceLabel ? (
                            <Text style={[styles.label, ink]}>{event.priceLabel}</Text>
                          ) : null}
                        </MotionPressable>
                      ))}
                    </View>
                  )}
                </>
              )}
            </>
          )}
        </ScrollView>
      </ClientMotionFrame>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 18, gap: 20, paddingBottom: 36 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  touch: { minHeight: 44, minWidth: 44, justifyContent: "center" },
  title: { fontSize: 24, fontWeight: "700" },
  heroTitle: { fontSize: 28, fontWeight: "700", letterSpacing: -0.5 },
  tabs: { flexDirection: "row", gap: 20 },
  tab: { paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: "transparent" },
  label: { fontSize: 15, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 22 },
  info: { borderRadius: 16, padding: 16, gap: 10, borderWidth: StyleSheet.hairlineWidth },
  search: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 24,
    paddingHorizontal: 14,
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: { flex: 1, minHeight: 48, fontSize: 15 },
  chips: { gap: 8, paddingRight: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: 20,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  section: { gap: 14 },
  event: { gap: 6, paddingBottom: 12 },
  eyebrow: { fontSize: 12, fontWeight: "600" },
  eventTitle: { fontSize: 21, fontWeight: "700" },
  price: { fontSize: 20, fontWeight: "700" },
});
