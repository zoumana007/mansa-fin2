import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";

import type { ClientRuntime } from "../api/client-session";
import {
  getKycRuntime,
  startInitialKyc,
  type ClientKycRuntime,
  type KycClientState,
} from "../api/kyc";
import type { ClientKycStatus } from "../api/profile";
import { kycStatusLabel } from "../api/profile";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const journeySteps = ["Dossier", "Fournisseur", "Examen", "Décision"] as const;
const kycTheme = clientSpaceThemes.home;

function activeStepForState(state: KycClientState | null): number {
  if (state === "WAITING_PROVIDER" || state === "ACTION_REQUIRED") return 1;
  if (state === "UNDER_REVIEW") return 2;
  if (state === "APPROVED" || state === "SUSPENDED") return 3;
  return 0;
}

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
  const [runtime, setRuntime] = useState<ClientKycRuntime | null>(null);
  const [loadingRuntime, setLoadingRuntime] = useState(
    session !== null && connectionState === "online",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRuntime = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoadingRuntime(true);
    setError(null);
    try {
      const nextRuntime = await getKycRuntime(session);
      setRuntime(nextRuntime);
      if (nextRuntime.profile !== null) {
        setStatus(nextRuntime.profile);
        setCountryCode(nextRuntime.profile.countryCode);
        onStatusChanged(nextRuntime.profile);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Le parcours KYC est indisponible.");
    } finally {
      setLoadingRuntime(false);
    }
  }, [connectionState, onStatusChanged, session]);

  useEffect(() => {
    void loadRuntime();
  }, [loadRuntime]);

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
      await loadRuntime();
      Alert.alert(
        "Dossier KYC ouvert",
        "Votre dossier est ouvert. Aucune capture de document ou selfie ne sera proposée tant qu’un fournisseur KYC autorisé n’est pas raccordé.",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "La vérification d’identité a échoué.");
    } finally {
      setSubmitting(false);
    }
  };

  const clientState = runtime?.state ?? (status === null ? "START" : null);
  const canStart =
    runtime?.allowedActions.includes("START") === true ||
    runtime?.allowedActions.includes("RESTART") === true ||
    (runtime === null &&
      (status === null ||
        ["NOT_STARTED", "REJECTED", "ADDITIONAL_INFORMATION_REQUIRED", "EXPIRED"].includes(
          status.status,
        )));
  const activeStep = useMemo(() => activeStepForState(clientState), [clientState]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Vérification d’identité
      </Text>
      <Text style={styles.body}>
        Mansa suit votre dossier KYC, mais les documents et selfies doivent passer par un
        fournisseur autorisé. Aucun document brut n’est simulé ou stocké localement par cet écran.
      </Text>

      <GlassPanel accentColor={kycTheme.accent} style={styles.progressPanel}>
        <Text style={styles.heading}>Progression</Text>
        <View style={styles.stepsRow}>
          {journeySteps.map((step, index) => (
            <View key={step} style={styles.stepItem}>
              <View style={[styles.stepDot, index <= activeStep && styles.stepDotActive]}>
                <Text style={[styles.stepDotText, index <= activeStep && styles.stepDotTextActive]}>
                  {index + 1}
                </Text>
              </View>
              <Text style={[styles.stepLabel, index === activeStep && styles.stepLabelActive]}>
                {step}
              </Text>
            </View>
          ))}
        </View>
        {loadingRuntime ? <Text style={styles.body}>Actualisation du parcours…</Text> : null}
        {runtime ? <Text style={styles.body}>{runtime.message}</Text> : null}
      </GlassPanel>

      {status === null ? (
        <ContentState message="Votre vérification n’est pas encore démarrée." state="empty" />
      ) : (
        <GlassPanel accentColor={kycTheme.accent} style={styles.card}>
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
          {status.reviewedAt === null ? null : (
            <Text style={styles.body}>
              Examiné le {new Date(status.reviewedAt).toLocaleDateString()}
            </Text>
          )}
          {status.expiresAt === null ? null : (
            <Text style={styles.body}>
              Échéance : {new Date(status.expiresAt).toLocaleDateString()}
            </Text>
          )}
        </GlassPanel>
      )}

      {runtime?.state === "WAITING_PROVIDER" && !runtime.providerConfigured ? (
        <GlassPanel accentColor={kycTheme.accent} style={styles.card}>
          <Text style={styles.heading}>Capture sécurisée à raccorder</Text>
          <Text style={styles.body}>
            Le dossier est prêt, mais aucun fournisseur KYC vérifié n’est encore configuré pour
            cette expérience Client. MANSA ne vous demandera donc ni photo de pièce d’identité ni
            selfie dans cet écran pour le moment.
          </Text>
        </GlassPanel>
      ) : null}

      {runtime?.state === "UNDER_REVIEW" ? (
        <GlassPanel accentColor={kycTheme.accent} style={styles.card}>
          <Text style={styles.heading}>Examen en cours</Text>
          <Text style={styles.body}>
            Votre dossier a été soumis. Un nouvel envoi ne sera proposé que si une action
            complémentaire devient réellement nécessaire.
          </Text>
        </GlassPanel>
      ) : null}

      {runtime?.state === "APPROVED" ? (
        <GlassPanel accentColor={kycTheme.accent} style={styles.card}>
          <Text style={styles.heading}>Identité vérifiée</Text>
          <Text style={styles.body}>
            Votre niveau KYC approuvé est maintenant la référence utilisée par les fonctionnalités
            qui en dépendent.
          </Text>
        </GlassPanel>
      ) : null}

      {canStart ? (
        <>
          <Text style={styles.label}>Pays de vérification</Text>
          <TextInput
            accessibilityLabel="Code pays de vérification KYC"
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
            accessibilityHint="Ouvre ou relance un dossier KYC initial auprès de Mansa"
            disabled={connectionState !== "online" || submitting}
            onPress={() => void start()}
          >
            {submitting
              ? "Ouverture…"
              : status === null
                ? "Démarrer la vérification"
                : "Relancer la vérification"}
          </ActionButton>
        </>
      ) : null}

      {connectionState !== "online" ? (
        <ContentState
          message="Une connexion est requise pour consulter ou modifier le dossier KYC."
          state="empty"
        />
      ) : null}
      {error === null ? null : <ContentState message={error} state="error" />}

      <ActionButton
        accessibilityHint="Actualise l’état du dossier KYC depuis le serveur"
        disabled={connectionState !== "online" || loadingRuntime}
        onPress={() => void loadRuntime()}
        variant="secondary"
      >
        {loadingRuntime ? "Actualisation…" : "Actualiser le dossier"}
      </ActionButton>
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
  card: { gap: spacing.sm },
  progressPanel: { gap: spacing.md },
  stepsRow: { flexDirection: "row", gap: spacing.xs, justifyContent: "space-between" },
  stepItem: { alignItems: "center", flex: 1, gap: spacing.xs },
  stepDot: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: kycTheme.accent,
    borderRadius: 16,
    borderWidth: 1,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  stepDotActive: { backgroundColor: kycTheme.glow, borderColor: kycTheme.accent },
  stepDotText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "800" },
  stepDotTextActive: { color: kycTheme.accent },
  stepLabel: { color: colors.textMuted, fontSize: typography.caption, textAlign: "center" },
  stepLabelActive: { color: colors.text, fontWeight: "800" },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: kycTheme.accent,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    fontSize: typography.body,
    padding: spacing.md,
  },
});
