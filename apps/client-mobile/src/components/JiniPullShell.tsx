import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { GlassPanel, useReducedMotion } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import { resolveJiniContext, type JiniClientRoute } from "../api/jini";
import { ActionButton } from "./ActionButton";
import { MansaIcon } from "./MansaIcon";
import { colors, radius, spacing, typography } from "../theme/tokens";

const OPEN_THRESHOLD = 96;
const TOP_GESTURE_ZONE = 72;

type JiniDestination = "Activity" | "Support" | "Virements" | "Finances" | "Mansa+" | "Services";

const suggestions: Record<JiniClientRoute, { label: string; destination: JiniDestination }[]> = {
  HOME: [
    { label: "Voir mon activité", destination: "Activity" },
    { label: "Faire un virement", destination: "Virements" },
    { label: "Ouvrir mes finances", destination: "Finances" },
  ],
  PAYMENTS: [
    { label: "Nouveau virement", destination: "Virements" },
    { label: "Voir mon activité", destination: "Activity" },
    { label: "Besoin d’aide", destination: "Support" },
  ],
  FINANCES: [
    { label: "Ouvrir mes finances", destination: "Finances" },
    { label: "Voir mon activité", destination: "Activity" },
    { label: "Besoin d’aide", destination: "Support" },
  ],
  MANSA_PLUS: [
    { label: "Retour à Mansa+", destination: "Mansa+" },
    { label: "Voir mon activité", destination: "Activity" },
    { label: "Besoin d’aide", destination: "Support" },
  ],
  SERVICES: [
    { label: "Retour aux services", destination: "Services" },
    { label: "Voir mon activité", destination: "Activity" },
    { label: "Besoin d’aide", destination: "Support" },
  ],
  ACTIVITY: [
    { label: "Voir mon activité", destination: "Activity" },
    { label: "Ouvrir mes finances", destination: "Finances" },
    { label: "Besoin d’aide", destination: "Support" },
  ],
};

