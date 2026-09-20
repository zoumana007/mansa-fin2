import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassActionButton, GlassIdentityBubble, MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import { getClientProfileOverview, type ClientProfile } from "../api/profile";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type { PaymentView } from "../screens/PaymentsScreen";
import { MansaIcon, type MansaIconName } from "./MansaIcon";

const actions: readonly { label: string; icon: MansaIconName; view: PaymentView; detail: string }[] = [
  { label: "Scanner un QR", icon: "cards", view: "Payer", detail: "Paiement QR Mansa" },
  { label: "Envoyer", icon: "transfer", view: "Envoyer", detail: "Vers un contact ou bénéficiaire" },
  { label: "Demander", icon: "plus", view: "Demander", detail: "Créer une demande d’argent" },
  {
    label: "Bénéficiaires",
    icon: "profile",
    view: "Bénéficiaires",
    detail: "Contacts et destinataires autorisés",
  },
  {
    label: "Planifiés",
    icon: "calendar",
    view: "Planifiés",
    detail: "Virements récurrents et échéances",
  },
  { label: "Groupe", icon: "activity", view: "Dépenses", detail: "Partager une dépense" },
];

export function TransferQuickSheet({
  onClose,
  onSelect,
  ...runtime
}: ClientRuntime & {
  onClose: () => void;
  onSelect: (view: PaymentView) => void;
}) {
  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [query, setQuery] = useState("");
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
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleActions =
    normalizedQuery.length === 0
      ? actions
      : actions.filter((action) =>
          `${action.label} ${action.detail}`.toLocaleLowerCase().includes(normalizedQuery),
        );
  const initials =
    profile === null ? null : `${profile.firstName[0] ?? ""}${profile.lastName[0] ?? ""}`.toUpperCase();
  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible>
      <View style={styles.backdrop}>
        <Pressable
          accessibilityLabel="Fermer le nouveau paiement"
          onPress={onClose}
          style={styles.dismiss}
        />
        <View accessibilityViewIsModal style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <GlassActionButton accessibilityLabel="Fermer" onPress={onClose}>
              <MansaIcon color={colors.text} name="close" />
            </GlassActionButton>
            <Text accessibilityRole="header" style={styles.title}>
              Nouveau paiement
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
              placeholder="Rechercher un moyen ou un destinataire"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              value={query}
            />
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.sectionTitle}>Modes disponibles</Text>
            <View style={styles.actionGrid}>
              {visibleActions.map((action) => (
                <MotionPressable
                  accessibilityHint={action.detail}
                  accessibilityRole="button"
                  key={action.view}
                  onPress={() => {
                    onSelect(action.view);
                  }}
                  style={styles.actionCard}
                >
                  <View style={styles.actionIcon}>
                    <MansaIcon color={colors.accent} name={action.icon} />
                  </View>
                  <Text style={styles.actionLabel}>{action.label}</Text>
                  <Text style={styles.actionDetail}>{action.detail}</Text>
                </MotionPressable>
              ))}
            </View>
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
            <Text style={styles.sectionTitle}>Amis et destinataires</Text>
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
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: "rgba(3, 8, 20, 0.62)", flex: 1, justifyContent: "flex-end" },
  dismiss: { ...StyleSheet.absoluteFill },
  sheet: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    maxHeight: "88%",
    paddingTop: spacing.sm,
  },
  handle: {
    alignSelf: "center",
    backgroundColor: colors.border,
    borderRadius: radius.pill,
    height: 4,
    width: 48,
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
  content: { gap: spacing.lg, padding: spacing.lg },
  sectionTitle: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "800" },
  actionGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  actionCard: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.xs,
    minHeight: 132,
    padding: spacing.md,
    width: "48%",
  },
  actionIcon: {
    alignItems: "center",
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  actionLabel: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  actionDetail: { color: colors.textMuted, fontSize: typography.caption },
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
