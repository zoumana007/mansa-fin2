import { useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
} from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import {
  AuthApiError,
  completePasswordRecovery,
  startPasswordRecovery,
  verifyPasswordRecovery,
} from "../api/auth";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";

type Step = "email" | "code" | "password";

export function PasswordRecoveryScreen({
  apiBaseUrl,
  onLogin,
}: {
  apiBaseUrl: string;
  onLogin: () => void;
}) {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [recoveryToken, setRecoveryToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const verificationAttempt = useRef<{ challengeId: string; code: string; id: string } | null>(
    null,
  );

  const restart = () => {
    setChallengeId(null);
    setRecoveryToken(null);
    setCode("");
    setPassword("");
    setMessage(null);
    setError(null);
    verificationAttempt.current = null;
    setStep("email");
  };

  const request = async () => {
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const result = await startPasswordRecovery(apiBaseUrl, email);
      setChallengeId(result.challengeId);
      setMessage(
        "Si cette adresse correspond à un compte Mansa, vous recevrez un code de récupération.",
      );
      setStep("code");
    } catch {
      setError("La récupération est indisponible pour le moment. Réessayez plus tard.");
    } finally {
      setLoading(false);
    }
  };
  const verify = async () => {
    if (challengeId === null) return;
    setLoading(true);
    setError(null);
    try {
      let attempt = verificationAttempt.current;
      if (attempt?.challengeId !== challengeId || attempt.code !== code) {
        attempt = { challengeId, code, id: `recovery_${randomUUID()}` };
        verificationAttempt.current = attempt;
      }
      const result = await verifyPasswordRecovery(apiBaseUrl, {
        challengeId,
        code,
        verificationRequestId: attempt.id,
      });
      verificationAttempt.current = null;
      setRecoveryToken(result.recoveryToken);
      setCode("");
      setStep("password");
    } catch (caught) {
      setError(
        caught instanceof AuthApiError
          ? caught.status === 429
            ? "Trop de tentatives. Patientez avant de réessayer."
            : "Code invalide ou expiré. Vérifiez le code ou demandez-en un nouveau."
          : "Vérification non confirmée. Réessayez avec le même code.",
      );
    } finally {
      setLoading(false);
    }
  };
  const complete = async () => {
    if (recoveryToken === null) return;
    setLoading(true);
    setError(null);
    try {
      await completePasswordRecovery(apiBaseUrl, { recoveryToken, password });
      setPassword("");
      setMessage("Mot de passe modifié. Connectez-vous avec votre nouveau mot de passe.");
      setStep("email");
      setRecoveryToken(null);
      setChallengeId(null);
    } catch {
      setError(
        "La réinitialisation n’a pas pu être confirmée. Essaie de te connecter avec le nouveau mot de passe avant de demander un autre code.",
      );
    } finally {
      setLoading(false);
    }
  };
  const submit = async () => {
    if (pending.current) return;
    pending.current = true;
    try {
      if (step === "email") await request();
      else if (step === "code") await verify();
      else await complete();
    } finally {
      pending.current = false;
    }
  };
  const title =
    step === "email"
      ? "Récupérer l’accès"
      : step === "code"
        ? "Vérifier le code"
        : "Nouveau mot de passe";
  return (
    <KeyboardAvoidingView
      behavior={Platform.select({ android: "height", ios: "padding" })}
      style={styles.viewport}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <Text style={styles.body}>
          Nous protégeons votre compte : le code et le lien de récupération expirent rapidement.
        </Text>
        <GlassPanel style={styles.form}>
          {step === "email" ? (
            <>
              <Text style={styles.label}>Adresse e-mail</Text>
              <TextInput
                accessibilityLabel="Adresse e-mail de récupération"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                editable={!loading}
                onChangeText={setEmail}
                placeholder="nom@exemple.com"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                value={email}
              />
            </>
          ) : null}
          {step === "code" ? (
            <>
              <Text style={styles.label}>Code reçu</Text>
              <TextInput
                accessibilityLabel="Code de récupération"
                autoComplete="one-time-code"
                keyboardType="number-pad"
                maxLength={6}
                editable={!loading}
                onChangeText={(value) => {
                  setCode(value.replace(/\D/g, "").slice(0, 6));
                }}
                placeholder="000000"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                value={code}
              />
            </>
          ) : null}
          {step === "password" ? (
            <>
              <Text style={styles.label}>Nouveau mot de passe</Text>
              <TextInput
                accessibilityLabel="Nouveau mot de passe"
                autoComplete="new-password"
                editable={!loading}
                onChangeText={setPassword}
                placeholder="12 caractères, majuscule, minuscule, chiffre"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                style={styles.input}
                value={password}
              />
            </>
          ) : null}
        </GlassPanel>
        {message === null ? null : <ContentState message={message} state="empty" />}
        {error === null ? null : <ContentState message={error} state="error" />}
        <ActionButton
          accessibilityHint="Continue le parcours de récupération"
          disabled={
            loading ||
            (step === "email"
              ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
              : step === "code"
                ? !/^\d{6}$/.test(code)
                : password.length < 12 ||
                  !/[A-Z]/.test(password) ||
                  !/[a-z]/.test(password) ||
                  !/\d/.test(password))
          }
          onPress={() => void submit()}
        >
          {loading
            ? "Vérification…"
            : step === "email"
              ? "Recevoir un code"
              : step === "code"
                ? "Vérifier le code"
                : "Modifier le mot de passe"}
        </ActionButton>
        {step === "email" ? null : (
          <ActionButton
            accessibilityHint="Revient à l’adresse de récupération pour demander un autre code"
            disabled={loading}
            onPress={restart}
            variant="secondary"
          >
            Demander un nouveau code
          </ActionButton>
        )}
        <ActionButton
          accessibilityHint="Retourne à l’écran de connexion"
          disabled={loading}
          onPress={onLogin}
          variant="secondary"
        >
          Retour à la connexion
        </ActionButton>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
const styles = StyleSheet.create({
  viewport: { flex: 1 },
  container: { flexGrow: 1, gap: spacing.lg, justifyContent: "center", padding: spacing.lg },
  title: { color: colors.text, fontSize: 34, fontWeight: "800", letterSpacing: -1 },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 23 },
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
