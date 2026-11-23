import { useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  Vibration,
  View,
  useWindowDimensions,
} from "react-native";
import { GlassPanel, MotionPressable, useReducedMotion } from "@mansa/mobile-ui";
import { ActionButton } from "../components/ActionButton";
import { useClientMotionSettings } from "../components/ClientMotionPreferences";
import { CountryPicker } from "../components/CountryPicker";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { defaultCountryOption } from "../config/countries";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

export interface OnboardingContext {
  countryCode: string;
  currencyCode: string;
  locale: "fr-FR" | "bm-ML" | "en" | "ar";
}

const stories: readonly { body: string; icon: MansaIconName; label: string; title: string }[] = [
  {
    label: "UN SEUL ESPACE",
    title: "Ce qui compte, à portée de main.",
    body: "Envoyez, recevez, payez et suivez vos projets avec une vue qui reste claire.",
    icon: "transfer",
  },
  {
    label: "VOTRE RYTHME",
    title: "Vos décisions, sans détour.",
    body: "Cartes, épargne, crédit et projets restent reliés sans vous ralentir.",
    icon: "finance",
  },
  {
    label: "VOTRE CONTRÔLE",
    title: "La confiance se voit.",
    body: "Les étapes importantes restent explicites. Vos réglages restent les vôtres.",
    icon: "profile",
  },
];
const languages: { locale: OnboardingContext["locale"]; label: string }[] = [
  { locale: "fr-FR", label: "Français" },
  { locale: "bm-ML", label: "Bamanankan" },
  { locale: "en", label: "English" },
  { locale: "ar", label: "العربية" },
];

export function OnboardingScreen({
  onContinue,
  onLogin,
}: {
  onContinue: (context: OnboardingContext) => void;
  onLogin: () => void;
}) {
  const [country, setCountry] = useState(defaultCountryOption);
  const [locale, setLocale] = useState<OnboardingContext["locale"]>("fr-FR");
  const [step, setStep] = useState(0);
  const pages = useRef<ScrollView>(null);
  const { width } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const vibration = useClientMotionSettings()?.preferences.vibration === true;
  const configuring = step === stories.length;
  const selectStep = (next: number, options: { animated?: boolean; feedback?: boolean } = {}) => {
    const bounded = Math.max(0, Math.min(stories.length, next));
    pages.current?.scrollTo({
      animated: !reducedMotion && (options.animated ?? true),
      x: bounded * width,
      y: 0,
    });
    setStep(bounded);
    if (vibration && (options.feedback ?? true)) {
      Vibration.vibrate(8);
    }
  };
  const advance = () => {
    if (configuring)
      onContinue({ countryCode: country.code, currencyCode: country.currencyCode, locale });
    else selectStep(step + 1);
  };

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View accessibilityElementsHidden style={styles.brandMark}>
            <Text style={styles.brandInitial}>M</Text>
          </View>
          <Text accessibilityRole="header" style={styles.brand}>
            MANSA
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onLogin} style={styles.loginLink}>
          <Text style={styles.loginText}>Connexion</Text>
        </Pressable>
      </View>
      <ScrollView
        accessibilityLabel="Présentation de Mansa"
        decelerationRate="fast"
        horizontal
        onMomentumScrollEnd={(event) => {
          setStep(Math.round(event.nativeEvent.contentOffset.x / width));
        }}
        pagingEnabled
        ref={pages}
        showsHorizontalScrollIndicator={false}
        style={styles.pager}
      >
        {stories.map((story) => (
          <View key={story.label} style={[styles.page, { width }]}>
            <View style={styles.story}>
              <View style={styles.illustration}>
                <View style={[styles.orb, styles.orbBack]} />
                <View style={[styles.orb, styles.orbFront]} />
                <View style={styles.iconOrb}>
                  <MansaIcon color={colors.primary} name={story.icon} size={43} />
                </View>
              </View>
              <Text style={styles.kicker}>{story.label}</Text>
              <Text accessibilityRole="header" style={styles.title}>
                {story.title}
              </Text>
              <Text style={styles.body}>{story.body}</Text>
            </View>
          </View>
        ))}
        <View style={[styles.page, { width }]}>
          <GlassPanel accentColor={clientSpaceThemes.home.accent} style={styles.configuration}>
            <Text style={styles.kicker}>PERSONNALISER MANSA</Text>
            <Text accessibilityRole="header" style={styles.title}>
              Commençons par votre pays.
            </Text>
            <Text style={styles.body}>
              Votre devise, votre indicatif et les services disponibles seront adaptés avant la
              création du compte.
            </Text>
            <Text style={styles.fieldLabel}>Pays de résidence</Text>
            <CountryPicker onSelect={setCountry} selected={country} />
            <Text style={styles.fieldLabel}>Langue</Text>
            <View accessibilityRole="radiogroup" style={styles.languageList}>
              {languages.map((language) => {
                const selected = language.locale === locale;
                return (
                  <MotionPressable
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    key={language.locale}
                    onPress={() => {
                      setLocale(language.locale);
                      if (vibration) Vibration.vibrate(8);
                    }}
                    style={[styles.language, selected ? styles.languageActive : null]}
                  >
                    <Text
                      style={[styles.languageText, selected ? styles.languageTextActive : null]}
                    >
                      {language.label}
                    </Text>
                  </MotionPressable>
                );
              })}
            </View>
          </GlassPanel>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <OnboardingProgress step={step} onSelect={selectStep} />
        <ActionButton
          accessibilityHint={
            configuring
              ? "Continue vers la création sécurisée du compte"
              : "Continue la présentation de Mansa"
          }
          onPress={advance}
        >
          {configuring ? "Créer mon compte" : "Continuer"}
        </ActionButton>
        {step === 0 ? null : (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              selectStep(step - 1);
            }}
            style={styles.backLink}
          >
            <Text style={styles.backText}>Retour</Text>
          </Pressable>
        )}
      </View>
      <Text style={styles.legalHint}>
        Les services accessibles dépendent de votre pays, de la réglementation et des partenaires
        activés par Mansa.
      </Text>
    </View>
  );
}

