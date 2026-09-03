import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { startInitialKyc } from "../api/kyc";
import type { ClientKycStatus } from "../api/profile";
import { kycStatusLabel } from "../api/profile";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function KycScreen({
  connectionState,
  initialStatus,
  onBack,
  onStatusChanged,
  session,
}: ClientRuntime & {
  initialStatus: ClientKycStatus | null;
  onBack: () => void;
  onStatusChanged: (status: ClientKycStatus) => void;
}) {
  const [countryCode, setCountryCode] = useState(initialStatus?.countryCode ?? "");
  const [status, setStatus] = useState(initialStatus);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    if (session === null || connectionState !== "online" || submitting) return;
    const normalizedCountry = countryCode.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(normalizedCountry)) {
      setError("Saisissez le code pays sur deux lettres, par exemple ML.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const nextStatus = await startInitialKyc(session, normalizedCountry);
      setStatus(nextStatus);
      onStatusChanged(nextStatus);
      Alert.alert(
        "Vérification démarrée",
        "Votre dossier initial est ouvert. Les étapes documentaires seront proposées par le fournisseur KYC autorisé.",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "La vérification d’identité a échoué.");
    } finally {
      setSubmitting(false);
    }
  };

  const canStart =
    status === null ||
    ["NOT_STARTED", "REJECTED", "ADDITIONAL_INFORMATION_REQUIRED", "EXPIRED"].includes(
      status.status,
    );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Vérification d’identité
      </Text>
      <Text style={styles.body}>
        Mansa vérifie votre identité progressivement. Aucun document sensible n’est stocké dans
        cette application avant l’activation d’un fournisseur KYC autorisé.
      </Text>
      {status === null ? (
        <ContentState message="Votre vérification n’est pas encore démarrée." state="empty" />
      ) : (
        <View style={styles.card}>
          <Text style={styles.label}>Statut</Text>
          <Text style={styles.heading}>{kycStatusLabel(status.status)}</Text>
          <Text style={styles.body}>Niveau demandé : {status.requestedLevel}</Text>
          <Text style={styles.body}>Pays : {status.countryCode}</Text>
          {status.decisionReason === null ? null : (
            <Text style={styles.attention}>Action requise : {status.decisionReason}</Text>
          )}
          {status.submittedAt === null ? null : (
            <Text style={styles.body}>
              Soumis le {new Date(status.submittedAt).toLocaleDateString()}
            </Text>
          )}
          {status.expiresAt === null ? null : (
            <Text style={styles.body}>
              Échéance : {new Date(status.expiresAt).toLocaleDateString()}
            </Text>
          )}
        </View>
      )}
      {canStart ? (
        <>
          <Text style={styles.label}>Pays de vérification</Text>
          <TextInput
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!submitting}
            maxLength={2}
            onChangeText={setCountryCode}
            placeholder="ML"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={countryCode}
          />
          <ActionButton
            accessibilityHint="Ouvre un dossier KYC initial auprès de Mansa"
            disabled={connectionState !== "online" || submitting}
            onPress={() => void start()}
          >
            {submitting ? "Ouverture…" : "Démarrer la vérification"}
          </ActionButton>
        </>
      ) : (
        <ContentState
          message="Votre dossier est déjà pris en charge. Revenez dans Profil pour actualiser son statut."
          state="empty"
        />
      )}
      {connectionState !== "online" ? (
        <ContentState
          message="Une connexion est requise pour modifier le dossier KYC."
          state="empty"
        />
      ) : null}
      {error === null ? null : <ContentState message={error} state="error" />}
      <ActionButton
        accessibilityHint="Revient au profil Mansa"
        onPress={onBack}
        variant="secondary"
      >
        Retour au profil
      </ActionButton>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  label: { color: colors.textMuted, fontSize: typography.caption },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  attention: { color: colors.danger, fontSize: typography.body, lineHeight: 24 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    fontSize: typography.body,
    padding: spacing.md,
  },
});
