import { useCallback, useEffect, useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import { ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import {
  createSupportTicket,
  getSupportTicket,
  listSupportTickets,
  replyToSupportTicket,
  SupportRequestError,
} from "../api/support";
import type { SupportTicket, SupportTicketDetail } from "../api/support";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import type { TransactionSupportDraft } from "../utils/transaction-support";

const categoryPattern = /^[a-z0-9_.-]{2,100}$/;
const supportTheme = clientSpaceThemes.home;
const statusLabels: Readonly<Record<string, string>> = {
  OPEN: "Ouverte",
  IN_PROGRESS: "En cours",
  WAITING_CUSTOMER: "Votre réponse est attendue",
  WAITING_INTERNAL: "En attente du support",
  RESOLVED: "Résolue",
  CLOSED: "Clôturée",
  REOPENED: "Rouverte",
};
const supportStatus = (status: string) =>
  (Object.hasOwn(statusLabels, status) ? statusLabels[status] : undefined) ?? "Statut à actualiser";
const supportDate = new Intl.DateTimeFormat("fr", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const messageDate = new Intl.DateTimeFormat("fr", { dateStyle: "medium", timeStyle: "short" });
const scheduledResultLabels = {
  CONFIRMED: "Débit confirmé",
  FAILED: "Échec confirmé",
  REVERSED: "Virement extourné",
  UNKNOWN: "Résultat financier à vérifier",
} as const;

type SupportProps = ClientRuntime & {
  onBack: () => void;
  initialDraft?: TransactionSupportDraft;
  initialTicketId?: string;
  backLabel?: string;
};

export function SupportScreen(props: SupportProps) {
  return (
    <SupportJourney
      key={JSON.stringify([
        props.session?.apiBaseUrl,
        props.session?.payerWalletId,
        props.initialDraft?.correlationId,
        props.initialTicketId,
      ])}
      {...props}
    />
  );
}

function SupportJourney({
  connectionState,
  onBack,
  session,
  initialDraft,
  initialTicketId,
  backLabel = "Retour au profil",
}: SupportProps) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selected, setSelected] = useState<SupportTicketDetail | null>(null);
  const [categoryCode, setCategoryCode] = useState(initialDraft?.categoryCode ?? "assistance");
  const [subject, setSubject] = useState(initialDraft?.subject ?? "");
  const [description, setDescription] = useState(initialDraft?.description ?? "");
  const [correlationId, setCorrelationId] = useState(initialDraft?.correlationId);
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [uncertain, setUncertain] = useState<"create" | "reply" | null>(null);
  const locked = useRef(false);
  const createKey = useRef<string | null>(null);
  const replyKey = useRef<string | null>(null);

  const begin = useCallback(() => {
    if (locked.current) return false;
    locked.current = true;
    setLoading(true);
    setError(null);
    return true;
  }, []);
  const finish = useCallback(() => {
    locked.current = false;
    setLoading(false);
  }, []);

  const loadTickets = useCallback(async () => {
    if (session === null || connectionState !== "online" || !begin()) return;
    try {
      if (initialTicketId === undefined) setTickets(await listSupportTickets(session));
      else setSelected(await getSupportTicket(session, initialTicketId));
      setHasLoaded(true);
    } catch {
      setError("Les demandes sont momentanément indisponibles. Vous pouvez actualiser la liste.");
    } finally {
      finish();
    }
  }, [begin, connectionState, finish, initialTicketId, session]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const openTicket = async (ticketId: string, preserveReply = false) => {
    if (session === null || connectionState !== "online" || !begin()) return;
    try {
      setSelected(await getSupportTicket(session, ticketId));
      if (!preserveReply) setReply("");
    } catch {
      setError("La demande ne peut pas être ouverte. Réessayez dans un instant.");
    } finally {
      finish();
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
    if (!begin()) return;
    try {
      const key = (createKey.current ??= randomUUID());
      const ticket = await createSupportTicket(
        session,
        {
          categoryCode: normalizedCategory,
          subject: subject.trim(),
          description: description.trim(),
          priority: "NORMAL",
          ...(correlationId === undefined ? {} : { correlationId }),
        },
        undefined,
        key,
      );
      createKey.current = null;
      setUncertain(null);
      setSubject("");
      setDescription("");
      setCorrelationId(undefined);
      setCategoryCode("assistance");
      setTickets((current) => [ticket, ...current.filter(({ id }) => id !== ticket.id)]);
      try {
        setSelected(await getSupportTicket(session, ticket.id));
      } catch {
        setError(
          `Demande ${ticket.publicReference} reçue. Ouvrez-la depuis la liste pour consulter les messages.`,
        );
      }
    } catch (caught) {
      if (caught instanceof SupportRequestError && caught.status === 400) {
        createKey.current = null;
        setUncertain(null);
        setError(caught.message);
      } else {
        setUncertain("create");
        setError("Envoi non confirmé. Réessayez la même demande sans la recréer.");
      }
    } finally {
      finish();
    }
  };

  const sendReply = async () => {
    if (session === null || selected === null || connectionState !== "online" || loading) return;
    if (reply.trim().length === 0) {
      setError("Écrivez une réponse avant de l’envoyer.");
      return;
    }
    if (!begin()) return;
    try {
      const key = (replyKey.current ??= randomUUID());
      const message = await replyToSupportTicket(
        session,
        selected.id,
        {
          body: reply.trim(),
          expectedVersion: selected.version,
        },
        undefined,
        key,
      );
      replyKey.current = null;
      setUncertain(null);
      setReply("");
      try {
        const updated = await getSupportTicket(session, selected.id);
        setSelected(updated);
        setTickets((current) =>
          current.map((ticket) => (ticket.id === updated.id ? updated : ticket)),
        );
      } catch {
        setSelected({
          ...selected,
          version: selected.version + 1,
          messages: [...selected.messages.filter(({ id }) => id !== message.id), message],
        });
        setError("Réponse envoyée. Actualisez la demande pour consulter les derniers messages.");
      }
    } catch (caught) {
      if (caught instanceof SupportRequestError && [400, 409].includes(caught.status)) {
        replyKey.current = null;
        setUncertain(null);
        setError(caught.message);
        if (caught.status === 409) {
          try {
            setSelected(await getSupportTicket(session, selected.id));
          } catch {
            // Preserve the draft until the conversation can be refreshed manually.
          }
        }
      } else {
        setUncertain("reply");
        setError("Réponse non confirmée. Réessayez le même message.");
      }
    } finally {
      finish();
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
      ) : selected === null && initialTicketId !== undefined ? (
        <ActionButton
          accessibilityHint="Récupère le dossier et ses derniers messages"
          variant="secondary"
          disabled={loading}
          onPress={() => void loadTickets()}
        >
          {loading ? "Chargement du dossier…" : "Recharger le dossier"}
        </ActionButton>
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
            editable={!loading && uncertain !== "create"}
            maxLength={100}
            onChangeText={setCategoryCode}
            placeholder="assistance"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={categoryCode}
          />
          <TextInput
            accessibilityLabel="Sujet du ticket"
            editable={!loading && uncertain !== "create"}
            maxLength={150}
            onChangeText={setSubject}
            placeholder="Sujet"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={subject}
          />
          <TextInput
            accessibilityLabel="Description du problème"
            editable={!loading && uncertain !== "create"}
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
            {uncertain === "create" ? "Réessayer la demande" : "Envoyer la demande"}
          </ActionButton>
          <Text style={styles.heading}>Mes demandes</Text>
          <ActionButton
            accessibilityHint="Récupère la liste à jour du support"
            disabled={loading}
            onPress={() => void loadTickets()}
            variant="secondary"
          >
            Actualiser les demandes
          </ActionButton>
          {loading && tickets.length === 0 ? (
            <ContentState message="Chargement des demandes…" state="loading" />
          ) : tickets.length === 0 && hasLoaded ? (
            <ContentState message="Vous n’avez aucune demande de support." state="empty" />
          ) : (
            tickets.map((ticket) => (
              <MotionPressable
                accessibilityHint="Ouvre le détail de cette demande"
                accessibilityLabel={`${ticket.subject}, ${supportStatus(ticket.status)}`}
                disabled={loading || uncertain !== null}
                key={ticket.id}
                onPress={() => void openTicket(ticket.id)}
                style={styles.card}
              >
                <Text style={styles.heading}>{ticket.subject}</Text>
                <Text style={styles.body}>
                  {ticket.publicReference} · {supportStatus(ticket.status)}
                </Text>
                <Text style={styles.body}>{supportDate.format(new Date(ticket.createdAt))}</Text>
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
          <Text style={styles.body}>{supportStatus(selected.status)}</Text>
          {selected.scheduledContext == null ? null : (
            <GlassPanel accentColor={supportTheme.accent} style={styles.card}>
              <Text selectable style={styles.reference}>
                {selected.scheduledContext.scheduleReference}
              </Text>
              <Text style={styles.body}>
                Échéance du {messageDate.format(new Date(selected.scheduledContext.scheduledAt))}
              </Text>
              <Text style={styles.body}>
                {scheduledResultLabels[selected.scheduledContext.result]}
              </Text>
              {selected.scheduledContext.paused ? (
                <Text style={styles.body}>Programmation en pause</Text>
              ) : null}
            </GlassPanel>
          )}
          <ActionButton
            accessibilityHint="Récupère les derniers messages de cette demande"
            disabled={loading || uncertain !== null}
            onPress={() => void openTicket(selected.id, true)}
            variant="secondary"
          >
            Actualiser les messages
          </ActionButton>
          {selected.messages.map((message) => (
            <GlassPanel accentColor={supportTheme.accent} key={message.id} style={styles.card}>
              <Text style={styles.body}>{message.body}</Text>
              <Text style={styles.date}>{messageDate.format(new Date(message.createdAt))}</Text>
            </GlassPanel>
          ))}
          {selected.status === "CLOSED" ? (
            <ContentState message="Cette demande est clôturée." state="empty" />
          ) : (
            <>
              <TextInput
                accessibilityLabel="Réponse au support"
                editable={!loading && uncertain !== "reply"}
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
                {uncertain === "reply" ? "Réessayer le message" : "Répondre"}
              </ActionButton>
            </>
          )}
          {initialTicketId === undefined ? (
            <ActionButton
              accessibilityHint="Revient à la liste des demandes"
              disabled={loading || uncertain !== null}
              onPress={() => {
                setSelected(null);
              }}
              variant="secondary"
            >
              Retour aux demandes
            </ActionButton>
          ) : null}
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
