import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";

import type { ClientRuntime } from "../api/client-session";
import {
  cancelClientPrivacyRequest,
  createClientPrivacyRequest,
  listClientPrivacyRequests,
  type ClientPrivacyRequest,
  type ClientPrivacyRequestType,
} from "../api/privacy";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const privacyTheme = clientSpaceThemes.home;
const requestTypes: readonly { type: ClientPrivacyRequestType; label: string; hint: string }[] = [
  { type: "ACCESS", label: "Mes données", hint: "Consulter les données personnelles traitées." },
  {
    type: "PORTABILITY",
    label: "Télécharger mes données",
    hint: "Demander une copie portable de vos données.",
  },
  {
    type: "RECTIFICATION",
    label: "Corriger une donnée",
    hint: "Signaler une information personnelle à rectifier.",
  },
  {
    type: "ERASURE",
    label: "Suppression",
    hint: "Demander l’examen d’une suppression selon les obligations légales.",
  },
  {
    type: "RESTRICTION",
    label: "Limiter un traitement",
    hint: "Demander une limitation du traitement de vos données.",
  },
  { type: "OBJECTION", label: "M’opposer", hint: "Exprimer une opposition à un traitement." },
  {
    type: "WITHDRAWAL",
    label: "Retirer un consentement",
    hint: "Retirer un consentement lorsque cela est applicable.",
  },
  {
    type: "AUTOMATED_DECISION_CONTEST",
    label: "Contester une décision",
    hint: "Demander une révision d’une décision automatisée.",
  },
  {
    type: "COMPLAINT",
    label: "Réclamation confidentialité",
    hint: "Signaler une question ou une réclamation liée à vos données.",
  },
];

function statusLabel(status: string): string {
  return (
    {
      VERIFIED: "Vérifiée",
      CANCELLED: "Annulée",
      IN_REVIEW: "En cours d’examen",
      COMPLETED: "Terminée",
    }[status] ?? status
  );
}

export function PrivacyRequestsScreen({
  connectionState,
  onBack,
  session,
}: ClientRuntime & { onBack: () => void }) {
  const [items, setItems] = useState<ClientPrivacyRequest[]>([]);
  const [type, setType] = useState<ClientPrivacyRequestType>("ACCESS");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      setItems(await listClientPrivacyRequests(session));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Les demandes sont indisponibles.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    if (session === null || connectionState !== "online" || loading) return;
    if (description.trim().length < 10) {
      setError("Expliquez votre demande en au moins 10 caractères.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const created = await createClientPrivacyRequest(session, { type, description });
      setItems((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      setDescription("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "La demande ne peut pas être créée.");
    } finally {
      setLoading(false);
    }
  };

  const cancel = async (item: ClientPrivacyRequest) => {
    if (session === null || loading) return;
    setLoading(true);
    setError(null);
    try {
      const cancelled = await cancelClientPrivacyRequest(session, item);
      setItems((current) =>
        current.map((entry) => (entry.id === cancelled.id ? cancelled : entry)),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "La demande ne peut pas être annulée.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <ActionButton accessibilityHint="Retourne au profil" onPress={onBack} variant="secondary">
        Retour au profil
      </ActionButton>
      <Text accessibilityRole="header" style={styles.title}>
        Confidentialité et données
      </Text>
      <GlassPanel accentColor={privacyTheme.accent}>
        <Text style={styles.heading}>Vos demandes, sous votre contrôle</Text>
        <Text style={styles.body}>
          Une demande sensible exige une session avec authentification renforcée. Aucun fichier ni
          résultat n’est inventé par l’application.
        </Text>
      </GlassPanel>
      {connectionState !== "online" ? (
        <ContentState
          state="empty"
          message="Une connexion est nécessaire pour vos demandes de confidentialité."
        />
      ) : (
        <>
          <Text style={styles.sectionTitle}>Nouvelle demande</Text>
          <View accessibilityRole="radiogroup" style={styles.types}>
            {requestTypes.map((item) => (
              <MotionPressable
                accessibilityHint={item.hint}
                accessibilityRole="radio"
                accessibilityState={{ selected: type === item.type }}
                key={item.type}
                onPress={() => {
                  setType(item.type);
                }}
                style={[styles.type, type === item.type ? styles.typeActive : null]}
              >
                <Text style={[styles.typeText, type === item.type ? styles.typeTextActive : null]}>
                  {item.label}
                </Text>
              </MotionPressable>
            ))}
          </View>
          <TextInput
            accessibilityLabel="Description de la demande de confidentialité"
            maxLength={2000}
            multiline
            onChangeText={setDescription}
            placeholder="Décrivez votre demande"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.description]}
            textAlignVertical="top"
            value={description}
          />
          <ActionButton
            accessibilityHint="Envoie cette demande sécurisée à Mansa"
            disabled={loading}
            onPress={() => void submit()}
          >
            {loading ? "Envoi…" : "Envoyer la demande"}
          </ActionButton>
          {error === null ? null : <ContentState state="error" message={error} />}
          <Text style={styles.sectionTitle}>Historique des demandes</Text>
          {items.length === 0 && !loading ? (
            <ContentState
              state="empty"
              message="Aucune demande de confidentialité n’a encore été créée."
            />
          ) : (
            items.map((item) => (
              <GlassPanel accentColor={privacyTheme.accent} key={item.id} style={styles.card}>
                <Text style={styles.heading}>
                  {requestTypes.find((candidate) => candidate.type === item.type)?.label ??
                    item.type}
                </Text>
                <Text selectable style={styles.reference}>
                  {item.publicReference}
                </Text>
                <Text style={styles.body}>{item.description}</Text>
                <Text style={styles.status}>
                  {statusLabel(item.status)} ·{" "}
                  {new Date(item.createdAt).toLocaleDateString("fr-FR")}
                </Text>
                {item.status !== "VERIFIED" ? null : (
                  <ActionButton
                    accessibilityHint="Annule cette demande tant qu’elle n’est pas en traitement"
                    disabled={loading}
                    onPress={() => void cancel(item)}
                    variant="secondary"
                  >
                    Annuler la demande
                  </ActionButton>
                )}
              </GlassPanel>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  types: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  type: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  typeActive: { backgroundColor: privacyTheme.glow, borderColor: privacyTheme.accent },
  typeText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  typeTextActive: { color: privacyTheme.accent },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    minHeight: 48,
    padding: spacing.md,
  },
  description: { minHeight: 128 },
  card: { gap: spacing.sm },
  reference: { color: privacyTheme.accent, fontSize: typography.caption },
  status: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
});
