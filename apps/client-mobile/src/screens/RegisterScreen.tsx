import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { PersistedClientSession } from "../api/client-session";
import { AuthApiError, authenticationErrorMessage, register } from "../api/auth";
import { getOrCreateDeviceIdentifier } from "../api/session-storage";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { countryFlag, countryOptions } from "../config/countries";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type { OnboardingContext } from "./OnboardingScreen";

export function RegisterScreen({
  apiBaseUrl,
  environment,
  onboarding,
  onAuthenticated,
  onEditContext,
  onLogin,
}: {
  apiBaseUrl: string;
  environment: string;
  onboarding: OnboardingContext | null;
  onAuthenticated: (session: PersistedClientSession) => Promise<void>;
  onEditContext: () => void;
  onLogin: () => void;
}) {
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [accountExists, setAccountExists] = useState(false);
  const country = countryOptions.find((candidate) => candidate.code === onboarding?.countryCode);
  const passwordChecks = {
    length: password.length >= 12,
    lowercase: /[a-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    digit: /[0-9]/.test(password),
  };
  const passwordValid = Object.values(passwordChecks).every(Boolean);

  const submit = async () => {
    if (submitting.current) return;
    if (onboarding === null) {
      setError("Choisissez votre pays, votre devise et votre langue avant de créer le compte.");
      return;
    }
    if (!termsAccepted || !privacyAccepted || !passwordValid) return;
    submitting.current = true;
    setLoading(true);
    setError(null);
    setAccountExists(false);
    try {
      const session = await register(apiBaseUrl, {
        email: email.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        username: username.trim().toLowerCase(),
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
      setAccountExists(caught instanceof AuthApiError && caught.status === 409);
      setError(authenticationErrorMessage(caught, "register"));
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Text style={styles.eyebrow}>OUVERTURE DE COMPTE</Text>
        <Text accessibilityRole="header" style={styles.title}>
          Créez votre compte
        </Text>
        <Text style={styles.body}>
          Quelques informations suffisent pour commencer. Votre identité sera vérifiée dans les
          étapes suivantes.
        </Text>
      </View>
      <View style={styles.countryCard}>
        <Text style={styles.countryFlag}>
          {country === undefined ? "🌍" : countryFlag(country.code)}
        </Text>
        <View style={styles.countryCopy}>
          <Text style={styles.countryName}>
            {country?.name ?? onboarding?.countryCode ?? "Pays non défini"}
          </Text>
          <Text style={styles.countryMeta}>
            {onboarding?.currencyCode ?? "—"} · {country?.dialCode ?? "indicatif à confirmer"}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={onEditContext}
          style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}
        >
          <Text style={styles.editText}>Modifier</Text>
        </Pressable>
      </View>
      <View style={styles.formCard}>
        <Text style={styles.label}>Prénom</Text>
        <TextInput
          autoComplete="given-name"
          onChangeText={setFirstName}
          placeholder="Votre prénom"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={firstName}
        />
        <Text style={styles.label}>Nom</Text>
        <TextInput
          autoComplete="family-name"
          onChangeText={setLastName}
          placeholder="Votre nom"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={lastName}
        />
        <Text style={styles.label}>Identifiant Mansa</Text>
        <TextInput
          autoCapitalize="none"
          autoComplete="username-new"
          onChangeText={setUsername}
          placeholder="ex. amina_traore"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={username}
        />
        <Text style={styles.passwordHint}>
          Votre identifiant est visible lors d’un virement Mansa. Il contient 3 à 30 caractères
          minuscules, chiffres ou _.
        </Text>
        <Text style={styles.label}>Adresse e-mail</Text>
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
        <Text style={styles.label}>Mot de passe</Text>
        <TextInput
          autoCapitalize="none"
          autoComplete="new-password"
          onChangeText={setPassword}
          placeholder="12 caractères minimum"
          placeholderTextColor={colors.textMuted}
          secureTextEntry
          style={styles.input}
          value={password}
        />
        <Text style={styles.passwordHint}>
          Utilisez une phrase unique que vous n’employez sur aucun autre service.
        </Text>
        <View accessibilityLabel="Exigences du mot de passe" style={styles.passwordChecks}>
          <Text style={[styles.passwordCheck, passwordChecks.length && styles.passwordCheckValid]}>
            {passwordChecks.length ? "✓" : "○"} 12 caractères minimum
          </Text>
          <Text
            style={[styles.passwordCheck, passwordChecks.uppercase && styles.passwordCheckValid]}
          >
            {passwordChecks.uppercase ? "✓" : "○"} Une majuscule
          </Text>
          <Text
            style={[styles.passwordCheck, passwordChecks.lowercase && styles.passwordCheckValid]}
          >
            {passwordChecks.lowercase ? "✓" : "○"} Une minuscule
          </Text>
          <Text style={[styles.passwordCheck, passwordChecks.digit && styles.passwordCheckValid]}>
            {passwordChecks.digit ? "✓" : "○"} Un chiffre
          </Text>
        </View>
      </View>
      <View accessibilityLabel="Documents légaux à accepter" style={styles.legalCard}>
        <Text style={styles.legalTitle}>Vos accords</Text>
        <Text style={styles.legalIntro}>Lisez les documents applicables avant de continuer.</Text>
        <Pressable
          accessibilityRole="checkbox"
          disabled={loading}
          accessibilityState={{ checked: termsAccepted }}
          onPress={() => {
            setTermsAccepted((accepted) => !accepted);
          }}
          style={styles.consent}
        >
          <Text style={styles.checkbox}>{termsAccepted ? "✓" : ""}</Text>
          <Text style={styles.consentText}>J’accepte les Conditions générales.</Text>
        </Pressable>
        <Pressable
          accessibilityRole="checkbox"
          disabled={loading}
          accessibilityState={{ checked: privacyAccepted }}
          onPress={() => {
            setPrivacyAccepted((accepted) => !accepted);
          }}
          style={styles.consent}
        >
          <Text style={styles.checkbox}>{privacyAccepted ? "✓" : ""}</Text>
          <Text style={styles.consentText}>J’accepte la Politique de confidentialité.</Text>
        </Pressable>
      </View>
      <ActionButton
        accessibilityHint="Crée le compte et le wallet principal Mansa"
        disabled={
          loading ||
          email.trim().length === 0 ||
          firstName.trim().length === 0 ||
          lastName.trim().length === 0 ||
          !/^[a-z][a-z0-9_]{2,29}$/.test(username.trim()) ||
          !passwordValid ||
          !termsAccepted ||
          !privacyAccepted
        }
        onPress={() => void submit()}
      >
        {loading ? "Création…" : "Créer mon compte"}
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      {accountExists ? (
        <ActionButton
          accessibilityHint="Ouvre la connexion pour reprendre le compte déjà créé"
          disabled={loading}
          onPress={onLogin}
        >
          Me connecter à ce compte
        </ActionButton>
      ) : null}
      <ActionButton
        accessibilityHint="Revient au formulaire de connexion Mansa"
        disabled={loading}
        onPress={onLogin}
        variant="secondary"
      >
        J’ai déjà un compte
      </ActionButton>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.background,
    flexGrow: 1,
    gap: spacing.lg,
    padding: spacing.lg,
    paddingVertical: spacing.xl,
  },
  header: { gap: spacing.sm },
  eyebrow: { color: colors.accent, fontSize: 12, fontWeight: "900", letterSpacing: 2 },
  title: { color: colors.text, fontSize: 36, fontWeight: "900", letterSpacing: -1 },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  countryCard: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
  },
  countryFlag: { fontSize: 30 },
  countryCopy: { flex: 1, gap: 2 },
  countryName: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  countryMeta: { color: colors.textMuted, fontSize: typography.caption },
  editButton: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  editText: { color: colors.accent, fontSize: typography.caption, fontWeight: "800" },
  formCard: { gap: spacing.sm },
  label: {
    color: colors.text,
    fontSize: typography.caption,
    fontWeight: "800",
    marginTop: spacing.xs,
  },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  passwordHint: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  passwordChecks: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  passwordCheck: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  passwordCheckValid: { color: colors.success },
  legalCard: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
  },
  legalTitle: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  legalIntro: { color: colors.textMuted, fontSize: typography.caption },
  consent: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  checkbox: {
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    color: colors.accent,
    fontWeight: "800",
    height: 24,
    textAlign: "center",
    width: 24,
  },
  consentText: { color: colors.textMuted, flex: 1, fontSize: typography.caption, lineHeight: 20 },
  pressed: { opacity: 0.72 },
});