export function JiniPullShell({
  children,
  connectionState,
  onNavigate,
  route,
  session,
}: ClientRuntime & {
  children: ReactNode;
  onNavigate: (destination: JiniDestination) => void;
  route: JiniClientRoute | null;
}) {
  const pull = useRef(new Animated.Value(0)).current;
  const reducedMotion = useReducedMotion();
  const [releaseReady, setReleaseReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [contextState, setContextState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [contextCountry, setContextCountry] = useState<string | null>(null);
  const [contextError, setContextError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [lastSubmittedDraft, setLastSubmittedDraft] = useState<string | null>(null);

  const pullLabelOpacity = pull.interpolate({
    inputRange: [0, 18, OPEN_THRESHOLD],
    outputRange: [0, 0.45, 1],
    extrapolate: "clamp",
  });

  const resetPull = useCallback(() => {
    setReleaseReady(false);
    if (reducedMotion) {
      pull.setValue(0);
      return;
    }
    Animated.spring(pull, {
      toValue: 0,
      useNativeDriver: true,
      speed: 28,
      bounciness: 0,
    }).start();
  }, [pull, reducedMotion]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_event, gesture) =>
          route !== null &&
          gesture.y0 <= TOP_GESTURE_ZONE &&
          gesture.dy > 8 &&
          Math.abs(gesture.dx) < 28,
        onPanResponderMove: (_event, gesture) => {
          const distance = Math.max(0, Math.min(gesture.dy, OPEN_THRESHOLD + 24));
          pull.setValue(distance);
          setReleaseReady(distance >= OPEN_THRESHOLD);
        },
        onPanResponderRelease: (_event, gesture) => {
          const shouldOpen = gesture.dy >= OPEN_THRESHOLD;
          resetPull();
          if (shouldOpen) setOpen(true);
        },
        onPanResponderTerminate: resetPull,
      }),
    [pull, resetPull, route],
  );

  useEffect(() => {
    if (!open || route === null) return;
    if (session === null || connectionState !== "online") {
      setContextState("error");
      setContextCountry(null);
      setContextError("Jini a besoin d’une connexion pour vérifier le contexte de votre compte.");
      return;
    }
    let active = true;
    setContextState("loading");
    setContextError(null);
    void resolveJiniContext(session, route)
      .then((context) => {
        if (!active) return;
        setContextCountry(context.countryCode);
        setContextState("ready");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setContextCountry(null);
        setContextState("error");
        setContextError(
          error instanceof Error ? error.message : "Le contexte Jini est indisponible.",
        );
      });
    return () => {
      active = false;
    };
  }, [connectionState, open, route, session]);

  const currentSuggestions = route === null ? [] : suggestions[route];

  const close = () => {
    setOpen(false);
    setDraft("");
    setLastSubmittedDraft(null);
  };

  return (
    <View style={styles.root} {...panResponder.panHandlers}>
      {children}
      {route === null ? null : (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pullHint,
            { opacity: pullLabelOpacity },
            reducedMotion ? null : { transform: [{ translateY: pull }] },
          ]}
        >
          <Text style={styles.pullHintText}>
            {releaseReady ? "Relâchez pour ouvrir Jini" : "Tirez pour ouvrir Jini"}
          </Text>
        </Animated.View>
      )}
      <Modal
        animationType={reducedMotion ? "none" : "slide"}
        onRequestClose={close}
        presentationStyle="fullScreen"
        visible={open}
      >
        <View style={styles.modalRoot}>
          <View style={styles.modalHeader}>
            <View>
              <Text accessibilityRole="header" style={styles.title}>
                Jini
              </Text>
              <Text style={styles.caption}>Assistant contextuel Mansa</Text>
            </View>
            <Pressable
              accessibilityLabel="Fermer Jini"
              accessibilityRole="button"
              onPress={close}
              style={styles.closeButton}
            >
              <MansaIcon color={colors.text} name="close" />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <GlassPanel>
              <Text style={styles.sectionTitle}>Contexte</Text>
              <Text style={styles.body}>
                {route === null ? "Contexte indisponible." : `Espace actuel : ${route}`}
              </Text>
              {contextState === "loading" ? (
                <Text style={styles.body}>Vérification du contexte…</Text>
              ) : null}
              {contextState === "ready" && contextCountry !== null ? (
                <Text style={styles.body}>Pays du compte vérifié : {contextCountry}</Text>
              ) : null}
              {contextState === "error" && contextError !== null ? (
                <Text style={styles.error}>{contextError}</Text>
              ) : null}
            </GlassPanel>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Suggestions</Text>
              {currentSuggestions.map((suggestion) => (
                <ActionButton
                  accessibilityHint={suggestion.label}
                  key={`${route ?? "none"}-${suggestion.destination}`}
                  onPress={() => {
                    close();
                    onNavigate(suggestion.destination);
                  }}
                  variant="secondary"
                >
                  {suggestion.label}
                </ActionButton>
              ))}
            </View>

            <GlassPanel>
              <Text style={styles.sectionTitle}>Conversation</Text>
              <Text style={styles.body}>
                Le moteur conversationnel Jini n’est pas encore raccordé. Aucun conseil financier,
                solde ou action ne sera inventé localement.
              </Text>
              <TextInput
                accessibilityLabel="Écrire à Jini"
                multiline
                onChangeText={setDraft}
                placeholder="Écrivez votre demande"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                value={draft}
              />
              <ActionButton
                accessibilityHint="Conserve la demande localement sans l’envoyer"
                disabled={draft.trim().length === 0}
                onPress={() => {
                  setLastSubmittedDraft(draft.trim());
                  setDraft("");
                }}
              >
                Préparer la demande
              </ActionButton>
              {lastSubmittedDraft === null ? null : (
                <Text style={styles.caption}>
                  Demande préparée localement : « {lastSubmittedDraft} ». Elle ne sera envoyée
                  qu’une fois le moteur conversationnel sécurisé raccordé.
                </Text>
              )}
            </GlassPanel>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  pullHint: {
    alignSelf: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    position: "absolute",
    top: spacing.sm,
    zIndex: 20,
  },
  pullHintText: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
  modalRoot: { backgroundColor: colors.background, flex: 1, paddingTop: spacing.xl },
  modalHeader: {
    alignItems: "center",
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "900" },
  caption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  closeButton: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderRadius: radius.pill,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  closeText: { color: colors.text, fontSize: 30, lineHeight: 32 },
  content: { gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl },
  section: { gap: spacing.sm },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  error: { color: colors.danger, fontSize: typography.body, lineHeight: 22 },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    color: colors.text,
    minHeight: 112,
    padding: spacing.md,
    textAlignVertical: "top",
  },
});
