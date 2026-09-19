import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import type { PersistedClientSession } from "../api/client-session";
import { authenticationErrorMessage, login } from "../api/auth";
import { getOrCreateDeviceIdentifier } from "../api/session-storage";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const identityTheme = clientSpaceThemes.home;

export function LoginScreen({
  apiBaseUrl,
  onAuthenticated,
  onRegister,
}: {
  apiBaseUrl: string;
  onAuthenticated: (session: PersistedClientSession) => Promise<void>;
  onRegister: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setLoading(true);
    setError(null);
    try {
      const session = await login(apiBaseUrl, {
        email: email.trim(),
        password,
        deviceIdentifier: await getOrCreateDeviceIdentifier(),
      });
      setPassword("");
      await onAuthenticated(session);
    } catch (caught) {
      setPassword("");
      setError(authenticationErrorMessage(caught, "login"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <GlassPanel accentColor={identityTheme.accent} style={styles.intro}>
        <Text accessibilityRole="header" style={styles.title}>
          Connexion
        </Text>
        <Text style={styles.body}>Accédez à votre espace Mansa depuis cet appareil.</Text>
      </GlassPanel>
      <TextInput
        accessibilityLabel="Adresse e-mail"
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
        accessibilityLabel="Mot de passe"
        autoCapitalize="none"
        autoComplete="current-password"
        onChangeText={setPassword}
        placeholder="Mot de passe"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        style={styles.input}
        value={password}
      />
      <ActionButton
        accessibilityHint="Ouvre une session sécurisée Mansa"
        disabled={loading || email.trim().length === 0 || password.length === 0}
        onPress={() => void submit()}
      >
        {loading ? "Connexion…" : "Se connecter"}
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      <ActionButton
        accessibilityHint="Ouvre le formulaire de création de compte Mansa"
        onPress={onRegister}
        variant="secondary"
      >
        Créer un compte
      </ActionButton>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: identityTheme.accent,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  intro: { gap: spacing.sm },
});
