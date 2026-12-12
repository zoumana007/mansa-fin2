import { useCallback, useEffect, useRef, useState } from "react";
import { Image, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MotionPressable } from "@mansa/mobile-ui";

import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  getPaymentConversationEnvelopes,
  getPaymentConversations,
  getOwnPaymentConversation,
  getConversationExpenses,
  getConversationTransfers,
  type ConversationExpense,
  type ConversationTransfer,
  type PaymentConversation,
} from "../api/payment-conversations";
import { ContentState } from "../components/ContentState";
import { MansaIcon } from "../components/MansaIcon";
import { ActionButton } from "../components/ActionButton";
import { ClientModal } from "../components/ClientModal";
import { ActivityReceiptScreen } from "./ActivityReceiptScreen";
import { readOperationReceiptPreview } from "../services/operation-receipt-preview";
import type { ActivityReceipt } from "../utils/activity-receipt";
import { formatMinorAmount } from "../api/wallet";
import { transferStatusLabel } from "../api/transfers";
import {
  conversationBackgrounds,
  type ConversationBackgroundId,
} from "../theme/conversation-background";
import {
  importConversationPhoto,
  loadConversationBackground,
  saveConversationPreset,
  type ConversationBackground,
} from "../services/conversation-background-device";
import { conversationTimeline, type ConversationText } from "../utils/conversation-timeline";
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
import { canonicalMansaClientVisualDirection as visual } from "../theme/canonical-visual-direction";

function conversationTitle(conversation: PaymentConversation) {
  if (conversation.kind === "GROUP") return conversation.expenseGroup?.name ?? "Groupe de dépenses";
  const participant = conversation.participants[0]?.user.profile;
  return participant?.firstName ?? participant?.mansaIdentifier ?? "Contact Mansa";
}

function directRecipientHandle(conversation: PaymentConversation) {
  return conversation.participants[0]?.user.profile?.mansaIdentifier?.replace(/^@/, "") ?? null;
}

type Props = ClientRuntime & {
  onSendToRecipient: (recipientHandle: string) => void;
  onRequestFromRecipient: (recipientHandle: string) => void;
  onSplitExpenseGroup: (groupReference: string, conversationReference: string) => void;
  onOpenExpenseRequest: (
    reference: string,
    conversationReference: string,
    expenseReference: string,
  ) => void;
  onManageExpense: (reference: string, conversationReference: string) => void;
  conversationToReopen?: string | null;
  onConsumeConversationToReopen?: () => void;
  expenseToReopen?: { conversationReference: string; expenseReference: string } | null;
  onConsumeExpenseToReopen?: () => void;
};
type Operation =
  | { kind: "transfer"; value: ConversationTransfer }
  | { kind: "expense"; value: ConversationExpense };

