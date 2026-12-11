import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";
import { getCardsRuntime, type ClientCardSummary } from "../api/cards";
import type { ClientRuntime } from "../api/client-session";
import { canonicalMansaClientVisualDirection as visual } from "../theme/canonical-visual-direction";
import { radius, spacing } from "../theme/tokens";
import { MansaIcon } from "./MansaIcon";

type PreviewCard = Pick<ClientCardSummary, "cardId" | "displayName" | "last4">;
type Load = { state: "loading" | "unavailable" } | { state: "ready"; cards: PreviewCard[] };

export function HomeCardsRail({
  session,
  connectionState,
  onOpenCards,
  onOpenCard,
}: ClientRuntime & {
  onOpenCards: () => void;
  onOpenCard: (cardId: string) => void;
}) {
  const { width } = useWindowDimensions();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (session === null || connectionState !== "online") return;
    let active = true;
    setLoad({ state: "loading" });
    void getCardsRuntime(session)
      .then((result) => {
        if (!active) return;
        setLoad(
          result.state === "UNAVAILABLE"
            ? { state: "unavailable" }
            : {
                state: "ready",
                cards: result.cards.map(({ cardId, displayName, last4 }) => ({
                  cardId,
                  displayName,
                  last4,
                })),
              },
        );
      })
      .catch(() => {
        if (active) setLoad({ state: "unavailable" });
      });
    return () => {
      active = false;
    };
  }, [session, connectionState, attempt]);
  const online = session !== null && connectionState === "online";
  const cards = online && load.state === "ready" ? load.cards : [];
  const cardWidth = Math.max(100, Math.min(290, width - spacing.md * 2 - 44));
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Mes cartes
        </Text>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Toutes les cartes"
          accessibilityHint="Ouvre le portefeuille de cartes Mansa"
          onPress={onOpenCards}
          style={styles.link}
        >
          <Text style={styles.linkText}>Toutes les cartes</Text>
        </MotionPressable>
      </View>
      {cards.length === 0 ? (
        <View style={styles.statusRow}>
          <Text accessibilityLiveRegion="polite" style={[styles.caption, styles.statusCopy]}>
            {!online
              ? "Reconnectez-vous pour afficher vos cartes."
              : load.state === "unavailable"
                ? "Impossible de charger vos cartes."
                : load.state === "loading"
                  ? "Chargement des cartes…"
                  : "Aucune carte enregistrée."}
          </Text>
          {online && load.state === "unavailable" ? (
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel="Réessayer de charger les cartes"
              onPress={() => {
                setLoad({ state: "loading" });
                setAttempt((value) => value + 1);
              }}
              style={styles.link}
            >
              <Text style={styles.linkText}>Réessayer</Text>
            </MotionPressable>
          ) : null}
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={cardWidth + spacing.sm}
          contentContainerStyle={styles.rail}
        >
          {cards.map(({ cardId, displayName, last4 }) => (
            <MotionPressable
              key={cardId}
              accessibilityRole="button"
              accessibilityLabel={`${displayName}, se termine par ${last4}`}
              accessibilityHint="Ouvre le détail de cette carte"
              onPress={() => {
                onOpenCard(cardId);
              }}
              style={[styles.card, { width: cardWidth }]}
            >
              <MansaIcon name="cards" size={20} color={visual.spaces.home.accent} />
              <View style={styles.cardCopy}>
                <Text numberOfLines={1} style={styles.cardTitle}>
                  {displayName}
                </Text>
                <Text style={styles.caption}>•••• {last4}</Text>
              </View>
            </MotionPressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const f = visual.foundations;
const styles = StyleSheet.create({
  section: { gap: spacing.xs },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  title: { color: f.textPrimary, fontSize: 20, fontWeight: "700" },
  link: { justifyContent: "center", minHeight: 44 },
  linkText: { color: visual.spaces.home.accent, fontSize: 13, fontWeight: "700" },
  caption: { color: f.textSecondary, fontSize: 13 },
  statusRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  statusCopy: { flex: 1 },
  rail: { gap: spacing.sm },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    minHeight: 62,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: f.border,
    backgroundColor: f.surface,
    borderRadius: radius.md,
  },
  cardCopy: { flex: 1, gap: 2 },
  cardTitle: { color: f.textPrimary, fontSize: 15, fontWeight: "700" },
});
