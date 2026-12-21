import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import {
  GlassActionButton,
  GlassIdentityBubble,
  GlassPanel,
  MotionPressable,
} from "@mansa/mobile-ui";
import { ClientModal as Modal } from "./ClientModal";
import { useClientSheetDrag } from "./useClientSheetDrag";
import type { ClientRuntime } from "../api/client-session";
import {
  getClientProfileOverview,
  resolveMansaPhoneContacts,
  type ClientProfile,
} from "../api/profile";
import { getWalletContext } from "../api/wallet";
import { quickTransferRecipient } from "../utils/quick-transfer-recipient";
import { colors, radius, spacing, typography } from "../theme/tokens";
import { canonicalMansaClientVisualDirection as visual } from "../theme/canonical-visual-direction";
import type { PaymentView } from "../screens/PaymentsScreen";
import { MansaIcon, type MansaIconName } from "./MansaIcon";
import { ClipboardFeedback, useClipboardFeedback } from "./ClipboardFeedback";
import Svg, { Path } from "react-native-svg";
import { worldCountries } from "../maps/world-countries";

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
const modeIcons: Record<(typeof paymentModes)[number], MansaIconName> = {
  Mansa: "transfer",
  "Mobile Money": "services",
  Banque: "finance",
  Carte: "cards",
  Groupe: "profile",
  Lien: "share",
};
const setupModes = {
  "Mobile Money": {
    icon: "services",
    title: "Envoyer vers un mobile",
    fields: [
      ["Opérateur", "Réseau mobile · exemple"],
      ["Destinataire", "Numéro mobile fictif"],
      ["Montant d’exemple", "5 000 FCFA"],
    ],
  },
  Banque: {
    icon: "finance",
    title: "Envoyer vers une banque",
    fields: [
      ["Établissement", "Banque de démonstration"],
      ["Titulaire", "Awa Traoré · exemple"],
      ["Compte", "Coordonnées fictives, non utilisables"],
    ],
  },
  Carte: {
    icon: "cards",
    title: "Envoyer vers une carte",
    fields: [
      ["Destination", "Carte de démonstration"],
      ["Carte", "•••• 2048 · exemple"],
      ["Montant d’exemple", "10 000 FCFA"],
    ],
  },
} as const;
type SetupMode = keyof typeof setupModes;
export function TransferQuickSheet({
  onClose,
  onSelect,
  onSendToRecipient,
  initialMode,
  ...runtime
}: ClientRuntime & {
  onClose: () => void;
  onSelect: (view: PaymentView) => void;
  onSendToRecipient: (recipientHandle: string) => void;
  initialMode?: "Mobile Money" | "Banque" | "Carte" | "international";
}) {
  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [query, setQuery] = useState("");
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [setupMode, setSetupMode] = useState<SetupMode | null>(
    initialMode === "international" ? null : (initialMode ?? null),
  );
  const setup = setupMode === null ? null : setupModes[setupMode];
  const [review, setReview] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const clipboard = useClipboardFeedback();
  const [mapOpen, setMapOpen] = useState(initialMode === "international");
  const [countryQuery, setCountryQuery] = useState("");
  const [destination, setDestination] = useState<{ code: string; name: string } | null>(null);
  const lookup = useRef<symbol | null>(null);
  const cancelLookup = () => {
    lookup.current = null;
    setLookingUp(false);
    setLookupError(null);
  };
  const close = () => {
    cancelLookup();
    onClose();
  };
  const { dragY, panHandlers } = useClientSheetDrag(close);
  useEffect(() => {
    setLookingUp(false);
    setLookupError(null);
    return () => {
      lookup.current = null;
    };
  }, [runtime.connectionState, runtime.session]);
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
    profile === null
      ? null
      : `${profile.firstName[0] ?? ""}${profile.lastName[0] ?? ""}`.toUpperCase();
  const recipient = quickTransferRecipient(query);
  const enteredHandle = recipient?.kind === "handle" ? recipient.value : null;
  const openRecipient = async () => {
    if (lookup.current !== null) return;
    if (recipient?.kind !== "phone") {
      if (enteredHandle === null) onSelect("Envoyer");
      else onSendToRecipient(enteredHandle);
      return;
    }
    if (runtime.session === null || runtime.connectionState !== "online") {
      setLookupError("Connectez-vous pour vérifier ce numéro sur Mansa.");
      return;
    }
    const session = runtime.session;
    const request = Symbol();
    lookup.current = request;
    setLookingUp(true);
    setLookupError(null);
    try {
      const wallet = await getWalletContext(session);
      if (lookup.current !== request) return;
      const matches = await resolveMansaPhoneContacts(
        session,
        [recipient.value],
        wallet.countryCode,
      );
      if (lookup.current !== request) return;
      const match = matches[0];
      if (
        matches.length !== 1 ||
        match?.verified !== true ||
        !/^mansa_[a-f0-9]{20}$/.test(match.mansaIdentifier)
      ) {
        setLookupError("Aucun destinataire Mansa vérifié n’a pu être confirmé pour ce numéro.");
        return;
      }
      onSendToRecipient(match.mansaIdentifier);
    } catch {
      if (lookup.current === request)
        setLookupError("Impossible de vérifier le numéro. Réessayez.");
    } finally {
      if (lookup.current === request) {
        lookup.current = null;
        setLookingUp(false);
      }
    }
  };
  return (
    <Modal onRequestClose={close} transparent visible>
      <View style={styles.backdrop}>
        <Pressable
          accessibilityLabel="Fermer le nouveau paiement"
          onPress={close}
          style={styles.dismiss}
        />
        <Animated.View
          accessibilityViewIsModal
          style={[styles.sheet, { transform: [{ translateY: dragY }] }]}
        >
          <View
            accessible
            accessibilityHint="Glissez vers le bas ou utilisez Fermer"
            accessibilityLabel="Poignée de fermeture"
            {...panHandlers}
            style={styles.handle}
          />
          <View style={styles.sheetHeader}>
            <GlassActionButton accessibilityLabel="Fermer" onPress={close}>
              <MansaIcon color={colors.text} name="close" />
            </GlassActionButton>
            <Text accessibilityRole="header" style={styles.title}>
              Nouveau paiement
            </Text>
          </View>
          <View style={styles.search}>
            <MansaIcon color={colors.textMuted} name="search" />
            <TextInput
              accessibilityLabel="Rechercher une action de paiement"
              onChangeText={(value) => {
                cancelLookup();
                setQuery(value);
              }}
              placeholder="Rechercher un contact, @identifiant ou numéro"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              value={query}
            />
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel="Ouvrir le paiement par QR"
              onPress={() => {
                cancelLookup();
                onSelect("Payer");
              }}
              style={styles.searchQr}
            >
              <Text style={styles.searchQrLabel}>QR</Text>
            </MotionPressable>
          </View>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <MotionPressable
              accessibilityHint={
                enteredHandle !== null
                  ? "Prépare ce destinataire dans le transfert Mansa"
                  : "Ouvre la sélection d’un contact ou bénéficiaire"
              }
              accessibilityLabel={
                enteredHandle !== null
                  ? `Envoyer à ${enteredHandle}`
                  : recipient?.kind === "phone"
                    ? "Vérifier le numéro sur Mansa"
                    : "Envoyer à un contact"
              }
              disabled={lookingUp}
              onPress={() => void openRecipient()}
              style={styles.primaryAction}
            >
              <View style={styles.primaryActionIcon}>
                <MansaIcon color={visual.foundations.primaryCtaText} name="transfer" />
              </View>
              <View style={styles.actionCopy}>
                <Text style={styles.primaryActionTitle}>
                  {lookingUp
                    ? "Vérification…"
                    : enteredHandle !== null
                      ? `Envoyer à @${enteredHandle}`
                      : recipient?.kind === "phone"
                        ? "Vérifier le numéro"
                        : "Envoyer à un contact"}
                </Text>
                <Text style={styles.primaryActionDetail}>
                  {enteredHandle !== null
                    ? "Le montant et la confirmation restent à votre charge."
                    : "Mansa, numéro, identifiant ou bénéficiaire"}
                </Text>
              </View>
              <Text accessibilityElementsHidden style={styles.primaryActionChevron}>
                ›
              </Text>
            </MotionPressable>
            {lookupError === null ? null : (
              <Text accessibilityRole="alert" style={styles.introBody}>
                {lookupError}
              </Text>
            )}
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
                  <View style={styles.shortcutIcon}>
                    <MansaIcon color={colors.text} name={action.icon} size={19} />
                  </View>
                  <Text style={styles.shortcutLabel}>{action.label}</Text>
                </MotionPressable>
              ))}
            </View>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Moyens de paiement
            </Text>
            <View style={styles.modeRail}>
              {paymentModes.map((mode) => (
                <MotionPressable
                  accessibilityHint={`Prépare un paiement ${mode}`}
                  accessibilityLabel={`Payer avec ${mode}`}
                  accessibilityRole="button"
                  containerStyle={styles.modeCell}
                  key={mode}
                  onPress={() => {
                    if (mode === "Groupe" || mode === "Mansa" || mode === "Lien") {
                      cancelLookup();
                      onSelect(
                        mode === "Groupe" ? "Dépenses" : mode === "Lien" ? "Demander" : "Envoyer",
                      );
                    } else {
                      setReview(false);
                      setSetupMode(mode);
                    }
                  }}
                  style={styles.modePill}
                >
                  <MansaIcon
                    color={visual.spaces.transfers.accent}
                    name={modeIcons[mode]}
                    size={18}
                  />
                  <Text style={styles.modeText}>{mode}</Text>
                </MotionPressable>
              ))}
            </View>
            {setup === null ? null : (
              <GlassPanel accentColor={visual.spaces.transfers.accent} style={styles.setupPanel}>
                <View style={styles.modePill}>
                  <MansaIcon name={setup.icon} color={visual.spaces.transfers.accent} size={22} />
                  <Text accessibilityRole="header" style={styles.sectionTitle}>
                    {setup.title}
                  </Text>
                </View>
                <Text style={styles.introBody}>
                  APERÇU · Données fictives, service non raccordé
                </Text>
                {setup.fields.map(([label, value]) => (
                  <View key={label} style={styles.destinationCard}>
                    <Text style={styles.destinationTitle}>{label}</Text>
                    <Text style={styles.destinationText}>{value}</Text>
                  </View>
                ))}
                {review ? (
                  <Text accessibilityLiveRegion="polite" style={styles.introBody}>
                    Vérification terminée. Aucun envoi ni frais réel.
                  </Text>
                ) : null}
                <MotionPressable
                  accessibilityRole="button"
                  onPress={() => setReview((current) => !current)}
                  style={styles.modePill}
                >
                  <Text style={styles.modeText}>
                    {review ? "Masquer le récapitulatif" : "Voir le récapitulatif fictif"}
                  </Text>
                </MotionPressable>
              </GlassPanel>
            )}
            <MotionPressable
              accessibilityRole="button"
              accessibilityState={{ expanded: mapOpen }}
              onPress={() => setMapOpen((current) => !current)}
              style={styles.modePill}
            >
              <MansaIcon color={visual.spaces.transfers.accent} name="globe" size={20} />
              <Text style={styles.modeText}>Explorer les destinations</Text>
              <MansaIcon color={f.textSecondary} name={mapOpen ? "chevronDown" : "chevronRight"} />
            </MotionPressable>
            {mapOpen ? (
              <View style={styles.mapSection}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  Carte du monde
                </Text>
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <Svg width="100%" height={180} viewBox="0 0 720 360">
                    {worldCountries.map(({ code, name, path }) => (
                      <Path
                        key={name}
                        d={path}
                        fillRule="evenodd"
                        fill={
                          code !== null && code === destination?.code
                            ? visual.spaces.transfers.accent
                            : f.raisedSurface
                        }
                        stroke={f.textTertiary}
                        strokeWidth={0.65}
                        {...(code !== null && /^[A-Z]{2}$/u.test(code)
                          ? { onPress: () => setDestination({ code, name }) }
                          : {})}
                      />
                    ))}
                  </Svg>
                </View>
                <TextInput
                  accessibilityLabel="Rechercher une destination sur la carte"
                  placeholder="Nom ou code du pays"
                  placeholderTextColor={f.textSecondary}
                  onChangeText={setCountryQuery}
                  style={styles.mapSearch}
                  value={countryQuery}
                />
                {countryQuery.trim() === ""
                  ? null
                  : worldCountries
                      .filter(
                        ({ code, name }) =>
                          code !== null &&
                          /^[A-Z]{2}$/u.test(code) &&
                          (code === countryQuery.trim().toUpperCase() ||
                            name.toLowerCase().includes(countryQuery.trim().toLowerCase())),
                      )
                      .slice(0, 5)
                      .map(({ code, name }) =>
                        code === null ? null : (
                          <MotionPressable
                            key={name}
                            accessibilityRole="button"
                            onPress={() => {
                              setDestination({ code, name });
                              setCountryQuery("");
                            }}
                            style={styles.modePill}
                          >
                            <Text style={styles.modeText}>
                              {name} · {code}
                            </Text>
                          </MotionPressable>
                        ),
                      )}
                <Text accessibilityLiveRegion="polite" style={styles.introBody}>
                  {destination === null
                    ? "Touchez un pays pour l’explorer."
                    : `${destination.name} · ${destination.code}`}
                </Text>
                <Text style={styles.introBody}>
                  Repère géographique uniquement. La carte ne confirme ni la disponibilité d’un
                  virement ni ses frais.
                </Text>
              </View>
            ) : null}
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
              {profile === null ? null : (
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel="Copier mon identifiant Mansa"
                  onPress={() => void clipboard.copy(`@${profile.username}`)}
                  style={styles.copyButton}
                >
                  <View
                    accessible={false}
                    importantForAccessibility="no-hide-descendants"
                    style={styles.copyGlyph}
                  >
                    <View style={[styles.copySquare, styles.copyBack]} />
                    <View style={[styles.copySquare, styles.copyFront]} />
                  </View>
                </MotionPressable>
              )}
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
          {clipboard.notice === null ? null : (
            <ClipboardFeedback key={clipboard.notice.version} status={clipboard.notice.status} />
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const f = visual.foundations;
const styles = StyleSheet.create({
  setupPanel: { gap: spacing.sm },
  backdrop: { backgroundColor: colors.scrim, flex: 1, justifyContent: "flex-end" },
  dismiss: { ...StyleSheet.absoluteFill },
  sheet: {
    backgroundColor: f.canvas,
    borderColor: f.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flex: 1,
    marginHorizontal: spacing.xs,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
  },
  handle: {
    alignSelf: "center",
    backgroundColor: colors.grip,
    borderRadius: radius.pill,
    height: 5,
    marginBottom: spacing.xs,
    width: 44,
  },
  sheetHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
  },
  title: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  search: {
    alignItems: "center",
    backgroundColor: f.raisedSurface,
    borderColor: f.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    paddingHorizontal: spacing.md,
  },
  input: { color: colors.text, flex: 1, minHeight: 48 },
  searchQr: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  searchQrLabel: { color: visual.spaces.transfers.accent, fontWeight: "800" },
  content: { gap: spacing.md, padding: spacing.md },
  introBody: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 19 },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: typography.caption,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  primaryAction: {
    alignItems: "center",
    backgroundColor: f.primaryCta,
    borderColor: f.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 60,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  primaryActionIcon: {
    alignItems: "center",
    backgroundColor: "rgba(16, 18, 22, 0.06)",
    borderColor: "rgba(16, 18, 22, 0.10)",
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  actionCopy: { flex: 1, gap: 1 },
  primaryActionTitle: { color: f.primaryCtaText, fontSize: typography.body, fontWeight: "800" },
  primaryActionDetail: {
    color: f.primaryCtaText,
    fontSize: typography.caption,
    lineHeight: 17,
    opacity: 0.82,
  },
  primaryActionChevron: {
    color: f.primaryCtaText,
    fontSize: 28,
    fontWeight: "300",
    lineHeight: 28,
  },
  shortcutRail: { flexDirection: "row", gap: spacing.xs },
  shortcutCell: { flex: 1 },
  shortcut: { alignItems: "center", gap: spacing.xs, paddingVertical: spacing.xs },
  shortcutIcon: {
    alignItems: "center",
    backgroundColor: f.raisedSurface,
    borderColor: f.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  shortcutLabel: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  modeRail: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -spacing.xs },
  mapSection: {
    backgroundColor: f.surface,
    borderRadius: radius.md,
    gap: spacing.xs,
    padding: spacing.sm,
  },
  mapSearch: {
    color: f.textPrimary,
    backgroundColor: f.raisedSurface,
    borderRadius: radius.md,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
  },
  modeCell: { width: "50%", paddingHorizontal: spacing.xs },
  modePill: {
    alignItems: "center",
    borderBottomColor: f.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 48,
    paddingVertical: spacing.sm,
  },
  modeText: { color: f.textPrimary, flex: 1, fontSize: typography.caption, fontWeight: "700" },
  copyButton: {
    alignItems: "center",
    backgroundColor: f.raisedSurface,
    borderRadius: radius.md,
    justifyContent: "center",
    height: 44,
    width: 44,
  },
  copyGlyph: { height: 19, width: 19 },
  copySquare: { position: "absolute", width: 13, height: 14, borderRadius: 3, borderWidth: 1.5 },
  copyBack: { top: 0, right: 0, borderColor: f.textSecondary },
  copyFront: { bottom: 0, left: 0, backgroundColor: f.raisedSurface, borderColor: f.textPrimary },
  profileCard: {
    alignItems: "center",
    borderBottomColor: f.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: spacing.md,
    paddingVertical: spacing.sm,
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
    borderBottomColor: f.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
    minHeight: 44,
    paddingVertical: spacing.sm,
  },
  destinationTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  destinationText: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
});