export function ConversationsScreen(props: Props) {
  return (
    <ConversationJourney
      key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function ConversationJourney({
  session,
  connectionState,
  onSendToRecipient,
  onRequestFromRecipient,
  onSplitExpenseGroup,
  onOpenExpenseRequest,
  onManageExpense,
  conversationToReopen,
  onConsumeConversationToReopen,
  expenseToReopen,
  onConsumeExpenseToReopen,
}: Props) {
  const [items, setItems] = useState<PaymentConversation[]>([]);
  const [selected, setSelected] = useState<PaymentConversation | null>(null);
  const [messages, setMessages] = useState<ConversationText[]>([]);
  const [expenses, setExpenses] = useState<ConversationExpense[]>([]);
  const [transfers, setTransfers] = useState<ConversationTransfer[]>([]);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [transferError, setTransferError] = useState(false);
  const [expenseError, setExpenseError] = useState(false);
  const [expenseReturnError, setExpenseReturnError] = useState<string | null>(null);
  const [expenseRevision, setExpenseRevision] = useState(0);
  const [operationsRefreshing, setOperationsRefreshing] = useState(false);
  const [background, setBackground] = useState<{
    reference: string;
    value: ConversationBackground;
  } | null>(null);
  const [backgroundEditor, setBackgroundEditor] = useState(false);
  const [backgroundBusy, setBackgroundBusy] = useState(false);
  const [backgroundError, setBackgroundError] = useState<string | null>(null);
  const backgroundMutation = useRef(false);
  const openThread = useRef<string | null>(null);
  const resumedThread = useRef<string | null>(null);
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

  const selectedReference = selected?.publicReference;
  const directThread = selected?.kind === "DIRECT";
  useEffect(() => {
    if (session === null || selectedReference === undefined || connectionState !== "online") return;
    let active = true;
    setOperationsRefreshing(true);
    const expensesRead = getConversationExpenses(session, selectedReference)
      .then((shares) => {
        if (active) {
          setExpenses(shares);
          setExpenseError(false);
        }
      })
      .catch(() => {
        if (active) setExpenseError(true);
      });
    const transfersRead = directThread
      ? getConversationTransfers(session, selectedReference)
          .then((rows) => {
            if (active) {
              setTransfers(rows);
              setTransferError(false);
            }
          })
          .catch(() => {
            if (active) setTransferError(true);
          })
      : Promise.resolve();
    void Promise.allSettled([expensesRead, transfersRead]).then(() => {
      if (active) setOperationsRefreshing(false);
    });
    return () => {
      active = false;
    };
  }, [session, selectedReference, directThread, connectionState, expenseRevision]);

  const expenseReturnReference =
    selectedReference !== undefined && expenseToReopen?.conversationReference === selectedReference
      ? expenseToReopen.expenseReference
      : undefined;
  useEffect(() => {
    if (
      session === null ||
      selectedReference === undefined ||
      connectionState !== "online" ||
      expenseReturnReference === undefined
    )
      return;
    let active = true;
    setExpenseReturnError(null);
    void getConversationExpenses(session, selectedReference, fetch, expenseReturnReference)
      .then(([expense]) => {
        if (!active || openThread.current !== selectedReference) return;
        if (expense === undefined)
          setExpenseReturnError("Cette dépense n’est plus disponible dans ce fil.");
        else setOperation((current) => current ?? { kind: "expense", value: expense });
        onConsumeExpenseToReopen?.();
      })
      .catch(() => {
        if (active && openThread.current === selectedReference)
          setExpenseReturnError(
            "Impossible de rouvrir cette dépense. Actualisez les opérations pour réessayer.",
          );
      });
    return () => {
      active = false;
    };
  }, [
    session,
    selectedReference,
    connectionState,
    expenseReturnReference,
    expenseRevision,
    onConsumeExpenseToReopen,
  ]);

  const refreshOperations = () => {
    if (!operationsRefreshing) setExpenseRevision((current) => current + 1);
  };

  const apiBaseUrl = session?.apiBaseUrl;
  const payerWalletId = session?.payerWalletId;
  useEffect(() => {
    if (apiBaseUrl === undefined || payerWalletId === undefined || selectedReference === undefined)
      return;
    let active = true;
    void loadConversationBackground({ apiBaseUrl, payerWalletId }, selectedReference)
      .then((value) => {
        if (active) setBackground({ reference: selectedReference, value });
      })
      .catch(() => {
        if (active) setBackgroundError("Impossible de charger ce fond.");
      });
    return () => {
      active = false;
    };
  }, [apiBaseUrl, payerWalletId, selectedReference]);

  const openConversation = useCallback(
    async (conversation: PaymentConversation) => {
      if (session === null) return;
      const reference = conversation.publicReference;
      if (openThread.current !== reference) {
        setExpenses([]);
        setOperation(null);
        setTransfers([]);
        setTransferError(false);
        setExpenseError(false);
        setExpenseReturnError(null);
        setDraft("");
        setNeedsKeyConfirmation(false);
        setKeyFingerprints([]);
        setBackgroundEditor(false);
        setBackgroundError(null);
      }
      openThread.current = reference;
      setSelected(conversation);
      setMessages([]);
      setNextEnvelopeCursor(null);
      try {
        const [page, { material }] = await Promise.all([
          getPaymentConversationEnvelopes(session, conversation.publicReference),
          ensureConversationCryptoReady(session),
        ]);
        if (openThread.current !== reference) return;
        setMessages(
          page.items.map((envelope) => ({
            id: envelope.message.publicReference,
            createdAt: envelope.message.createdAt,
            text: decryptConversationEnvelope(
              material,
              envelope.message.senderDeviceKey.publicKey,
              envelope,
            ),
          })),
        );
        setNextEnvelopeCursor(page.nextCursor);
        setError(null);
      } catch {
        if (openThread.current === reference)
          setError("Le fil chiffré ne peut pas être ouvert sur cet appareil.");
      }
    },
    [session],
  );

  useEffect(() => {
    if (
      conversationToReopen == null ||
      session === null ||
      connectionState !== "online" ||
      loading ||
      resumedThread.current === conversationToReopen
    )
      return;
    const conversation = items.find((item) => item.publicReference === conversationToReopen);
    if (conversation !== undefined) {
      resumedThread.current = conversationToReopen;
      onConsumeConversationToReopen?.();
      void openConversation(conversation);
      return;
    }
    let active = true;
    void getOwnPaymentConversation(session, conversationToReopen)
      .then((thread) => {
        if (!active || openThread.current !== null) return;
        resumedThread.current = conversationToReopen;
        onConsumeConversationToReopen?.();
        void openConversation(thread);
      })
      .catch(() => {
        if (!active || openThread.current !== null) return;
        resumedThread.current = conversationToReopen;
        setError("Impossible de rouvrir cette discussion. Vous pouvez réessayer.");
      });
    return () => {
      active = false;
    };
  }, [
    conversationToReopen,
    connectionState,
    items,
    loading,
    onConsumeConversationToReopen,
    openConversation,
    session,
  ]);

  const loadOlderMessages = async () => {
    if (session === null || selected === null || nextEnvelopeCursor === null) return;
    try {
      const [page, { material }] = await Promise.all([
        getPaymentConversationEnvelopes(session, selected.publicReference, nextEnvelopeCursor),
        ensureConversationCryptoReady(session),
      ]);
      if (openThread.current !== selected.publicReference) return;
      const older = page.items.map((envelope) => ({
        id: envelope.message.publicReference,
        createdAt: envelope.message.createdAt,
        text: decryptConversationEnvelope(
          material,
          envelope.message.senderDeviceKey.publicKey,
          envelope,
        ),
      }));
      setMessages((current) => [
        ...older.filter((entry) => !current.some((item) => item.id === entry.id)),
        ...current,
      ]);
      setNextEnvelopeCursor(page.nextCursor);
    } catch {
      setError("Les messages plus anciens ne peuvent pas être chargés sur cet appareil.");
    }
  };

  const chooseBackground = async (option: ConversationBackgroundId | "import") => {
    if (session === null || selectedReference === undefined || backgroundMutation.current) return;
    backgroundMutation.current = true;
    setBackgroundBusy(true);
    setBackgroundError(null);
    try {
      const value =
        option === "import"
          ? await importConversationPhoto(session, selectedReference)
          : await saveConversationPreset(session, selectedReference, option);
      if (value !== null && openThread.current === selectedReference) {
        setBackground({ reference: selectedReference, value });
        setBackgroundEditor(false);
      }
    } catch (caught) {
      if (openThread.current === selectedReference)
        setBackgroundError(
          caught instanceof Error ? caught.message : "Le fond n’a pas pu être enregistré.",
        );
    } finally {
      backgroundMutation.current = false;
      setBackgroundBusy(false);
    }
  };

  const send = async () => {
    if (session === null || selected === null || draft.trim().length === 0) return;
    try {
      await sendEncryptedConversationMessage(session, selected.publicReference, draft.trim());
      if (openThread.current !== selected.publicReference) return;
      setDraft("");
      setNeedsKeyConfirmation(false);
      setKeyFingerprints([]);
      await openConversation(selected);
    } catch (caught) {
      if (openThread.current !== selected.publicReference) return;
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
        {error === null ? null : (
          <>
            <Text style={styles.error}>{error}</Text>
            <ActionButton
              accessibilityHint="Revérifie les discussions de ce compte"
              variant="secondary"
              onPress={() => {
                resumedThread.current = null;
                void load();
              }}
            >
              Réessayer
            </ActionButton>
          </>
        )}
        {items.length === 0 && error !== null ? null : items.length === 0 ? (
          <ContentState
            state="empty"
            message="Vos prochains virements Mansa créeront ici un fil privé."
          />
        ) : (
          items.map((item) => (
            <MotionPressable
              key={item.publicReference}
              onPress={() => {
                onConsumeConversationToReopen?.();
                onConsumeExpenseToReopen?.();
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
  const appearance = background?.reference === selected.publicReference ? background.value : null;
  const presetColor =
    appearance?.kind === "preset"
      ? conversationBackgrounds.find((item) => item.id === appearance.id)?.color
      : undefined;
  const timeline = conversationTimeline(messages, expenses, transfers);
  return (
    <View
      style={[styles.detail, presetColor === undefined ? null : { backgroundColor: presetColor }]}
    >
      {appearance?.kind === "photo" ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image
            accessible={false}
            resizeMode="cover"
            source={{ uri: appearance.uri }}
            style={styles.backgroundImage}
          />
          <View style={styles.backgroundShade} />
        </View>
      ) : null}
      <View style={styles.detailHeader}>
        <MotionPressable
          accessibilityLabel="Retour aux conversations"
          onPress={() => {
            openThread.current = null;
            onConsumeExpenseToReopen?.();
            setSelected(null);
          }}
          style={styles.iconButton}
        >
          <MansaIcon name="chevronLeft" />
        </MotionPressable>
        <View style={styles.rowCopy}>
          <Text style={styles.rowTitle}>{conversationTitle(selected)}</Text>
          <Text style={styles.rowMeta}>Chiffré de bout en bout</Text>
        </View>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Changer le fond de la discussion"
          style={styles.iconButton}
          onPress={() => {
            setBackgroundEditor(true);
          }}
        >
          <MansaIcon color={colors.text} name="sparkle" />
        </MotionPressable>
      </View>
      <ClientModal
        visible={backgroundEditor}
        onRequestClose={() => {
          if (!backgroundBusy) setBackgroundEditor(false);
        }}
      >
        <ScrollView contentContainerStyle={styles.backgroundOptions}>
          <Text accessibilityRole="header" style={styles.title}>
            Fond de la discussion
          </Text>
          <Text style={styles.copy}>
            Visible uniquement sur cet appareil. La photo n’est pas envoyée aux autres participants.
          </Text>
          <View style={styles.actions}>
            {conversationBackgrounds.map((preset) => (
              <MotionPressable
                key={preset.id}
                accessibilityRole="button"
                accessibilityLabel={preset.label}
                accessibilityState={{
                  selected: appearance?.kind === "preset" && appearance.id === preset.id,
                  disabled: backgroundBusy,
                }}
                disabled={backgroundBusy}
                onPress={() => {
                  void chooseBackground(preset.id);
                }}
                style={[styles.swatch, { backgroundColor: preset.color }]}
              >
                <Text style={styles.actionText}>{preset.label}</Text>
              </MotionPressable>
            ))}
          </View>
          {backgroundError === null ? null : (
            <ContentState state="error" message={backgroundError} />
          )}
          <ActionButton
            accessibilityHint="Choisit une photo JPEG ou PNG à conserver sur le téléphone"
            disabled={backgroundBusy}
            onPress={() => void chooseBackground("import")}
          >
            Importer une photo
          </ActionButton>
          <ActionButton
            accessibilityHint="Restaure le fond Mansa"
            disabled={backgroundBusy}
            variant="secondary"
            onPress={() => void chooseBackground("default")}
          >
            Fond par défaut
          </ActionButton>
          <ActionButton
            accessibilityHint="Ferme les réglages du fond"
            disabled={backgroundBusy}
            variant="secondary"
            onPress={() => {
              setBackgroundEditor(false);
            }}
          >
            Fermer
          </ActionButton>
        </ScrollView>
      </ClientModal>
      {operation === null ? null : (
        <ConversationOperationDetails
          key={operation.value.publicReference}
          operation={operation}
          session={session}
          onClose={() => {
            setOperation(null);
          }}
          onOpenExpenseRequest={(reference, expenseReference) => {
            onOpenExpenseRequest(reference, selected.publicReference, expenseReference);
          }}
          onManageExpense={(reference) => {
            onManageExpense(reference, selected.publicReference);
          }}
        />
      )}
      <View style={styles.actions}>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Actualiser les opérations de la discussion"
          accessibilityState={{ disabled: operationsRefreshing, busy: operationsRefreshing }}
          disabled={operationsRefreshing}
          onPress={refreshOperations}
          style={styles.action}
        >
          <Text style={styles.actionText}>
            {operationsRefreshing ? "Actualisation…" : "Actualiser"}
          </Text>
        </MotionPressable>
        {selected.kind === "GROUP" && selected.expenseGroup !== null ? (
          <MotionPressable
            accessibilityLabel="Diviser une dépense avec ce groupe"
            onPress={() => {
              if (selected.expenseGroup !== null)
                onSplitExpenseGroup(
                  selected.expenseGroup.publicReference,
                  selected.publicReference,
                );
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
      <ScrollView
        contentContainerStyle={styles.messages}
        refreshControl={
          <RefreshControl
            refreshing={operationsRefreshing}
            onRefresh={refreshOperations}
            tintColor={colors.textMuted}
          />
        }
      >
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
        {expenseError || transferError ? (
          <ActionButton
            accessibilityHint="Recharge les partages sans toucher aux messages"
            variant="secondary"
            disabled={operationsRefreshing}
            onPress={refreshOperations}
          >
            Réessayer les opérations
          </ActionButton>
        ) : null}
        {timeline.length === 0 && operationsRefreshing ? (
          <ContentState state="loading" message="Vérification des opérations du fil…" />
        ) : timeline.length === 0 ? (
          <ContentState state="empty" message="Aucun message dans ce fil." />
        ) : (
          timeline.map((entry) =>
            entry.kind === "message" ? (
              <View key={entry.id} style={styles.message}>
                <Text style={styles.messageCopy}>{entry.message.text}</Text>
              </View>
            ) : entry.kind === "transfer" ? (
              <MotionPressable
                key={entry.id}
                accessibilityRole="button"
                accessibilityLabel="Voir le détail de l’opération"
                onPress={() => {
                  setOperation({ kind: "transfer", value: entry.transfer });
                }}
                style={styles.expenseCard}
              >
                <Text style={styles.rowMeta}>
                  {entry.transfer.publicReference.startsWith("pay_") ? "PAIEMENT" : "VIREMENT"}{" "}
                  {entry.transfer.direction === "SENT" ? "ENVOYÉ" : "REÇU"} ·{" "}
                  {transferStatusLabel(entry.transfer.status)}
                </Text>
                <Text accessibilityRole="header" style={styles.rowTitle}>
                  {formatMinorAmount(entry.transfer.amount, entry.transfer.currencyCode)}
                </Text>
                <Text style={styles.rowMeta}>{entry.transfer.publicReference}</Text>
              </MotionPressable>
            ) : (
              <MotionPressable
                key={entry.id}
                accessibilityRole="button"
                accessibilityLabel="Voir le détail de la dépense partagée"
                onPress={() => {
                  setOperation({ kind: "expense", value: entry.expense });
                }}
              >
                <ConversationExpenseCard expense={entry.expense} />
              </MotionPressable>
            ),
          )
        )}
      </ScrollView>
      {error === null ? null : <Text style={styles.error}>{error}</Text>}
      {expenseReturnError === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {expenseReturnError}
        </Text>
      )}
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

const expenseStatus: Record<string, string> = {
  OPEN: "Ouvert",
  CLOSED: "Clôturé",
  CANCELLED: "Annulé",
  PAID: "Payée",
  PENDING: "En attente",
  DECLINED: "Refusée",
  EXPIRED: "Expirée",
};

function ConversationOperationDetails({
  operation,
  session,
  onClose,
  onOpenExpenseRequest,
  onManageExpense,
}: {
  operation: Operation;
  session: ClientSession;
  onClose: () => void;
  onOpenExpenseRequest: (reference: string, expenseReference: string) => void;
  onManageExpense: (reference: string) => void;
}) {
  const [receipt, setReceipt] = useState<ActivityReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const transferLink = operation.kind === "transfer" ? operation.value.receipt : undefined;
  const ownPart = operation.kind === "expense" ? operation.value.myPart : null;
  const partLink = ownPart?.receipt;
  const receiptIdentity =
    operation.kind === "transfer" && transferLink !== undefined
      ? {
          ...transferLink,
          operationReference: operation.value.publicReference,
          amount: operation.value.amount,
        }
      : partLink !== undefined && ownPart !== null
        ? { ...partLink, amount: ownPart.amount }
        : null;
  const showReceipt = async () => {
    if (pending.current || receiptIdentity === null) return;
    pending.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const result = await readOperationReceiptPreview(session, {
        kind: "TRANSFER",
        ...receiptIdentity,
        currencyCode: operation.value.currencyCode,
      });
      if (mounted.current) setReceipt(result);
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const back = () => {
    if (receipt === null) onClose();
    else setReceipt(null);
  };
  const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" }).format(
    new Date(operation.value.createdAt),
  );
  const payableReference =
    operation.kind === "expense" ? operation.value.myPart?.requestReference : undefined;
  return (
    <ClientModal visible presentationStyle="fullScreen" onRequestClose={back}>
      <SafeAreaView style={styles.operationSurface}>
        {receipt !== null ? (
          <ActivityReceiptScreen onBack={back} receipt={receipt} session={session} />
        ) : (
          <ScrollView contentContainerStyle={styles.backgroundOptions}>
            <ActionButton
              accessibilityHint="Retourne à la discussion"
              variant="secondary"
              onPress={back}
            >
              Retour
            </ActionButton>
            <Text accessibilityRole="header" style={styles.title}>
              {operation.kind === "expense"
                ? "Dépense partagée"
                : operation.value.publicReference.startsWith("pay_")
                  ? "Paiement"
                  : "Virement"}
            </Text>
            {operation.kind === "expense" ? (
              <ConversationExpenseCard expense={operation.value} />
            ) : (
              <View style={styles.expenseCard}>
                <Text style={styles.rowMeta}>
                  {operation.value.direction === "SENT" ? "Envoyé" : "Reçu"} ·{" "}
                  {transferStatusLabel(operation.value.status)}
                </Text>
                <Text style={styles.title}>
                  {formatMinorAmount(operation.value.amount, operation.value.currencyCode)}
                </Text>
                <Text selectable style={styles.copy}>
                  Référence : {operation.value.publicReference}
                </Text>
              </View>
            )}
            <Text style={styles.copy}>{date}</Text>
            {operation.kind === "expense" && operation.value.canManage === true ? (
              <ActionButton
                accessibilityHint="Ouvre le suivi de ce partage sans modifier les paiements"
                onPress={() => {
                  onManageExpense(operation.value.publicReference);
                }}
              >
                Suivre ce partage
              </ActionButton>
            ) : null}
            {payableReference !== undefined ? (
              <ActionButton
                accessibilityHint="Ouvre votre demande de règlement sans débiter le portefeuille"
                onPress={() => {
                  onOpenExpenseRequest(payableReference, operation.value.publicReference);
                }}
              >
                Ouvrir ma part
              </ActionButton>
            ) : null}
            {failed ? (
              <ContentState
                state="error"
                message="Impossible de vérifier le reçu. Réessayez sans relancer l’opération."
              />
            ) : null}
            {receiptIdentity === null ? null : (
              <ActionButton
                accessibilityHint="Ouvre le reçu officiel et les options PDF"
                disabled={busy}
                onPress={() => void showReceipt()}
              >
                {busy ? "Vérification du reçu…" : "Voir le reçu"}
              </ActionButton>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </ClientModal>
  );
}

function ConversationExpenseCard({ expense }: { expense: ConversationExpense }) {
  const progress = expense.progress;
  const pending = expense.status === "OPEN" ? (progress?.pending ?? 0) : 0;
  const breakdown = progress?.breakdown;
  const labels = [
    [
      expense.status === "OPEN" ? (breakdown?.awaitingPayment ?? 0) : 0,
      "En attente de paiement Mansa",
    ],
    [expense.status === "OPEN" ? (breakdown?.unsent ?? 0) : 0, "Sans demande envoyée"],
    [
      expense.status === "OPEN" ? (breakdown?.guests ?? 0) : 0,
      "Invités externes (hors encaissement Mansa)",
    ],
    [breakdown?.expired ?? 0, "Parts expirées"],
  ] as const;
  return (
    <View style={styles.expenseCard}>
      <Text style={styles.rowMeta}>
        DÉPENSE PARTAGÉE · {expenseStatus[expense.status] ?? expense.status}
      </Text>
      <Text accessibilityRole="header" style={styles.rowTitle}>
        {formatMinorAmount(expense.totalAmount, expense.currencyCode)}
      </Text>
      {progress === undefined ? null : (
        <View style={styles.expenseProgress}>
          <Text style={styles.copy}>
            {progress.paid} sur {progress.total}{" "}
            {progress.total === 1 ? "part réglée" : "parts réglées"}
            {pending === 0 || breakdown !== undefined ? "" : ` · ${String(pending)} en attente`}
          </Text>
          {labels.map(([count, label]) =>
            count === 0 ? null : (
              <Text key={label} style={styles.copy}>
                {label} : {count}
              </Text>
            ),
          )}
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="Parts réglées"
            accessibilityValue={{ min: 0, max: progress.total, now: progress.paid }}
            style={styles.expenseProgressTrack}
          >
            <View
              style={[
                styles.expenseProgressFill,
                { width: `${String((progress.paid / progress.total) * 100)}%` as `${number}%` },
              ]}
            />
          </View>
        </View>
      )}
      {expense.myPart === null ? null : (
        <Text style={styles.copy}>
          Votre part : {formatMinorAmount(expense.myPart.amount, expense.currencyCode)} ·{" "}
          {expense.status === "OPEN" &&
          expense.myPart.status === "PENDING" &&
          expense.myPart.requestReference === undefined
            ? "Aucune demande disponible"
            : (expenseStatus[expense.myPart.status] ?? expense.myPart.status)}
        </Text>
      )}
      <Text selectable style={styles.rowMeta}>
        {expense.publicReference}
      </Text>
    </View>
  );
}

const f = visual.foundations;
const styles = StyleSheet.create({
  expenseProgress: { gap: spacing.xs, paddingVertical: spacing.xs },
  expenseProgressTrack: {
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255,255,255,0.12)",
    overflow: "hidden",
  },
  expenseProgressFill: {
    height: "100%",
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
  },
  operationSurface: { flex: 1, backgroundColor: colors.background },
  backgroundImage: { width: "100%", height: "100%" },
  backgroundShade: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(8,10,14,0.70)" },
  backgroundOptions: {
    backgroundColor: colors.background,
    flexGrow: 1,
    gap: spacing.md,
    padding: spacing.lg,
    paddingTop: spacing.xl,
  },
  swatch: {
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
  expenseCard: {
    alignSelf: "stretch",
    backgroundColor: "#191C23",
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  list: { backgroundColor: f.canvas, flexGrow: 1, padding: spacing.md },
  heading: { gap: 4, paddingBottom: spacing.sm },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  copy: { color: colors.textMuted, fontSize: typography.body },
  error: { color: colors.danger, fontSize: typography.caption },
  row: {
    alignItems: "center",
    borderBottomColor: f.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 60,
    paddingVertical: spacing.sm,
  },
  avatar: {
    alignItems: "center",
    backgroundColor: f.raisedSurface,
    borderRadius: radius.pill,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  rowCopy: { flex: 1, gap: 2 },
  rowTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  rowMeta: { color: colors.textMuted, fontSize: typography.caption },
  detail: { flex: 1, gap: spacing.sm, padding: spacing.md },
  detailHeader: {
    alignItems: "center",
    borderBottomColor: f.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  iconButton: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: radius.pill,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  action: {
    backgroundColor: "rgba(255,255,255,0.07)",
    borderColor: "rgba(255,255,255,0.13)",
    borderRadius: radius.pill,
    borderWidth: 1,
    minHeight: 44,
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
    backgroundColor: f.raisedSurface,
    borderColor: f.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    color: colors.text,
    flex: 1,
    minHeight: 46,
    paddingHorizontal: spacing.md,
  },
  send: {
    alignItems: "center",
    backgroundColor: f.primaryCta,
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
