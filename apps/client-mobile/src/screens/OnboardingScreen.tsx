import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import { ActionButton } from "../components/ActionButton";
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
  { label: "UN SEUL ESPACE", title: "Votre quotidien financier, avec clarté.", body: "Envoyez, payez et suivez vos projets sans perdre l’essentiel.", icon: "transfer" },
  { label: "VOS PRIORITÉS", title: "L’essentiel d’abord.", body: "Cartes, épargne, analyses et services restent accessibles sans surcharge.", icon: "finance" },
  { label: "CONFIANCE", title: "Vous gardez le contrôle.", body: "Chaque étape importante reste claire, vérifiable et protégée.", icon: "profile" },
];
const languages: { locale: OnboardingContext["locale"]; label: string }[] = [
  { locale: "fr-FR", label: "Français" }, { locale: "bm-ML", label: "Bamanankan" },
  { locale: "en", label: "English" }, { locale: "ar", label: "العربية" },
];

export function OnboardingScreen({ onContinue, onLogin }: { onContinue: (context: OnboardingContext) => void; onLogin: () => void }) {
  const [country, setCountry] = useState(defaultCountryOption);
  const [locale, setLocale] = useState<OnboardingContext["locale"]>("fr-FR");
  const [step, setStep] = useState(0);
  const configuring = step === stories.length;
  const story = stories[Math.min(step, stories.length - 1)] ?? stories[0] ?? {
    body: "",
    icon: "home" as MansaIconName,
    label: "",
    title: "",
  };
  const advance = () => {
    if (configuring) onContinue({ countryCode: country.code, currencyCode: country.currencyCode, locale });
    else setStep((value) => value + 1);
  };

  return <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
    <View style={styles.topRow}>
      <View style={styles.brandRow}><View accessibilityElementsHidden style={styles.brandMark}><Text style={styles.brandInitial}>M</Text></View><Text accessibilityRole="header" style={styles.brand}>MANSA</Text></View>
      <Pressable accessibilityRole="button" onPress={onLogin} style={styles.loginLink}><Text style={styles.loginText}>Connexion</Text></Pressable>
    </View>
    {configuring ? <GlassPanel accentColor={clientSpaceThemes.home.accent} style={styles.configuration}>
      <Text style={styles.kicker}>PERSONNALISER MANSA</Text><Text accessibilityRole="header" style={styles.title}>Commençons par votre pays.</Text>
      <Text style={styles.body}>Votre devise, votre indicatif et les services disponibles seront adaptés avant la création du compte.</Text>
      <Text style={styles.fieldLabel}>Pays de résidence</Text><CountryPicker onSelect={setCountry} selected={country} />
      <Text style={styles.fieldLabel}>Langue</Text><View accessibilityRole="radiogroup" style={styles.languageList}>{languages.map((language) => {
        const selected = language.locale === locale;
        return <MotionPressable accessibilityRole="radio" accessibilityState={{ selected }} key={language.locale} onPress={() => { setLocale(language.locale); }} style={[styles.language, selected ? styles.languageActive : null]}><Text style={[styles.languageText, selected ? styles.languageTextActive : null]}>{language.label}</Text></MotionPressable>;
      })}</View>
    </GlassPanel> : <View style={styles.story}>
      <View style={styles.illustration}><View style={[styles.orb, styles.orbBack]} /><View style={[styles.orb, styles.orbFront]} /><View style={styles.iconOrb}><MansaIcon color={colors.primary} name={story.icon} size={43} /></View></View>
      <Text style={styles.kicker}>{story.label}</Text><Text accessibilityRole="header" style={styles.title}>{story.title}</Text><Text style={styles.body}>{story.body}</Text>
    </View>}
    <View style={styles.footer}><View accessibilityLabel={`Étape ${String(step + 1)} sur 4`} style={styles.steps}>{Array.from({ length: 4 }, (_, index) => <View key={index} style={[styles.step, index === step ? styles.stepActive : null]} />)}</View>
      <ActionButton accessibilityHint={configuring ? "Continue vers la création sécurisée du compte" : "Continue la présentation de Mansa"} onPress={advance}>{configuring ? "Créer mon compte" : "Continuer"}</ActionButton>
      {step === 0 ? null : <Pressable accessibilityRole="button" onPress={() => { setStep((value) => Math.max(0, value - 1)); }} style={styles.backLink}><Text style={styles.backText}>Retour</Text></Pressable>}
    </View>
    <Text style={styles.legalHint}>Les services accessibles dépendent de votre pays, de la réglementation et des partenaires activés par Mansa.</Text>
  </ScrollView>;
}

const styles = StyleSheet.create({
  container: { backgroundColor: colors.background, flexGrow: 1, gap: spacing.lg, padding: spacing.lg, paddingVertical: spacing.xl },
  topRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" }, brandRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  brandMark: { alignItems: "center", backgroundColor: colors.primary, borderRadius: radius.pill, height: 36, justifyContent: "center", width: 36 }, brandInitial: { color: colors.primaryText, fontSize: 19, fontWeight: "900" }, brand: { color: colors.text, fontSize: typography.caption, fontWeight: "900", letterSpacing: 3 },
  loginLink: { padding: spacing.sm }, loginText: { color: colors.accent, fontSize: typography.caption, fontWeight: "800" },
  story: { flex: 1, gap: spacing.md, justifyContent: "center", minHeight: 410 }, illustration: { alignItems: "center", height: 235, justifyContent: "center" }, orb: { borderRadius: radius.pill, position: "absolute" }, orbBack: { backgroundColor: "rgba(123, 216, 195, 0.14)", height: 204, transform: [{ translateX: -30 }, { translateY: -10 }], width: 204 }, orbFront: { backgroundColor: "rgba(210, 174, 115, 0.18)", height: 160, transform: [{ translateX: 38 }, { translateY: 31 }], width: 160 }, iconOrb: { alignItems: "center", backgroundColor: colors.surfaceGlass, borderColor: colors.border, borderRadius: radius.pill, borderWidth: 1, height: 112, justifyContent: "center", width: 112 },
  configuration: { gap: spacing.md, marginTop: spacing.xl }, kicker: { color: colors.accent, fontSize: 12, fontWeight: "900", letterSpacing: 1.8 }, title: { color: colors.text, fontSize: 35, fontWeight: "800", letterSpacing: -1.2, lineHeight: 40 }, body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 25 }, fieldLabel: { color: colors.text, fontSize: typography.caption, fontWeight: "800", marginTop: spacing.xs }, languageList: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }, language: { borderColor: colors.border, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }, languageActive: { backgroundColor: "rgba(123, 216, 195, 0.12)", borderColor: colors.accent }, languageText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" }, languageTextActive: { color: colors.text },
  footer: { gap: spacing.md }, steps: { alignItems: "center", flexDirection: "row", gap: spacing.xs, justifyContent: "center" }, step: { backgroundColor: colors.border, borderRadius: radius.pill, height: 6, width: 6 }, stepActive: { backgroundColor: colors.primary, width: 26 }, backLink: { alignSelf: "center", padding: spacing.sm }, backText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" }, legalHint: { color: colors.textMuted, fontSize: 12, lineHeight: 18, textAlign: "center" },
});
