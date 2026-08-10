import { ActionButton, colors, ContentState, radius, spacing, typography } from "@mansa/mobile-ui";
import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import type { PersistedAgentSession } from "../api/agent-session";
import { loginAgent } from "../api/auth";
import { getOrCreateAgentDeviceIdentifier } from "../api/session-storage";

export function AgentLoginScreen({
  apiBaseUrl,
  onAuthenticated,
}: {
  apiBaseUrl: string;
  onAuthenticated: (session: PersistedAgentSession) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setLoading(true);
    setError(null);
    try {
      const session = await loginAgent(apiBaseUrl, {
        email: email.trim(),
        password,
        deviceIdentifier: await getOrCreateAgentDeviceIdentifier(),
      });
      setPassword("");
      await onAuthenticated(session);
    } catch (caught) {
      setPassword("");
      setError(caught instanceof Error ? caught.message : "Connexion Agent impossible.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Connexion Agent
      </Text>
      <Text style={styles.body}>
        Seuls les comptes rattachés à un point de service Mansa peuvent accéder aux opérations cash.
      </Text>
      <TextInput
        accessibilityLabel="Adresse e-mail Agent"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        onChangeText={setEmail}
        placeholder="agent@exemple.com"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={email}
      />
      <TextInput
        accessibilityLabel="Mot de passe Agent"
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
        accessibilityHint="Vérifie le compte et l’enrôlement Agent"
        disabled={loading || email.trim().length === 0 || password.length === 0}
        onPress={() => void submit()}
      >
        {loading ? "Connexion…" : "Se connecter"}
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: spacing.lg, padding: spacing.lg },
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
