import { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput } from "react-native";

import type { ClientRuntime } from "../api/client-session";
import { GlassPanel } from "@mansa/mobile-ui";
import {
  createClientVerificationChallenge,
  createVerificationRequestId,
  getClientVerificationChallenge,
  promoteClientContactProof,
  verifyClientVerificationChallenge,
} from "../api/verification";
import { getWalletContext } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

export function ContactVerificationScreen({
  connectionState,
  onComplete,
  session,
}: ClientRuntime & { onComplete?: () => void }) {
  const [phone, setPhone] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [maskedContact, setMaskedContact] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [requestId, setRequestId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session === null || connectionState !== "online")
    return (
      <ContentState message="La vérification de contact nécessite une connexion." state="empty" />
    );

  const start = async () => {
    setLoading(true);
    setError(null);
    try {
      const wallet = await getWalletContext(session);
      const nextRequestId = createVerificationRequestId();
      const challenge = await createClientVerificationChallenge(session, {
        channel: "SMS",
        clientRequestId: nextRequestId,
        contact: phone,
        contactType: "PHONE",
        countryCode: wallet.countryCode,
        purpose: "SIGNUP_PHONE_VERIFY",
      });
      if (challenge.challengeId === undefined)
        throw new Error("Challenge de vérification indisponible.");
      if (challenge.status !== "SENT" && challenge.status !== "DELIVERED") {
        throw new Error("Le code n’a pas pu être envoyé. Réessayez dans quelques instants.");
      }
      setChallengeId(challenge.challengeId);
      setMaskedContact(challenge.maskedContact);
      setRequestId(null);
      setCode("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Envoi du code impossible.");
    } finally {
      setLoading(false);
    }
  };

  const verify = async () => {
    if (challengeId === null || code.length !== 6) return;
    setLoading(true);
    setError(null);
    const stableRequestId = requestId ?? createVerificationRequestId();
    setRequestId(stableRequestId);
    try {
      await verifyClientVerificationChallenge(session, challengeId, code, stableRequestId);
      await promoteClientContactProof(session, challengeId);
      setComplete(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Vérification impossible.");
    } finally {
      setLoading(false);
    }
  };

  const refreshStatus = async () => {
    if (challengeId === null) return;
    setLoading(true);
    setError(null);
    try {
      const challenge = await getClientVerificationChallenge(session, challengeId);
      setMaskedContact(challenge.maskedContact);
      if (challenge.nextAction === "DONE") {
        await promoteClientContactProof(session, challengeId);
        setComplete(true);
      } else if (challenge.nextAction === "RESTART") {
        setChallengeId(null);
        setCode("");
        setRequestId(null);
        setError("Ce code n’est plus utilisable. Demandez un nouveau code.");
      } else if (challenge.nextAction === "CONTACT_SUPPORT") {
        setError("La vérification nécessite l’assistance Mansa.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Statut de vérification indisponible.");
    } finally {
      setLoading(false);
    }
  };

  const changePhone = () => {
    setChallengeId(null);
    setMaskedContact(null);
    setCode("");
    setRequestId(null);
    setError(null);
  };

  if (complete)
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <GlassPanel accentColor={clientSpaceThemes.home.accent} style={styles.completeCard}>
          <Text accessibilityRole="header" style={styles.title}>
            Numéro vérifié
          </Text>
          <Text style={styles.body}>
            Votre numéro est maintenant confirmé par Mansa. Vous pourrez choisir plus tard qui peut
            vous retrouver via ses contacts.
          </Text>
          {onComplete ? (
            <ActionButton accessibilityHint="Ouvre votre accueil Mansa" onPress={onComplete}>
              Accéder à mon espace
            </ActionButton>
          ) : null}
        </GlassPanel>
      </ScrollView>
    );

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>SÉCURITÉ DU COMPTE</Text>
      <Text accessibilityRole="header" style={styles.title}>
        Vérifier votre numéro
      </Text>
      <Text style={styles.body}>
        Mansa n’affichera votre numéro qu’après confirmation sécurisée côté serveur.
      </Text>
      {challengeId === null ? (
        <GlassPanel accentColor={clientSpaceThemes.home.accent} style={styles.card}>
          <Text style={styles.label}>Numéro de téléphone</Text>
          <TextInput
            accessibilityLabel="Numéro de téléphone à vérifier"
            autoComplete="tel"
            keyboardType="phone-pad"
            onChangeText={setPhone}
            placeholder="+223 76 12 34 56"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={phone}
          />
          <ActionButton
            accessibilityHint="Demande un code de vérification au numéro saisi"
            disabled={loading || phone.trim().length < 3}
            onPress={() => void start()}
          >
            {loading ? "Préparation…" : "Recevoir un code"}
          </ActionButton>
        </GlassPanel>
      ) : (
        <GlassPanel accentColor={clientSpaceThemes.home.accent} style={styles.card}>
          <Text style={styles.body}>Code envoyé à {maskedContact ?? "votre numéro"}.</Text>
          <TextInput
            accessibilityLabel="Code de vérification à six chiffres"
            keyboardType="number-pad"
            maxLength={6}
            onChangeText={(value) => {
              setCode(value.replace(/\D/g, ""));
            }}
            placeholder="000000"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={code}
          />
          <ActionButton
            accessibilityHint="Vérifie le code saisi sans confirmer d’opération financière"
            disabled={loading || code.length !== 6}
            onPress={() => void verify()}
          >
            {loading ? "Vérification…" : "Vérifier le code"}
          </ActionButton>
          <ActionButton
            accessibilityHint="Recharge le statut autoritatif du challenge de vérification"
            disabled={loading}
            onPress={() => void refreshStatus()}
            variant="secondary"
          >
            Actualiser le statut
          </ActionButton>
          <ActionButton
            accessibilityHint="Revient à la saisie du numéro sans contourner le challenge serveur"
            disabled={loading}
            onPress={changePhone}
            variant="secondary"
          >
            Modifier le numéro
          </ActionButton>
        </GlassPanel>
      )}
      {error === null ? null : <ContentState message={error} state="error" />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  eyebrow: { color: colors.accent, fontSize: 12, fontWeight: "900", letterSpacing: 1.8 },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  label: { color: colors.textMuted, fontSize: typography.caption },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  card: { gap: spacing.md },
  completeCard: { gap: spacing.md, marginTop: spacing.xl },
});
