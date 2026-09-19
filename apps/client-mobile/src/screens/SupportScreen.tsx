import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import {
  createSupportTicket,
  getSupportTicket,
  listSupportTickets,
  replyToSupportTicket,
} from "../api/support";
import type { SupportTicket, SupportTicketDetail } from "../api/support";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import type { TransactionSupportDraft } from "../utils/transaction-support";

const categoryPattern = /^[a-z0-9_.-]{2,100}$/;
const supportTheme = clientSpaceThemes.home;

export function SupportScreen({
  connectionState,
  onBack,
  session,
  initialDraft,
  backLabel = "Retour au profil",
}: ClientRuntime & {
  onBack: () => void;
  initialDraft?: TransactionSupportDraft;
  backLabel?: string;
}) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selected, setSelected] = useState<SupportTicketDetail | null>(null);
  const [categoryCode, setCategoryCode] = useState(initialDraft?.categoryCode ?? "assistance");
  const [subject, setSubject] = useState(initialDraft?.subject ?? "");
  const [description, setDescription] = useState(initialDraft?.description ?? "");
  const [correlationId, setCorrelationId] = useState(initialDraft?.correlationId);
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      setTickets(await listSupportTickets(session));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Les demandes sont indisponibles.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const openTicket = async (ticketId: string) => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      setSelected(await getSupportTicket(session, ticketId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "La demande ne peut pas être ouverte.");
    } finally {
      setLoading(false);
    }
  };

  const create = async () => {
    if (session === null || connectionState !== "online" || loading) return;
    const normalizedCategory = categoryCode.trim().toLowerCase();
    if (!categoryPattern.test(normalizedCategory)) {
      setError("La catégorie doit contenir entre 2 et 100 lettres, chiffres, points ou tirets.");
      return;
    }
    if (subject.trim().length < 3 || description.trim().length < 10) {
      setError("Ajoutez un sujet et une description d’au moins 10 caractères.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const ticket = await createSupportTicket(session, {
        categoryCode: normalizedCategory,
        subject: subject.trim(),
        description: description.trim(),
        priority: "NORMAL",
        ...(correlationId === undefined ? {} : { correlationId }),
      });
      setSubject("");
      setDescription("");
      setCorrelationId(undefined);
      setCategoryCode("assistance");
      setTickets((current) => [ticket, ...current]);
      await openTicket(ticket.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "La demande ne peut pas être créée.");
      setLoading(false);
    }
  };

  const sendReply = async () => {
    if (session === null || selected === null || connectionState !== "online" || loading) return;
    if (reply.trim().length === 0) {
      setError("Écrivez une réponse avant de l’envoyer.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await replyToSupportTicket(session, selected.id, {
        body: reply.trim(),
        expectedVersion: selected.version,
      });
      setReply("");
      setSelected(await getSupportTicket(session, selected.id));
      await loadTickets();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "La réponse ne peut pas être envoyée.");
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Support Mansa
      </Text>
      {connectionState !== "online" ? (
        <ContentState
          message="Une connexion est requise pour contacter le support."
          state="empty"
        />
      ) : selected === null ? (
        <>
          <Text style={styles.heading}>Nouvelle demande</Text>
          {correlationId === undefined ? null : (
            <Text selectable style={styles.reference}>
              Paiement concerné : {correlationId}
            </Text>
          )}
          <TextInput
            accessibilityLabel="Catégorie du ticket"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={100}
            onChangeText={setCategoryCode}
            placeholder="assistance"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={categoryCode}
          />
          <TextInput
            accessibilityLabel="Sujet du ticket"
            maxLength={150}
            onChangeText={setSubject}
            placeholder="Sujet"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={subject}
          />
          <TextInput
            accessibilityLabel="Description du problème"
            maxLength={2000}
            multiline
            onChangeText={setDescription}
            placeholder="Décrivez précisément votre demande"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.largeInput]}
            textAlignVertical="top"
            value={description}
          />
          <ActionButton
            accessibilityHint="Crée une demande auprès du support Mansa"
            disabled={loading}
            onPress={() => void create()}
          >
            {loading ? "Envoi…" : "Envoyer la demande"}
          </ActionButton>
          <Text style={styles.heading}>Mes demandes</Text>
          {loading && tickets.length === 0 ? (
            <ContentState message="Chargement des demandes…" state="loading" />
          ) : tickets.length === 0 ? (
            <ContentState message="Vous n’avez aucune demande de support." state="empty" />
          ) : (
            tickets.map((ticket) => (
              <MotionPressable
                accessibilityHint="Ouvre le détail de cette demande"
                accessibilityLabel={`${ticket.subject}, ${ticket.status}`}
                key={ticket.id}
                onPress={() => void openTicket(ticket.id)}
                style={styles.card}
              >
                <Text style={styles.heading}>{ticket.subject}</Text>
                <Text style={styles.body}>
                  {ticket.publicReference} · {ticket.status}
                </Text>
                <Text style={styles.body}>{new Date(ticket.createdAt).toLocaleDateString()}</Text>
              </MotionPressable>
            ))
          )}
        </>
      ) : (
        <>
          <Text selectable style={styles.reference}>
            {selected.publicReference}
          </Text>
          <Text style={styles.heading}>{selected.subject}</Text>
          <Text style={styles.body}>
            Statut : {selected.status} · Priorité : {selected.priority}
          </Text>
          {selected.messages.map((message) => (
            <GlassPanel accentColor={supportTheme.accent} key={message.id} style={styles.card}>
              <Text style={styles.body}>{message.body}</Text>
              <Text style={styles.date}>{new Date(message.createdAt).toLocaleString()}</Text>
            </GlassPanel>
          ))}
          {selected.status === "CLOSED" ? (
            <ContentState message="Cette demande est clôturée." state="empty" />
          ) : (
            <>
              <TextInput
                accessibilityLabel="Réponse au support"
                maxLength={2000}
                multiline
                onChangeText={setReply}
                placeholder="Ajouter une réponse"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, styles.largeInput]}
                textAlignVertical="top"
                value={reply}
              />
              <ActionButton
                accessibilityHint="Envoie la réponse au support Mansa"
                disabled={loading}
                onPress={() => void sendReply()}
              >
                {loading ? "Envoi…" : "Répondre"}
              </ActionButton>
            </>
          )}
          <ActionButton
            accessibilityHint="Revient à la liste des demandes"
            onPress={() => {
              setSelected(null);
            }}
            variant="secondary"
          >
            Retour aux demandes
          </ActionButton>
        </>
      )}
      {error === null ? null : <ContentState message={error} state="error" />}
      <ActionButton accessibilityHint={backLabel} onPress={onBack} variant="secondary">
        {backLabel}
      </ActionButton>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  date: { color: colors.textMuted, fontSize: typography.caption },
  reference: { color: colors.focus, fontSize: typography.caption },
  card: {
    backgroundColor: colors.surfaceGlass,
    borderColor: supportTheme.accent,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: supportTheme.accent,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  largeInput: { minHeight: 120 },
});
