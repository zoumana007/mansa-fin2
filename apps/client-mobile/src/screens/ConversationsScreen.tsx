import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";

import type { ClientRuntime } from "../api/client-session";
import {
  getPaymentConversationEnvelopes,
  getPaymentConversations,
  type PaymentConversation,
} from "../api/payment-conversations";
import { ContentState } from "../components/ContentState";
import { MansaIcon } from "../components/MansaIcon";
import {
  confirmConversationKeys,
  ConversationKeyConfirmationRequired,
  sendEncryptedConversationMessage,
} from "../security/payment-conversation-runtime";
import type { ConversationDeviceFingerprint } from "../security/payment-conversation-key-trust";
import {
  decryptConversationEnvelope,
  ensureConversationCryptoReady,
} from "../security/payment-conversation-crypto";
import { colors, radius, spacing, typography } from "../theme/tokens";

function conversationTitle(conversation: PaymentConversation) {
  if (conversation.kind === "GROUP") return conversation.expenseGroup?.name ?? "Groupe de dépenses";
  const participant = conversation.participants[0]?.user.profile;
  return participant?.firstName ?? participant?.mansaIdentifier ?? "Contact Mansa";
}

function directRecipientHandle(conversation: PaymentConversation) {
  return conversation.participants[0]?.user.profile?.mansaIdentifier?.replace(/^@/, "") ?? null;
}

