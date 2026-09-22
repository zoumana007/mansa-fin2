import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import { AuthApiError, completePasswordRecovery, startPasswordRecovery, verifyPasswordRecovery } from "../api/auth";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";

type Step = "email" | "code" | "password";

export function PasswordRecoveryScreen({ apiBaseUrl, onLogin }: { apiBaseUrl: string; onLogin: () => void }) {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [recoveryToken, setRecoveryToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const request = async () => {
    setLoading(true); setError(null); setMessage(null);
    try {
      const result = await startPasswordRecovery(apiBaseUrl, email);
      if (result.challengeId === undefined) {
        setMessage("Si cette adresse correspond à un compte Mansa, un code de récupération sera envoyé.");
        return;
      }
      setChallengeId(result.challengeId);
      setMessage(`Code envoyé à ${result.maskedContact ?? "votre adresse e-mail"}.`);
      setStep("code");
    } catch {
      setError("La récupération est indisponible pour le moment. Réessayez plus tard.");
    } finally { setLoading(false); }
  };
  const verify = async () => {
    if (challengeId === null) return;
    setLoading(true); setError(null);
    try {
      const result = await verifyPasswordRecovery(apiBaseUrl, { challengeId, code, verificationRequestId: `recovery_${String(Date.now())}_${Math.random().toString(36).slice(2, 12)}` });
      setRecoveryToken(result.recoveryToken); setCode(""); setStep("password");
    } catch (caught) {
      setError(caught instanceof AuthApiError && caught.status === 429 ? "Trop de tentatives. Patientez avant de réessayer." : "Code invalide ou expiré. Demandez un nouveau code.");
    } finally { setLoading(false); }
  };
  const complete = async () => {
    if (recoveryToken === null) return;
    setLoading(true); setError(null);
    try {
      await completePasswordRecovery(apiBaseUrl, { recoveryToken, password });
      setPassword(""); setMessage("Mot de passe modifié. Connectez-vous avec votre nouveau mot de passe."); setStep("email"); setRecoveryToken(null); setChallengeId(null);
    } catch {
      setError("La réinitialisation n’a pas pu être confirmée. Recommencez la récupération.");
    } finally { setLoading(false); }
  };
  const title = step === "email" ? "Récupérer l’accès" : step === "code" ? "Vérifier le code" : "Nouveau mot de passe";
  return <KeyboardAvoidingView behavior={Platform.select({ android: "height", ios: "padding" })} style={styles.viewport}>
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Text style={styles.body}>Nous protégeons votre compte : le code et le lien de récupération expirent rapidement.</Text>
      <GlassPanel style={styles.form}>
        {step === "email" ? <><Text style={styles.label}>Adresse e-mail</Text><TextInput accessibilityLabel="Adresse e-mail de récupération" autoCapitalize="none" autoComplete="email" keyboardType="email-address" onChangeText={setEmail} placeholder="nom@exemple.com" placeholderTextColor={colors.textMuted} style={styles.input} value={email} /></> : null}
        {step === "code" ? <><Text style={styles.label}>Code reçu</Text><TextInput accessibilityLabel="Code de récupération" autoComplete="one-time-code" keyboardType="number-pad" maxLength={6} onChangeText={setCode} placeholder="000000" placeholderTextColor={colors.textMuted} style={styles.input} value={code} /></> : null}
        {step === "password" ? <><Text style={styles.label}>Nouveau mot de passe</Text><TextInput accessibilityLabel="Nouveau mot de passe" autoComplete="new-password" onChangeText={setPassword} placeholder="12 caractères, majuscule, minuscule, chiffre" placeholderTextColor={colors.textMuted} secureTextEntry style={styles.input} value={password} /></> : null}
      </GlassPanel>
      {message === null ? null : <ContentState message={message} state="empty" />}
      {error === null ? null : <ContentState message={error} state="error" />}
      <ActionButton accessibilityHint="Continue le parcours de récupération" disabled={loading || (step === "email" ? email.trim().length === 0 : step === "code" ? code.length !== 6 : password.length < 12)} onPress={() => void (step === "email" ? request() : step === "code" ? verify() : complete())}>{loading ? "Vérification…" : step === "email" ? "Recevoir un code" : step === "code" ? "Vérifier le code" : "Modifier le mot de passe"}</ActionButton>
      <ActionButton accessibilityHint="Retourne à l’écran de connexion" onPress={onLogin} variant="secondary">Retour à la connexion</ActionButton>
    </ScrollView>
  </KeyboardAvoidingView>;
}
const styles = StyleSheet.create({ viewport: { flex: 1 }, container: { flexGrow: 1, gap: spacing.lg, justifyContent: "center", padding: spacing.lg }, title: { color: colors.text, fontSize: 34, fontWeight: "800", letterSpacing: -1 }, body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 23 }, form: { gap: spacing.sm }, label: { color: colors.text, fontSize: typography.caption, fontWeight: "800" }, input: { backgroundColor: colors.surfaceGlass, borderColor: "rgba(244, 248, 245, 0.18)", borderRadius: radius.md, borderWidth: 1, color: colors.text, padding: spacing.md } });
