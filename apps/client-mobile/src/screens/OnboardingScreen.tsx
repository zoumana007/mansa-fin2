import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { ActionButton } from "../components/ActionButton";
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
  const [countryCode, setCountryCode] = useState("");
  const [currencyCode, setCurrencyCode] = useState("");
  const [locale, setLocale] = useState<OnboardingContext["locale"]>("fr-FR");
  const isValid = /^[A-Z]{2}$/.test(countryCode.trim().toUpperCase()) && /^[A-Z]{3}$/.test(currencyCode.trim().toUpperCase());

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.brand}>
        Mansa
      </Text>
      <Text style={styles.title}>Votre argent, clairement.</Text>
      <Text style={styles.body}>
        Un accès sécurisé à vos services Mansa, conçu pour rester compréhensible même avec une
        connexion faible.
      </Text>
      <Text style={styles.sectionTitle}>Votre contexte</Text>
      <TextInput
        autoCapitalize="characters"
        accessibilityLabel="Code pays"
        maxLength={2}
        onChangeText={setCountryCode}
        placeholder="Pays, ex. ML"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={countryCode}
      />
      <TextInput
        autoCapitalize="characters"
        accessibilityLabel="Code devise principale"
        maxLength={3}
        onChangeText={setCurrencyCode}
        placeholder="Devise principale, ex. XOF"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={currencyCode}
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
            style={[styles.language, language.locale === locale && styles.languageActive]}
          >
            <Text style={[styles.languageText, language.locale === locale && styles.languageTextActive]}>
              {language.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <ActionButton
        accessibilityHint="Continue vers la création du compte avec le pays, la devise et la langue choisis"
        disabled={!isValid}
        onPress={() => {
          onContinue({
            countryCode: countryCode.trim().toUpperCase(),
            currencyCode: currencyCode.trim().toUpperCase(),
            locale,
          });
        }}
      >
        Créer un compte
      </ActionButton>
      <ActionButton accessibilityHint="Ouvre la connexion à un compte existant" onPress={onLogin} variant="secondary">
        J’ai déjà un compte
      </ActionButton>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.background,
    flex: 1,
    justifyContent: "center",
    padding: spacing.lg,
    gap: spacing.lg,
  },
  brand: { color: colors.primary, fontSize: typography.heading, fontWeight: "800" },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  label: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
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
});