function OnboardingProgress({
  onSelect,
  step,
}: {
  onSelect: (step: number, options?: { animated?: boolean; feedback?: boolean }) => void;
  step: number;
}) {
  const [trackWidth, setTrackWidth] = useState(0);
  const lastStep = useRef(step);
  const pageFromPosition = (position: number) =>
    trackWidth <= 0 ? step : Math.max(0, Math.min(3, Math.round((position / trackWidth) * 3)));
  const moveTo = (position: number, final = false) => {
    const next = pageFromPosition(position);
    if (lastStep.current !== next || final) {
      lastStep.current = next;
      onSelect(next, { animated: final, feedback: final || next !== step });
    }
  };
  return (
    <View
      accessibilityActions={[
        { name: "increment", label: "Étape suivante" },
        { name: "decrement", label: "Étape précédente" },
      ]}
      accessibilityHint="Faites glisser le repère pour parcourir la présentation"
      accessibilityLabel="Progression de la présentation Mansa"
      accessibilityRole="adjustable"
      accessibilityValue={{
        max: 4,
        min: 1,
        now: step + 1,
        text: `Étape ${String(step + 1)} sur 4`,
      }}
      onAccessibilityAction={(event) => {
        onSelect(event.nativeEvent.actionName === "increment" ? step + 1 : step - 1);
      }}
      onLayout={(event) => {
        setTrackWidth(event.nativeEvent.layout.width);
      }}
      onMoveShouldSetResponder={() => true}
      onResponderMove={(event) => {
        moveTo(event.nativeEvent.locationX);
      }}
      onResponderRelease={(event) => {
        moveTo(event.nativeEvent.locationX, true);
      }}
      onStartShouldSetResponder={() => true}
      style={styles.progressTrack}
    >
      {Array.from({ length: 4 }, (_, index) => (
        <View
          key={index}
          style={[styles.progressDot, index === step ? styles.progressDotActive : null]}
        />
      ))}
      <View
        pointerEvents="none"
        style={[styles.progressThumb, { left: (step / 3) * Math.max(0, trackWidth - 22) }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.background,
    flex: 1,
    gap: spacing.lg,
    paddingVertical: spacing.xl,
  },
  pager: { flex: 1 },
  page: { paddingHorizontal: spacing.lg },
  topRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  brandRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  brandMark: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  brandInitial: { color: colors.primaryText, fontSize: 19, fontWeight: "900" },
  brand: { color: colors.text, fontSize: typography.caption, fontWeight: "900", letterSpacing: 3 },
  loginLink: { padding: spacing.sm },
  loginText: { color: colors.accent, fontSize: typography.caption, fontWeight: "800" },
  story: { flex: 1, gap: spacing.md, justifyContent: "center", minHeight: 410 },
  illustration: { alignItems: "center", height: 235, justifyContent: "center" },
  orb: { borderRadius: radius.pill, position: "absolute" },
  orbBack: {
    backgroundColor: colors.surfaceRaised,
    height: 204,
    transform: [{ translateX: -30 }, { translateY: -10 }],
    width: 204,
  },
  orbFront: {
    backgroundColor: clientSpaceThemes.home.glow,
    height: 160,
    transform: [{ translateX: 38 }, { translateY: 31 }],
    width: 160,
  },
  iconOrb: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 112,
    justifyContent: "center",
    width: 112,
  },
  configuration: { gap: spacing.md, marginTop: spacing.xl },
  kicker: { color: colors.accent, fontSize: 12, fontWeight: "900", letterSpacing: 1.8 },
  title: {
    color: colors.text,
    fontSize: 35,
    fontWeight: "800",
    letterSpacing: -1.2,
    lineHeight: 40,
  },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 25 },
  fieldLabel: {
    color: colors.text,
    fontSize: typography.caption,
    fontWeight: "800",
    marginTop: spacing.xs,
  },
  languageList: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  language: {
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  languageActive: { backgroundColor: colors.surfaceRaised, borderColor: colors.accent },
  languageText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  languageTextActive: { color: colors.text },
  footer: { gap: spacing.md, paddingHorizontal: spacing.lg },
  progressTrack: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "rgba(244, 248, 245, 0.08)",
    borderColor: "rgba(244, 248, 245, 0.14)",
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    height: 30,
    justifyContent: "space-between",
    paddingHorizontal: 10,
    width: 148,
  },
  progressDot: {
    backgroundColor: "rgba(244, 248, 245, 0.23)",
    borderRadius: radius.pill,
    height: 6,
    width: 6,
  },
  progressDotActive: { backgroundColor: colors.primary },
  progressThumb: {
    backgroundColor: clientSpaceThemes.home.glow,
    borderColor: colors.accent,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 22,
    position: "absolute",
    top: 3,
    width: 22,
  },
  backLink: { alignSelf: "center", padding: spacing.sm },
  backText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  legalHint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: spacing.xl,
    textAlign: "center",
  },
});
