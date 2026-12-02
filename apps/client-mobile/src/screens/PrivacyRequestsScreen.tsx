import { useCallback, useEffect, useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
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
import { createDocumentRequestGate } from "../utils/document-request-gate";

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

type PrivacyProps = ClientRuntime & { onBack: () => void };

export function PrivacyRequestsScreen(props: PrivacyProps) {
  return (
    <PrivacyRequestsContent
      key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function PrivacyRequestsContent({ connectionState, onBack, session }: PrivacyProps) {
  const [items, setItems] = useState<ClientPrivacyRequest[] | null>(null);
  const [type, setType] = useState<ClientPrivacyRequestType>("ACCESS");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requests] = useState(createDocumentRequestGate);
  const active = useRef<symbol | null>(null);
  const pending = useRef<{
    type: ClientPrivacyRequestType;
    description: string;
    idempotencyKey: string;
  } | null>(null);
  const [retrying, setRetrying] = useState(false);

  const run = useCallback(
    async (task: (current: () => boolean) => Promise<void>) => {
      if (session === null || connectionState !== "online" || active.current !== null) return;
      const operation = Symbol();
      active.current = operation;
      const current = requests.begin("privacy");
      setLoading(true);
      setError(null);
      try {
        await task(current);
      } catch (caught) {
        if (current())
          setError(caught instanceof Error ? caught.message : "Les demandes sont indisponibles.");
      } finally {
        if (active.current === operation) {
          active.current = null;
          if (current()) setLoading(false);
        }
      }
    },
    [connectionState, requests, session],
  );

  const load = useCallback(async () => {
    if (session === null) return;
    await run(async (current) => {
      const loaded = await listClientPrivacyRequests(session);
      if (current()) setItems(loaded);
    });
  }, [run, session]);

  useEffect(() => {
    void load();
    return () => {
      requests.invalidate();
      active.current = null;
    };
  }, [load, requests]);

  const submit = async () => {
    if (session === null || connectionState !== "online" || active.current !== null) return;
    if (description.trim().length < 10) {
      setError("Expliquez votre demande en au moins 10 caractères.");
      return;
    }
    await run(async (current) => {
      const intent = pending.current ?? {
        type,
        description: description.trim(),
        idempotencyKey: `mobile-privacy-${randomUUID()}`,
      };
      pending.current = intent;
      setRetrying(true);
      const created = await createClientPrivacyRequest(session, intent);
      if (!current()) return;
      pending.current = null;
      setRetrying(false);
      setItems((items) => [created, ...(items ?? []).filter((item) => item.id !== created.id)]);
      setDescription("");
    });
  };

  const cancel = async (item: ClientPrivacyRequest) => {
    if (session === null || item.status !== "VERIFIED") return;
    await run(async (current) => {
      const cancelled = await cancelClientPrivacyRequest(session, item);
      if (!current()) return;
      setItems(
        (items) => items?.map((entry) => (entry.id === cancelled.id ? cancelled : entry)) ?? null,
      );
    });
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
      {session === null || connectionState !== "online" ? (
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
                accessibilityState={{ selected: type === item.type, disabled: loading || retrying }}
                disabled={loading || retrying}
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
            editable={!loading && !retrying}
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
            {retrying ? "Confirmer la même demande" : "Envoyer la demande"}
          </ActionButton>
          {error === null ? null : <ContentState state="error" message={error} />}
          <Text style={styles.sectionTitle}>Historique des demandes</Text>
          <ActionButton
            accessibilityHint="Recharge l’historique des demandes depuis Mansa"
            disabled={loading}
            onPress={() => void load()}
            variant="secondary"
          >
            Actualiser l’historique
          </ActionButton>
          {items === null ? (
            <ContentState
              state={loading ? "loading" : "empty"}
              message={loading ? "Chargement de l’historique…" : "Historique non vérifié."}
            />
          ) : items.length === 0 ? (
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
