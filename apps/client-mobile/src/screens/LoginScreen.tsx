import { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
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
  onRecover,
}: {
  apiBaseUrl: string;
  onAuthenticated: (session: PersistedClientSession) => Promise<void>;
  onRegister: () => void;
  onRecover: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);

  const submit = async () => {
    if (submitting.current || email.trim() === "" || password === "") return;
    submitting.current = true;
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
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.select({ android: "height", ios: "padding" })}
      style={styles.viewport}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.brandRow}>
          <View accessibilityElementsHidden style={styles.brandMark}>
            <Text style={styles.brandInitial}>M</Text>
          </View>
          <Text style={styles.brand}>MANSA</Text>
        </View>
        <View style={styles.intro}>
          <Text style={styles.eyebrow}>VOTRE ESPACE PERSONNEL</Text>
          <Text accessibilityRole="header" style={styles.title}>
            Bon retour.
          </Text>
          <Text style={styles.body}>
            Connectez-vous pour retrouver votre espace Mansa sur cet appareil.
          </Text>
        </View>
        <GlassPanel accentColor={identityTheme.accent} style={styles.form}>
          <Text style={styles.label}>Adresse e-mail</Text>
          <TextInput
            accessibilityLabel="Adresse e-mail"
            editable={!loading}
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
            accessibilityLabel="Mot de passe"
            editable={!loading}
            autoCapitalize="none"
            autoComplete="current-password"
            onChangeText={setPassword}
            placeholder="Mot de passe"
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            style={styles.input}
            value={password}
          />
        </GlassPanel>
        <ActionButton
          accessibilityHint="Ouvre une session sécurisée Mansa"
          disabled={loading || email.trim().length === 0 || password.length === 0}
          onPress={() => void submit()}
        >
          {loading ? "Connexion…" : "Se connecter"}
        </ActionButton>
        {error === null ? null : <ContentState message={error} state="error" />}
        <ActionButton
          accessibilityHint="Ouvre la récupération sécurisée du compte"
          disabled={loading}
          onPress={onRecover}
          variant="secondary"
        >
          Mot de passe oublié ?
        </ActionButton>
        <ActionButton
          accessibilityHint="Ouvre le formulaire de création de compte Mansa"
          disabled={loading}
          onPress={onRegister}
          variant="secondary"
        >
          Créer un compte
        </ActionButton>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  viewport: { flex: 1 },
  container: {
    flexGrow: 1,
    gap: spacing.lg,
    justifyContent: "center",
    padding: spacing.lg,
    paddingVertical: spacing.xl,
  },
  brandRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  brandMark: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  brandInitial: { color: colors.primaryText, fontSize: typography.body, fontWeight: "900" },
  brand: { color: colors.text, fontSize: typography.caption, fontWeight: "900", letterSpacing: 3 },
  eyebrow: { color: colors.accent, fontSize: 12, fontWeight: "900", letterSpacing: 1.8 },
  intro: { gap: spacing.sm, paddingVertical: spacing.md },
  title: { color: colors.text, fontSize: 38, fontWeight: "800", letterSpacing: -1.4 },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  form: { gap: spacing.sm },
  label: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: "rgba(244, 248, 245, 0.18)",
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
});
