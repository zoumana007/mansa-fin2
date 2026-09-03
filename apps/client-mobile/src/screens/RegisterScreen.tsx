import { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput } from "react-native";
import type { PersistedClientSession } from "../api/client-session";
import { register } from "../api/auth";
import { getOrCreateDeviceIdentifier } from "../api/session-storage";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function RegisterScreen({
  apiBaseUrl,
  environment,
  onAuthenticated,
  onLogin,
}: {
  apiBaseUrl: string;
  environment: string;
  onAuthenticated: (session: PersistedClientSession) => Promise<void>;
  onLogin: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [currencyCode, setCurrencyCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const country = countryCode.trim().toUpperCase();
    const currency = currencyCode.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(country) || !/^[A-Z]{3}$/.test(currency)) {
      setError("Vérifiez le code pays et la devise.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const session = await register(apiBaseUrl, {
        email: email.trim(),
        password,
        countryCode: country,
        currencyCode: currency,
        environment,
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
      <Text style={styles.body}>Votre wallet principal sera créé avec un solde nul.</Text>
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
      <TextInput
        autoCapitalize="characters"
        maxLength={2}
        onChangeText={setCountryCode}
        placeholder="Pays, ex. ML"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={countryCode}
      />
      <TextInput
        autoCapitalize="characters"
        maxLength={3}
        onChangeText={setCurrencyCode}
        placeholder="Devise, ex. XOF"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={currencyCode}
      />
      <ActionButton
        accessibilityHint="Crée le compte et le wallet principal Mansa"
        disabled={loading || email.trim().length === 0 || password.length < 12}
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
});
