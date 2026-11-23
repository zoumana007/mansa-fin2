import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";

import type { ClientRuntime } from "../api/client-session";
import {
  getKycRuntime,
  listManualKycDocuments,
  manualKycContentTypes,
  manualKycKinds,
  removeManualKycDocument,
  startInitialKyc,
  submitManualKycDocuments,
  type ClientKycRuntime,
  type KycClientState,
  type ManualKycDocument,
  type ManualKycKind,
} from "../api/kyc";
import type { ClientKycStatus } from "../api/profile";
import { kycStatusLabel } from "../api/profile";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { CountryPicker } from "../components/CountryPicker";
import { countryOptions, defaultCountryOption } from "../config/countries";
import { clientSpaceThemes, colors, spacing, typography } from "../theme/tokens";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import { uploadManualKycDocument, validateKycFile } from "../services/manual-kyc-upload";

const journeySteps = ["Dossier", "Documents", "Examen", "Décision"] as const;
const documentLabels: Record<ManualKycKind, string> = {
  PASSPORT: "Passeport",
  IDENTITY_FRONT: "Pièce d’identité · recto",
  IDENTITY_BACK: "Pièce d’identité · verso",
};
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
  const [countryCode, setCountryCode] = useState(
    initialStatus?.countryCode ?? defaultCountryOption.code,
  );
  const [status, setStatus] = useState(initialStatus);
  const [runtime, setRuntime] = useState<ClientKycRuntime | null>(null);
  const [loadingRuntime, setLoadingRuntime] = useState(
    session !== null && connectionState === "online",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [documents, setDocuments] = useState<ManualKycDocument[]>([]);
  const [gate] = useState(createDocumentRequestGate);
  const busy = useRef(false);

  useEffect(
    () => () => {
      gate.invalidate();
    },
    [connectionState, gate, session],
  );

  const loadRuntime = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    const current = gate.begin("runtime");
    setLoadingRuntime(true);
    setError(null);
    try {
      const nextRuntime = await getKycRuntime(session);
      if (!current()) return;
      setRuntime(nextRuntime);
      if (nextRuntime.profile !== null) {
        setStatus(nextRuntime.profile);
        setCountryCode(nextRuntime.profile.countryCode);
        onStatusChanged(nextRuntime.profile);
      }
      if (nextRuntime.manualUploadAvailable === true) {
        const nextDocuments = await listManualKycDocuments(session);
        if (current()) setDocuments(nextDocuments);
      }
    } catch (caught) {
      if (current())
        setError(caught instanceof Error ? caught.message : "Le parcours KYC est indisponible.");
    } finally {
      if (current()) setLoadingRuntime(false);
    }
  }, [connectionState, gate, onStatusChanged, session]);

  useEffect(() => {
    void loadRuntime();
  }, [loadRuntime]);

  const run = async (
    work: (activeSession: NonNullable<typeof session>, current: () => boolean) => Promise<void>,
  ) => {
    if (session === null || connectionState !== "online" || busy.current) return;
    const current = gate.begin("action");
    busy.current = true;
    setSubmitting(true);
    setError(null);
    try {
      await work(session, current);
    } catch (caught) {
      if (current())
        setError(caught instanceof Error ? caught.message : "Action KYC non confirmée.");
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };

  const start = async () => {
    const normalizedCountry = countryCode.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(normalizedCountry)) {
      setError("Saisissez le code pays sur deux lettres, par exemple ML.");
      return;
    }
    await run(async (activeSession, current) => {
      const nextStatus = await startInitialKyc(activeSession, normalizedCountry);
      if (!current()) return;
      setStatus(nextStatus);
      onStatusChanged(nextStatus);
      await loadRuntime();
    });
  };

  const upload = async (kind: ManualKycKind) =>
    run(async (activeSession, current) => {
      const { pickPrivateDocument, digestPrivateDocument } =
        await import("../services/private-document-file");
      if (!current()) return;
      const file = await pickPrivateDocument(manualKycContentTypes, validateKycFile);
      if (file === null) return;
      await uploadManualKycDocument(activeSession, kind, file, {
        digest: digestPrivateDocument,
        current,
      });
      if (current()) await loadRuntime();
    });

  const submit = async () =>
    run(async (activeSession, current) => {
      const nextStatus = await submitManualKycDocuments(activeSession);
      if (!current()) return;
      setStatus(nextStatus);
      onStatusChanged(nextStatus);
      await loadRuntime();
    });

  const remove = (kind: ManualKycKind) => {
    const document = documents.find((item) => item.kind === kind && item.status === "CAPTURED");
    if (document === undefined) return;
    Alert.alert("Retirer cette pièce du dossier ?", documentLabels[kind], [
      { text: "Annuler", style: "cancel" },
      {
        text: "Retirer",
        style: "destructive",
        onPress: () => {
          void run(async (activeSession, current) => {
            await removeManualKycDocument(activeSession, document.id);
            if (current()) await loadRuntime();
          });
        },
      },
    ]);
  };

  const clientState = runtime?.state ?? (status === null ? "START" : null);
  const canStart =
    runtime?.allowedActions.includes("START") === true ||
    runtime?.allowedActions.includes("RESTART") === true;
  const canUpload =
    runtime?.allowedActions.includes("UPLOAD_DOCUMENTS") === true && connectionState === "online";
  const captured = new Set(
    documents.filter((document) => document.status === "CAPTURED").map((document) => document.kind),
  );
  const canSubmit =
    captured.has("PASSPORT") ||
    (captured.has("IDENTITY_FRONT") && captured.has("IDENTITY_BACK")) ||
    (status?.status === "ADDITIONAL_INFORMATION_REQUIRED" && captured.size > 0);
  const activeStep = useMemo(() => activeStepForState(clientState), [clientState]);
  const selectedCountry =
    countryOptions.find((candidate) => candidate.code === countryCode) ?? defaultCountryOption;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Vérification d’identité
      </Text>
      <Text style={styles.body}>
        Suivez l’avancement de votre dossier. Quand le dépôt manuel est disponible, vous pouvez
        joindre votre pièce ici pour qu’elle soit examinée par Mansa.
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

      {runtime?.state === "WAITING_PROVIDER" && !runtime.providerConfigured && !canUpload ? (
        <GlassPanel accentColor={kycTheme.accent} style={styles.card}>
          <Text style={styles.heading}>Capture sécurisée à raccorder</Text>
          <Text style={styles.body}>
            Le dossier est prêt, mais aucun fournisseur KYC vérifié n’est encore configuré pour
            cette expérience Client. MANSA ne vous demandera donc ni photo de pièce d’identité ni
            selfie dans cet écran pour le moment.
          </Text>
        </GlassPanel>
      ) : null}

      {canUpload ? (
        <GlassPanel accentColor={kycTheme.accent} style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>
            Pièces d’identité
          </Text>
          <Text style={styles.body}>
            Choisissez un passeport ou les deux faces de votre pièce d’identité. PDF, JPEG ou PNG
            jusqu’à 10 Mo par fichier.
          </Text>
          {manualKycKinds.map((kind) => (
            <View key={kind}>
              <Text style={styles.body}>
                {documentLabels[kind]}
                {captured.has(kind) ? " · Dépôt confirmé" : ""}
              </Text>
              {captured.has(kind) ? (
                <ActionButton
                  accessibilityHint={`Retire ${documentLabels[kind]} du brouillon`}
                  disabled={submitting || loadingRuntime}
                  variant="secondary"
                  onPress={() => {
                    remove(kind);
                  }}
                >
                  Retirer la pièce
                </ActionButton>
              ) : (
                <ActionButton
                  accessibilityHint={`Ouvre le sélecteur pour ${documentLabels[kind]}`}
                  disabled={submitting || loadingRuntime}
                  variant="secondary"
                  onPress={() => void upload(kind)}
                >
                  {`Joindre · ${documentLabels[kind]}`}
                </ActionButton>
              )}
            </View>
          ))}
          <ActionButton
            accessibilityHint="Transmet les pièces confirmées à l’équipe de revue"
            disabled={submitting || loadingRuntime || !canSubmit}
            onPress={() => void submit()}
          >
            Soumettre pour examen
          </ActionButton>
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
          <CountryPicker
            onSelect={(country) => {
              setCountryCode(country.code);
            }}
            selected={selectedCountry}
          />
          <ActionButton
            accessibilityHint="Ouvre ou relance un dossier KYC initial auprès de Mansa"
            disabled={connectionState !== "online" || submitting || loadingRuntime}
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
});
