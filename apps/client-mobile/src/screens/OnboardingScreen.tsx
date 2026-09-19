import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ActionButton } from "../components/ActionButton";
import { CountryPicker } from "../components/CountryPicker";
import { defaultCountryOption } from "../config/countries";
import { colors, radius, spacing, typography } from "../theme/tokens";

export interface OnboardingContext {
  countryCode: string;
  currencyCode: string;
  locale: "fr-FR" | "bm-ML" | "en" | "ar";
}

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

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.brandRow}>
        <View accessibilityElementsHidden style={styles.brandMark}>
          <Text style={styles.brandInitial}>M</Text>
        </View>
        <Text accessibilityRole="header" style={styles.brand}>
          MANSA
        </Text>
      </View>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>BIENVENUE</Text>
        <Text style={styles.title}>Votre argent, clairement.</Text>
        <Text style={styles.body}>
          Un compte sécurisé, pensé pour envoyer, payer, épargner et piloter votre argent
          simplement.
        </Text>
      </View>
      <View style={styles.contextCard}>
        <Text style={styles.sectionTitle}>Commençons par vous</Text>
        <Text style={styles.helper}>
          Confirmez votre pays. La devise et l’indicatif seront adaptés automatiquement.
        </Text>
        <Text style={styles.label}>Pays de résidence</Text>
        <CountryPicker
          onSelect={(selectedCountry) => {
            setCountry(selectedCountry);
          }}
          selected={country}
        />
        <Text style={styles.label}>Langue</Text>
        <View accessibilityRole="radiogroup" style={styles.languageList}>
          {languages.map((language) => (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected: language.locale === locale }}
              key={language.locale}
              onPress={() => {
                setLocale(language.locale);
              }}
              style={({ pressed }) => [
                styles.language,
                language.locale === locale && styles.languageActive,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.languageText,
                  language.locale === locale && styles.languageTextActive,
                ]}
              >
                {language.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={styles.actions}>
        <ActionButton
          accessibilityHint="Continue vers la création du compte avec le pays, la devise et la langue choisis"
          onPress={() => {
            onContinue({ countryCode: country.code, currencyCode: country.currencyCode, locale });
          }}
        >
          Créer un compte
        </ActionButton>
        <ActionButton
          accessibilityHint="Ouvre la connexion à un compte existant"
          onPress={onLogin}
          variant="secondary"
        >
          J’ai déjà un compte
        </ActionButton>
      </View>
      <Text style={styles.legalHint}>
        Les services accessibles dépendent du pays, de la réglementation et des partenaires
        disponibles.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.background,
    flexGrow: 1,
    justifyContent: "space-between",
    padding: spacing.lg,
    paddingVertical: spacing.xl,
    gap: spacing.xl,
  },
  brandRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  brandMark: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  brandInitial: { color: colors.primaryText, fontSize: 19, fontWeight: "900" },
  brand: { color: colors.text, fontSize: 17, fontWeight: "900", letterSpacing: 3 },
  hero: { gap: spacing.sm },
  eyebrow: { color: colors.accent, fontSize: 12, fontWeight: "900", letterSpacing: 2 },
  title: {
    color: colors.text,
    fontSize: 38,
    fontWeight: "900",
    letterSpacing: -1.2,
    lineHeight: 43,
  },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 25 },
  contextCard: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg,
  },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  helper: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  label: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  languageList: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  language: {
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  languageActive: { backgroundColor: colors.surfaceRaised, borderColor: colors.primary },
  languageText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  languageTextActive: { color: colors.text },
  pressed: { opacity: 0.72 },
  actions: { gap: spacing.sm },
  legalHint: { color: colors.textMuted, fontSize: 12, lineHeight: 18, textAlign: "center" },
});