export function ConversationsScreen({
  session,
  connectionState,
  onSendToRecipient,
  onRequestFromRecipient,
  onSplitExpenseGroup,
}: ClientRuntime & {
  onSendToRecipient: (recipientHandle: string) => void;
  onRequestFromRecipient: (recipientHandle: string) => void;
  onSplitExpenseGroup: (groupReference: string) => void;
}) {
  const [items, setItems] = useState<PaymentConversation[]>([]);
  const [selected, setSelected] = useState<PaymentConversation | null>(null);
  const [messages, setMessages] = useState<string[]>([]);
  const [nextEnvelopeCursor, setNextEnvelopeCursor] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [needsKeyConfirmation, setNeedsKeyConfirmation] = useState(false);
  const [keyFingerprints, setKeyFingerprints] = useState<ConversationDeviceFingerprint[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    try {
      setLoading(true);
      setItems(await getPaymentConversations(session));
      setError(null);
    } catch {
      setError("Les conversations sont indisponibles.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);

  useEffect(() => {
    void load();
  }, [load]);

  const openConversation = async (conversation: PaymentConversation) => {
    if (session === null) return;
    setSelected(conversation);
    setMessages([]);
    try {
      const [page, { material }] = await Promise.all([
        getPaymentConversationEnvelopes(session, conversation.publicReference),
        ensureConversationCryptoReady(session),
      ]);
      setMessages(
        page.items.map((envelope) =>
          decryptConversationEnvelope(
            material,
            envelope.message.senderDeviceKey.publicKey,
            envelope,
          ),
        ),
      );
      setNextEnvelopeCursor(page.nextCursor);
      setError(null);
    } catch {
      setError("Le fil chiffré ne peut pas être ouvert sur cet appareil.");
    }
  };

  const loadOlderMessages = async () => {
    if (session === null || selected === null || nextEnvelopeCursor === null) return;
    try {
      const [page, { material }] = await Promise.all([
        getPaymentConversationEnvelopes(session, selected.publicReference, nextEnvelopeCursor),
        ensureConversationCryptoReady(session),
      ]);
      const older = page.items.map((envelope) =>
        decryptConversationEnvelope(material, envelope.message.senderDeviceKey.publicKey, envelope),
      );
      setMessages((current) => [...older, ...current]);
      setNextEnvelopeCursor(page.nextCursor);
    } catch {
      setError("Les messages plus anciens ne peuvent pas être chargés sur cet appareil.");
    }
  };

  const send = async () => {
    if (session === null || selected === null || draft.trim().length === 0) return;
    try {
      await sendEncryptedConversationMessage(session, selected.publicReference, draft.trim());
      setDraft("");
      setNeedsKeyConfirmation(false);
      setKeyFingerprints([]);
      await openConversation(selected);
    } catch (caught) {
      if (caught instanceof ConversationKeyConfirmationRequired) {
        setNeedsKeyConfirmation(true);
        setKeyFingerprints(caught.keys);
        setError("Confirmez les clés de sécurité avant le premier message.");
      } else setError(caught instanceof Error ? caught.message : "Envoi impossible.");
    }
  };

  if (session === null || connectionState !== "online")
    return <ContentState state="empty" message="Connectez-vous pour accéder aux conversations." />;
  if (loading) return <ContentState state="loading" message="Chargement des conversations…" />;
  if (selected === null)
    return (
      <ScrollView contentContainerStyle={styles.list}>
        <View style={styles.heading}>
          <Text style={styles.title}>Conversations</Text>
          <Text style={styles.copy}>Paiements et groupes Mansa.</Text>
        </View>
        {error === null ? null : <Text style={styles.error}>{error}</Text>}
        {items.length === 0 ? (
          <ContentState
            state="empty"
            message="Vos prochains virements Mansa créeront ici un fil privé."
          />
        ) : (
          items.map((item) => (
            <MotionPressable
              key={item.publicReference}
              onPress={() => {
                void openConversation(item);
              }}
              style={styles.row}
            >
              <View style={styles.avatar}>
                <MansaIcon
                  color={colors.text}
                  name={item.kind === "GROUP" ? "services" : "message"}
                  size={19}
                />
              </View>
              <View style={styles.rowCopy}>
                <Text style={styles.rowTitle}>{conversationTitle(item)}</Text>
                <Text style={styles.rowMeta}>
                  {item.kind === "GROUP" ? "Groupe" : "Paiement direct"}
                </Text>
              </View>
              <MansaIcon color={colors.textMuted} name="chevronRight" size={18} />
            </MotionPressable>
          ))
        )}
      </ScrollView>
    );
  return (
    <View style={styles.detail}>
      <View style={styles.detailHeader}>
        <MotionPressable
          accessibilityLabel="Retour aux conversations"
          onPress={() => {
            setSelected(null);
          }}
          style={styles.iconButton}
        >
          <MansaIcon name="chevronLeft" />
        </MotionPressable>
        <View>
          <Text style={styles.rowTitle}>{conversationTitle(selected)}</Text>
          <Text style={styles.rowMeta}>Chiffré de bout en bout</Text>
        </View>
      </View>
      <View style={styles.actions}>
        {selected.kind === "GROUP" && selected.expenseGroup !== null ? (
          <MotionPressable
            accessibilityLabel="Diviser une dépense avec ce groupe"
            onPress={() => {
              if (selected.expenseGroup !== null)
                onSplitExpenseGroup(selected.expenseGroup.publicReference);
            }}
            style={styles.action}
          >
            <Text style={styles.actionText}>Diviser</Text>
          </MotionPressable>
        ) : directRecipientHandle(selected) === null ? null : (
          <>
            <MotionPressable
              accessibilityLabel="Envoyer de l’argent à ce contact"
              onPress={() => {
                const handle = directRecipientHandle(selected);
                if (handle !== null) onSendToRecipient(handle);
              }}
              style={styles.action}
            >
              <Text style={styles.actionText}>Envoyer</Text>
            </MotionPressable>
            <MotionPressable
              accessibilityLabel="Demander de l’argent à ce contact"
              onPress={() => {
                const handle = directRecipientHandle(selected);
                if (handle !== null) onRequestFromRecipient(handle);
              }}
              style={styles.action}
            >
              <Text style={styles.actionText}>Demander</Text>
            </MotionPressable>
          </>
        )}
      </View>
      <ScrollView contentContainerStyle={styles.messages}>
        {nextEnvelopeCursor === null ? null : (
          <MotionPressable
            accessibilityLabel="Charger les messages plus anciens"
            onPress={() => {
              void loadOlderMessages();
            }}
            style={styles.older}
          >
            <Text style={styles.olderText}>Messages plus anciens</Text>
          </MotionPressable>
        )}
        {messages.length === 0 ? (
          <ContentState state="empty" message="Aucun message dans ce fil." />
        ) : (
          messages.map((message, index) => (
            <View key={`${message}-${String(index)}`} style={styles.message}>
              <Text style={styles.messageCopy}>{message}</Text>
            </View>
          ))
        )}
      </ScrollView>
      {error === null ? null : <Text style={styles.error}>{error}</Text>}
      {!needsKeyConfirmation ? null : (
        <View style={styles.keyConfirmation}>
          <Text style={styles.keyTitle}>Vérifiez les clés</Text>
          <Text style={styles.keyCopy}>
            Comparez ces empreintes avec votre contact avant de confirmer.
          </Text>
          {keyFingerprints.map((key) => (
            <Text key={key.keyId} selectable style={styles.fingerprint}>
              {key.fingerprint}
            </Text>
          ))}
          <MotionPressable
            onPress={() => {
              void confirmConversationKeys(session, selected.publicReference)
                .then(() => {
                  setNeedsKeyConfirmation(false);
                  setKeyFingerprints([]);
                  setError(null);
                })
                .catch(() => {
                  setError("Confirmation des clés impossible.");
                });
            }}
            style={styles.confirm}
          >
            <Text style={styles.confirmText}>J’ai vérifié les clés</Text>
          </MotionPressable>
        </View>
      )}
      <View style={styles.composer}>
        <TextInput
          onChangeText={setDraft}
          placeholder="Écrire un message"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={draft}
        />
        <MotionPressable
          accessibilityLabel="Envoyer le message chiffré"
          onPress={() => {
            void send();
          }}
          style={styles.send}
        >
          <MansaIcon color={colors.background} name="transfer" size={18} />
        </MotionPressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm, padding: spacing.md },
  heading: { gap: 4, paddingBottom: spacing.sm },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  copy: { color: colors.textMuted, fontSize: typography.body },
  error: { color: colors.danger, fontSize: typography.caption },
  row: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.055)",
    borderColor: "rgba(255,255,255,0.10)",
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
  },
  avatar: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.09)",
    borderRadius: radius.pill,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  rowCopy: { flex: 1, gap: 2 },
  rowTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  rowMeta: { color: colors.textMuted, fontSize: typography.caption },
  detail: { flex: 1, gap: spacing.sm, padding: spacing.md },
  detailHeader: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  iconButton: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: radius.pill,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  action: {
    backgroundColor: "rgba(255,255,255,0.07)",
    borderColor: "rgba(255,255,255,0.13)",
    borderRadius: radius.pill,
    borderWidth: 1,
    minHeight: 34,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
  },
  actionText: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
  messages: { flexGrow: 1, gap: spacing.sm, justifyContent: "flex-end" },
  older: { alignSelf: "center", paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  olderText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  message: {
    alignSelf: "flex-end",
    backgroundColor: "rgba(255,255,255,0.11)",
    borderRadius: radius.lg,
    maxWidth: "82%",
    padding: spacing.sm,
  },
  messageCopy: { color: colors.text, fontSize: typography.body },
  composer: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  input: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderColor: "rgba(255,255,255,0.12)",
    borderRadius: radius.pill,
    borderWidth: 1,
    color: colors.text,
    flex: 1,
    minHeight: 46,
    paddingHorizontal: spacing.md,
  },
  send: {
    alignItems: "center",
    backgroundColor: colors.text,
    borderRadius: radius.pill,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  keyConfirmation: {
    backgroundColor: "rgba(206,169,93,0.08)",
    borderColor: "rgba(206,169,93,0.24)",
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.sm,
  },
  keyTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  keyCopy: { color: colors.textMuted, fontSize: typography.caption },
  fingerprint: { color: colors.text, fontFamily: "monospace", fontSize: typography.caption },
  confirm: {
    alignItems: "center",
    backgroundColor: "rgba(206,169,93,0.17)",
    borderColor: "rgba(206,169,93,0.5)",
    borderRadius: radius.pill,
    borderWidth: 1,
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
  },
  confirmText: { color: colors.text, fontWeight: "800" },
});
