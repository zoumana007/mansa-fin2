import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassActionButton, GlassIdentityBubble, MotionPressable, useReducedMotion } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import { getClientProfileOverview, type ClientProfile } from "../api/profile";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type { PaymentView } from "../screens/PaymentsScreen";
import { MansaIcon, type MansaIconName } from "./MansaIcon";

const quickActions: readonly { label: string; icon: MansaIconName; view: PaymentView }[] = [
  { label: "Scanner", icon: "cards", view: "Payer" },
  { label: "Demander", icon: "plus", view: "Demander" },
  {
    label: "Planifiés",
    icon: "calendar",
    view: "Planifiés",
  },
  { label: "Diviser", icon: "activity", view: "Dépenses" },
];

const paymentModes = ["Mansa", "Mobile Money", "Banque", "Carte", "Groupe", "Lien"] as const;
export function TransferQuickSheet({
  onClose,
  onSelect,
  onSendToRecipient,
  ...runtime
}: ClientRuntime & {
  onClose: () => void;
  onSelect: (view: PaymentView) => void;
  onSendToRecipient: (recipientHandle: string) => void;
}) {
  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [query, setQuery] = useState("");
  const reducedMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const dragY = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (runtime.session === null || runtime.connectionState !== "online") return;
    let cancelled = false;
    void getClientProfileOverview(runtime.session)
      .then((overview) => {
        if (!cancelled) setProfile(overview.profile);
      })
      .catch(() => {
        if (!cancelled) setProfile(null);
      });
    return () => {
      cancelled = true;
    };
  }, [runtime.connectionState, runtime.session]);
  const initials =
    profile === null ? null : `${profile.firstName[0] ?? ""}${profile.lastName[0] ?? ""}`.toUpperCase();
  const enteredRecipientHandle = query.trim().replace(/^@/, "").toLowerCase();
  const canSendToEnteredHandle = /^[a-z0-9_.-]{3,30}$/.test(enteredRecipientHandle);
  useEffect(() => {
    if (reducedMotion) {
      progress.setValue(1);
      return;
    }
    Animated.spring(progress, { bounciness: 0, speed: 24, toValue: 1, useNativeDriver: true }).start();
  }, [progress, reducedMotion]);
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 8 && Math.abs(gesture.dx) < 24,
        onPanResponderMove: (_event, gesture) => { dragY.setValue(Math.max(0, gesture.dy)); },
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dy >= 88) {
            onClose();
            return;
          }
          if (reducedMotion) {
            dragY.setValue(0);
            return;
          }
          Animated.spring(dragY, { bounciness: 0, speed: 24, toValue: 0, useNativeDriver: true }).start();
        },
        onPanResponderTerminate: () => { dragY.setValue(0); },
      }),
    [dragY, onClose, reducedMotion],
  );
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [64, 0] });
  return (
    <Modal animationType={reducedMotion ? "none" : "fade"} onRequestClose={onClose} transparent visible>
      <View style={styles.backdrop}>
        <Pressable
          accessibilityLabel="Fermer le nouveau paiement"
          onPress={onClose}
          style={styles.dismiss}
        />
        <Animated.View
          accessibilityViewIsModal
          style={[styles.sheet, { opacity: progress, transform: [{ translateY: Animated.add(translateY, dragY) }] }]}
        >
          <View
            accessible
            accessibilityHint="Glissez vers le bas ou utilisez Fermer"
            accessibilityLabel="Poignée de fermeture"
            {...panResponder.panHandlers}
            style={styles.handle}
          />
          <View style={styles.sheetHeader}>
            <GlassActionButton accessibilityLabel="Fermer" onPress={onClose}>
              <MansaIcon color={colors.text} name="close" />
            </GlassActionButton>
            <Text accessibilityRole="header" style={styles.title}>
              Nouveau transfert
            </Text>
            <GlassActionButton
              accessibilityHint="Ouvre le paiement par QR"
              accessibilityLabel="Scanner un QR"
              onPress={() => {
                onSelect("Payer");
              }}
            >
              <MansaIcon color={colors.accent} name="cards" />
            </GlassActionButton>
          </View>
          <View style={styles.search}>
            <MansaIcon color={colors.textMuted} name="search" />
            <TextInput
              accessibilityLabel="Rechercher une action de paiement"
              onChangeText={setQuery}
              placeholder="Rechercher un contact, @identifiant ou numéro"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              value={query}
            />
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.intro}>
              <Text style={styles.eyebrow}>VIREMENTS</Text>
              <Text style={styles.introTitle}>Envoyer ou demander</Text>
              <Text style={styles.introBody}>Commencez par un contact, un identifiant Mansa ou un numéro.</Text>
            </View>
            <MotionPressable
              accessibilityHint={
                canSendToEnteredHandle
                  ? "Prépare ce destinataire dans le transfert Mansa"
                  : "Ouvre la sélection d’un contact ou bénéficiaire"
              }
              accessibilityLabel={
                canSendToEnteredHandle
                  ? `Envoyer à ${enteredRecipientHandle}`
                  : "Envoyer à un contact"
              }
              onPress={() => {
                if (canSendToEnteredHandle) {
                  onSendToRecipient(enteredRecipientHandle);
                  return;
                }
                onSelect("Envoyer");
              }}
              style={styles.primaryAction}
            >
              <View style={styles.primaryActionIcon}>
                <MansaIcon color={colors.primaryText} name="transfer" />
              </View>
              <View style={styles.actionCopy}>
                <Text style={styles.primaryActionTitle}>
                  {canSendToEnteredHandle ? `Envoyer à @${enteredRecipientHandle}` : "Envoyer à un contact"}
                </Text>
                <Text style={styles.primaryActionDetail}>
                  {canSendToEnteredHandle
                    ? "Le montant et la confirmation restent à votre charge."
                    : "Mansa, numéro, identifiant ou bénéficiaire"}
                </Text>
              </View>
              <Text accessibilityElementsHidden style={styles.primaryActionChevron}>›</Text>
            </MotionPressable>
            <View style={styles.shortcutRail}>
              {quickActions.map((action) => (
                <MotionPressable
                  accessibilityHint={`Ouvre ${action.label.toLocaleLowerCase()}`}
                  accessibilityRole="button"
                  key={action.view}
                  onPress={() => {
                    onSelect(action.view);
                  }}
                  containerStyle={styles.shortcutCell}
                  style={styles.shortcut}
                >
                  <View style={styles.shortcutIcon}><MansaIcon color={colors.text} name={action.icon} size={19} /></View>
                  <Text style={styles.shortcutLabel}>{action.label}</Text>
                </MotionPressable>
              ))}
            </View>
            <Text style={styles.sectionTitle}>Moyens de paiement</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.modeRail}>
              {paymentModes.map((mode) => (
                <MotionPressable
                  accessibilityHint={`Prépare un paiement ${mode}`}
                  accessibilityLabel={`Payer avec ${mode}`}
                  key={mode}
                  onPress={() => { onSelect(mode === "Groupe" ? "Dépenses" : "Envoyer"); }}
                  style={styles.modePill}
                >
                  <Text style={styles.modeText}>{mode}</Text>
                </MotionPressable>
              ))}
            </ScrollView>
            <View style={styles.profileCard}>
              {initials === null ? (
                <View style={styles.profileFallback}>
                  <MansaIcon color={colors.text} name="profile" />
                </View>
              ) : (
                <GlassIdentityBubble initials={initials} />
              )}
              <View style={styles.profileText}>
                <Text style={styles.profileName}>
                  {profile === null ? "Profil Mansa" : `${profile.firstName} ${profile.lastName}`}
                </Text>
                <Text style={styles.profileHandle}>
                  {profile === null
                    ? "Créez votre profil pour obtenir votre identifiant."
                    : `@${profile.username}`}
                </Text>
              </View>
              <View style={styles.mansaBadge}>
                <Text style={styles.mansaBadgeText}>M</Text>
              </View>
            </View>
            <Text style={styles.sectionTitle}>Vos destinataires</Text>
            <MotionPressable
              accessibilityHint="Ouvre les bénéficiaires Mansa et les destinataires déjà autorisés"
              onPress={() => {
                onSelect("Bénéficiaires");
              }}
              style={styles.destinationCard}
            >
              <Text style={styles.destinationTitle}>Amis sur Mansa et bénéficiaires</Text>
              <Text style={styles.destinationText}>
                Uniquement les contacts Mansa vérifiés et les destinataires déjà autorisés.
              </Text>
            </MotionPressable>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: "rgba(3, 8, 20, 0.56)", flex: 1, justifyContent: "flex-end" },
  dismiss: { ...StyleSheet.absoluteFill },
  sheet: {
    backgroundColor: "rgba(18, 24, 40, 0.86)",
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flex: 1,
    marginHorizontal: spacing.xs,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
  },
  handle: {
    alignSelf: "center",
    backgroundColor: colors.border,
    borderRadius: radius.pill,
    height: 5,
    marginBottom: spacing.xs,
    width: 44,
  },
  sheetHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    padding: spacing.lg,
  },
  title: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  search: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  input: { color: colors.text, flex: 1, minHeight: 48 },
  content: { gap: spacing.md, padding: spacing.lg },
  intro: { gap: spacing.xs, paddingBottom: spacing.xs },
  eyebrow: { color: colors.accent, fontSize: typography.caption, fontWeight: "800", letterSpacing: 1.1 },
  introTitle: { color: colors.text, fontSize: typography.title, fontWeight: "800", letterSpacing: -0.3 },
  introBody: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 19 },
  sectionTitle: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "800", letterSpacing: 0.3 },
  primaryAction: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderColor: "rgba(255, 255, 255, 0.2)",
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 70,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  primaryActionIcon: {
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.18)",
    borderColor: "rgba(255, 255, 255, 0.2)",
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  actionCopy: { flex: 1, gap: 1 },
  primaryActionTitle: { color: colors.primaryText, fontSize: typography.body, fontWeight: "800" },
  primaryActionDetail: { color: colors.primaryText, fontSize: typography.caption, lineHeight: 17, opacity: 0.82 },
  primaryActionChevron: { color: colors.primaryText, fontSize: 28, fontWeight: "300", lineHeight: 28 },
  shortcutRail: { flexDirection: "row", gap: spacing.xs },
  shortcutCell: { flex: 1 },
  shortcut: { alignItems: "center", gap: spacing.xs, paddingVertical: spacing.xs },
  shortcutIcon: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  shortcutLabel: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  modeRail: { gap: spacing.sm, paddingRight: spacing.lg },
  modePill: {
    backgroundColor: "rgba(255, 255, 255, 0.085)",
    borderColor: "rgba(255, 255, 255, 0.15)",
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  modeText: { color: colors.text, fontSize: typography.caption, fontWeight: "700" },
  profileCard: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
  },
  profileText: { flex: 1 },
  profileFallback: {
    alignItems: "center",
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  profileName: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  profileHandle: { color: colors.textMuted, fontSize: typography.caption },
  mansaBadge: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    height: 28,
    justifyContent: "center",
    width: 28,
  },
  mansaBadgeText: { color: colors.primaryText, fontWeight: "800" },
  destinationCard: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.lg,
  },
  destinationTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  destinationText: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
});
