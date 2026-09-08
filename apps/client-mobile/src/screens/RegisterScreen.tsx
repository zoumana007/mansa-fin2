import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { PersistedClientSession } from "../api/client-session";
import { register } from "../api/auth";
import { getOrCreateDeviceIdentifier } from "../api/session-storage";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type { OnboardingContext } from "./OnboardingScreen";

export function RegisterScreen({
  apiBaseUrl,
  environment,
  onboarding,
  onAuthenticated,
  onLogin,
}: {
  apiBaseUrl: string;
  environment: string;
  onboarding: OnboardingContext | null;
  onAuthenticated: (session: PersistedClientSession) => Promise<void>;
  onLogin: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);

  const submit = async () => {
    if (onboarding === null) {
      setError("Choisissez votre pays, votre devise et votre langue avant de créer le compte.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const session = await register(apiBaseUrl, {
        email: email.trim(),
        password,
        countryCode: onboarding.countryCode,
        currencyCode: onboarding.currencyCode,
        environment,
        locale: onboarding.locale,
        legalConsents: [
          { purpose: "TERMS_OF_SERVICE", policyVersion: "mansa-terms-v1" },
          { purpose: "PRIVACY_POLICY", policyVersion: "mansa-privacy-v1" },
        ],
        deviceIdentifier: await getOrCreateDeviceIdentifier(),
      });
      setPassword("");
      await onAuthenticated(session);
    } catch (caught) {
      setPassword("");
      setError(caught instanceof Error ? caught.message : "Inscription impossible.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Créer mon compte
      </Text>
      <Text style={styles.body}>
        Votre wallet principal sera créé avec un solde nul. Pays : {onboarding?.countryCode ?? "—"} · Devise : {onboarding?.currencyCode ?? "—"}.
      </Text>
      <TextInput
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        onChangeText={setEmail}
        placeholder="nom@exemple.com"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={email}
      />
      <TextInput
        autoCapitalize="none"
        autoComplete="new-password"
        onChangeText={setPassword}
        placeholder="Mot de passe sécurisé"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        style={styles.input}
        value={password}
      />
      <View accessibilityLabel="Documents légaux à accepter" style={styles.legalSection}>
        <Text style={styles.legalTitle}>Avant de créer votre compte</Text>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: termsAccepted }}
          onPress={() => {
            setTermsAccepted((accepted) => !accepted);
          }}
          style={styles.consent}
        >
          <Text style={styles.checkbox}>{termsAccepted ? "✓" : ""}</Text>
          <Text style={styles.consentText}>J’accepte les Conditions générales (version mansa-terms-v1).</Text>
        </Pressable>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: privacyAccepted }}
          onPress={() => {
            setPrivacyAccepted((accepted) => !accepted);
          }}
          style={styles.consent}
        >
          <Text style={styles.checkbox}>{privacyAccepted ? "✓" : ""}</Text>
          <Text style={styles.consentText}>
            J’accepte la Politique de confidentialité (version mansa-privacy-v1).
          </Text>
        </Pressable>
      </View>
      <ActionButton
        accessibilityHint="Crée le compte et le wallet principal Mansa"
        disabled={
          loading ||
          email.trim().length === 0 ||
          password.length < 12 ||
          !termsAccepted ||
          !privacyAccepted
        }
        onPress={() => void submit()}
      >
        {loading ? "Création…" : "Créer mon compte"}
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      <ActionButton
        accessibilityHint="Revient au formulaire de connexion Mansa"
        onPress={onLogin}
        variant="secondary"
      >
        J’ai déjà un compte
      </ActionButton>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  legalSection: { gap: spacing.sm },
  legalTitle: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  consent: { alignItems: "flex-start", flexDirection: "row", gap: spacing.sm },
  checkbox: {
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.accent,
    fontWeight: "800",
    height: 24,
    textAlign: "center",
    width: 24,
  },
  consentText: { color: colors.textMuted, flex: 1, fontSize: typography.caption, lineHeight: 20 },
});
