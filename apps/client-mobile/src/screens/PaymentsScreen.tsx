import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SharedRequestEntry } from "../api/payment-request-link";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";
import { ClientMotionFrame } from "../components/ClientMotionFrame";
import type { ClientRuntime } from "../api/client-session";
import { getClientCapabilities, type ClientCapabilityDecision } from "../api/capabilities";
import { CLIENT_CAPABILITY_KEYS } from "../api/capability-keys";
import { ContentState } from "../components/ContentState";
import { radius, spacing, typography } from "../theme/tokens";
import { canonicalMansaClientVisualDirection as visual } from "../theme/canonical-visual-direction";
import { PaymentHistoryScreen } from "./PaymentHistoryScreen";
import { MansaTransferScreen } from "./MansaTransferScreen";
import { PaymentRequestScreen } from "./PaymentRequestScreen";
import { BeneficiariesScreen } from "./BeneficiariesScreen";
import { QrPaymentScreen } from "./QrPaymentScreen";
import { TransferHistoryScreen } from "./TransferHistoryScreen";
import { ScheduledTransfersScreen } from "./ScheduledTransfersScreen";
import { ExpenseShareScreen } from "./ExpenseShareScreen";
import { TransferQuickSheet } from "../components/TransferQuickSheet";
import type { ClientTransfer } from "../api/transfers";
import type { WalletHistoryEntry } from "../api/wallet";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { ConversationsScreen } from "./ConversationsScreen";

export type PaymentView =
  | "Payer"
  | "Envoyer"
  | "Demander"
  | "Bénéficiaires"
  | "Planifiés"
  | "Dépenses"
  | "Paiements"
  | "Transferts"
  | "Conversations";

const transferTheme = visual.spaces.transfers;
const foundation = visual.foundations;
const paymentViews = ["Payer", "Paiements"] as const satisfies readonly PaymentView[];
const transferViews = [
  "Payer",
  "Envoyer",
  "Demander",
  "Bénéficiaires",
  "Planifiés",
  "Dépenses",
  "Conversations",
  "Transferts",
] as const satisfies readonly PaymentView[];
const paymentViewIcons: Record<PaymentView, MansaIconName> = {
  Payer: "cards",
  Envoyer: "transfer",
  Demander: "plus",
  Bénéficiaires: "profile",
  Planifiés: "calendar",
  Dépenses: "activity",
  Conversations: "message",
  Paiements: "cards",
  Transferts: "transfer",
};

interface ExpenseThread {
  conversationReference: string;
  expenseReference: string;
}

export function PaymentsScreen({
  initialView: requestedInitialView,
  mode,
  expenseShareSource,
  onClearExpenseShareSource,
  quickSheetRequestKey,
  viewRequestKey,
  sharedRequest,
  onConsumeSharedRequest,
  activityExpenseRequest,
  onConsumeActivityExpenseRequest,
  onReturnToExpenseActivity,
  notificationRequestReference,
  onClearNotificationRequest,
  ...runtime
}: ClientRuntime & {
  initialView?: PaymentView;
  mode: "payment" | "transfer";
  expenseShareSource?: WalletHistoryEntry | null;
  onClearExpenseShareSource?: () => void;
  quickSheetRequestKey?: number;
  viewRequestKey?: number;
  sharedRequest?: SharedRequestEntry | null;
  onConsumeSharedRequest?: (id: number) => void;
  activityExpenseRequest?: string | null;
  onConsumeActivityExpenseRequest?: () => void;
  onReturnToExpenseActivity?: () => void;
  notificationRequestReference?: string | null;
  onClearNotificationRequest?: () => void;
}) {
  const defaultInitialView: PaymentView = mode === "payment" ? "Payer" : "Envoyer";
  const views: readonly PaymentView[] = mode === "payment" ? paymentViews : transferViews;
  const initialView =
    requestedInitialView !== undefined && views.includes(requestedInitialView)
      ? requestedInitialView
      : defaultInitialView;
  const [view, setView] = useState<PaymentView>(initialView);
  const [reviewedTransfer, setReviewedTransfer] = useState<ClientTransfer | null>(null);
  const [selectedRecipientHandle, setSelectedRecipientHandle] = useState<string | null>(null);
  const [requestedRecipientHandle, setRequestedRecipientHandle] = useState<string | null>(null);
  const [expenseRequestReference, setExpenseRequestReference] = useState<string | null>(null);
  const [expenseReturnThread, setExpenseReturnThread] = useState<ExpenseThread | null>(null);
  const [conversationToReopen, setConversationToReopen] = useState<string | null>(null);
  const [expenseToReopen, setExpenseToReopen] = useState<ExpenseThread | null>(null);
  const consumeExpenseRequest = useCallback(() => {
    setExpenseRequestReference(null);
    if (activityExpenseRequest != null) onConsumeActivityExpenseRequest?.();
  }, [activityExpenseRequest, onConsumeActivityExpenseRequest]);
  const consumeConversationToReopen = useCallback(() => {
    setConversationToReopen(null);
  }, []);
  const consumeExpenseToReopen = useCallback(() => {
    setExpenseToReopen(null);
  }, []);
  const returnToExpenseConversation = () => {
    if (expenseReturnThread === null) return;
    setExpenseToReopen(expenseReturnThread);
    setConversationToReopen(expenseReturnThread.conversationReference);
    setExpenseReturnThread(null);
    setExpenseRequestReference(null);
    setView("Conversations");
  };
  const [recipientRequestKey, setRecipientRequestKey] = useState(0);
  const [expenseGroupReference, setExpenseGroupReference] = useState<string | null>(null);
  const [trackedExpenseReference, setTrackedExpenseReference] = useState<string | null>(null);
  const [expenseGroupRequestKey, setExpenseGroupRequestKey] = useState(0);
  const [expenseGroupReturnConversation, setExpenseGroupReturnConversation] = useState<
    string | null
  >(null);
  const returnFromGroupExpense = () => {
    if (expenseGroupReturnConversation === null) return;
    setConversationToReopen(expenseGroupReturnConversation);
    setExpenseToReopen(
      trackedExpenseReference === null
        ? null
        : {
            conversationReference: expenseGroupReturnConversation,
            expenseReference: trackedExpenseReference,
          },
    );
    setExpenseGroupReturnConversation(null);
    setExpenseGroupReference(null);
    setTrackedExpenseReference(null);
    setView("Conversations");
  };
  const [decisions, setDecisions] = useState<Record<string, ClientCapabilityDecision>>({});
  const [capabilitiesLoaded, setCapabilitiesLoaded] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const consumedQuickSheetRequestKey = useRef(quickSheetRequestKey ?? 0);
  const capabilityKeys = useMemo(
    () =>
      mode === "payment"
        ? [CLIENT_CAPABILITY_KEYS.payments, CLIENT_CAPABILITY_KEYS.qrPayments]
        : [
            CLIENT_CAPABILITY_KEYS.transfers,
            CLIENT_CAPABILITY_KEYS.paymentRequests,
            CLIENT_CAPABILITY_KEYS.beneficiaries,
            CLIENT_CAPABILITY_KEYS.scheduledTransfers,
            CLIENT_CAPABILITY_KEYS.expenseSharing,
            CLIENT_CAPABILITY_KEYS.qrPayments,
          ],
    [mode],
  );

  useEffect(() => {
    setView(initialView);
    setExpenseReturnThread(null);
    setExpenseRequestReference(null);
    setTrackedExpenseReference(null);
    setExpenseGroupReturnConversation(null);
    setExpenseGroupReference(null);
  }, [initialView, viewRequestKey]);

  useEffect(() => {
    if (
      mode === "transfer" &&
      quickSheetRequestKey !== undefined &&
      quickSheetRequestKey > consumedQuickSheetRequestKey.current
    ) {
      consumedQuickSheetRequestKey.current = quickSheetRequestKey;
      setQuickSheetOpen(true);
    }
  }, [mode, quickSheetRequestKey]);

  useEffect(() => {
    const session = runtime.session;
    if (session === null || runtime.connectionState !== "online") return;
    let cancelled = false;
    setCapabilitiesLoaded(false);
    void getClientCapabilities(session, capabilityKeys)
      .then((entries) => {
        if (!cancelled) {
          setDecisions(entries);
          setCapabilitiesLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDecisions({});
          setCapabilitiesLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [capabilityKeys, runtime.connectionState, runtime.session]);
  const capabilityKey =
    view === "Payer"
      ? CLIENT_CAPABILITY_KEYS.qrPayments
      : view === "Paiements"
        ? CLIENT_CAPABILITY_KEYS.payments
        : view === "Demander"
          ? CLIENT_CAPABILITY_KEYS.paymentRequests
          : view === "Bénéficiaires"
            ? CLIENT_CAPABILITY_KEYS.beneficiaries
            : view === "Planifiés"
              ? CLIENT_CAPABILITY_KEYS.scheduledTransfers
              : view === "Dépenses"
                ? CLIENT_CAPABILITY_KEYS.expenseSharing
                : CLIENT_CAPABILITY_KEYS.transfers;
  const decision = decisions[capabilityKey];
  return (
    <View style={styles.container}>
      <ScrollView
        accessibilityRole="tablist"
        contentContainerStyle={styles.switcher}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.switcherViewport}
      >
        {views.map((item) => (
          <MotionPressable
            accessibilityLabel={item}
            accessibilityRole="tab"
            accessibilityState={{ selected: view === item }}
            key={item}
            onPress={() => {
              if (item !== "Dépenses") onClearExpenseShareSource?.();
              if (item !== "Demander") {
                setExpenseReturnThread(null);
                setExpenseRequestReference(null);
              }
              if (
                expenseGroupReturnConversation !== null &&
                (item !== "Dépenses" || trackedExpenseReference !== null)
              ) {
                setExpenseGroupReference(null);
                setExpenseGroupReturnConversation(null);
                setTrackedExpenseReference(null);
              }
              setView(item);
            }}
            style={[styles.option, view === item ? styles.selected : null]}
          >
            <MansaIcon
              color={view === item ? transferTheme.accent : foundation.textSecondary}
              name={paymentViewIcons[item]}
              size={18}
            />
            <Text style={[styles.text, view === item ? styles.selectedText : null]}>{item}</Text>
          </MotionPressable>
        ))}
      </ScrollView>
      <ClientMotionFrame kind="detail" route={view}>
        {runtime.session !== null && runtime.connectionState === "online" && !capabilitiesLoaded ? (
          <ContentState message="Vérification de la disponibilité des services…" state="loading" />
        ) : decision !== undefined && (!decision.visible || !decision.allowed) ? (
          <ContentState
            message={
              decision.clientMessage ??
              "Ce parcours est temporairement indisponible selon la configuration de votre compte."
            }
            state="empty"
          />
        ) : view === "Payer" ? (
          <QrPaymentScreen {...runtime} />
        ) : view === "Envoyer" ? (
          <MansaTransferScreen
            {...runtime}
            initialRecipientHandle={selectedRecipientHandle}
            reviewedTransfer={reviewedTransfer}
            onClearReviewedTransfer={() => {
              setReviewedTransfer(null);
            }}
            onOpenHistory={() => {
              setReviewedTransfer(null);
              setView("Transferts");
            }}
          />
        ) : view === "Demander" ? (
          <PaymentRequestScreen
            {...runtime}
            initialRecipientHandle={requestedRecipientHandle}
            recipientRequestKey={recipientRequestKey}
            sharedRequest={sharedRequest ?? null}
            notificationRequestReference={notificationRequestReference ?? null}
            {...(onClearNotificationRequest === undefined ? {} : { onClearNotificationRequest })}
            expenseRequestReference={expenseRequestReference ?? activityExpenseRequest ?? null}
            onConsumeExpenseRequest={consumeExpenseRequest}
            {...(expenseReturnThread !== null
              ? { onReturnToConversation: returnToExpenseConversation }
              : onReturnToExpenseActivity === undefined
                ? {}
                : {
                    onReturnToConversation: onReturnToExpenseActivity,
                    returnLabel: "Retour à l’activité",
                  })}
            {...(onConsumeSharedRequest === undefined ? {} : { onConsumeSharedRequest })}
          />
        ) : view === "Bénéficiaires" ? (
          <BeneficiariesScreen
            {...runtime}
            onSendToRecipient={(recipientHandle) => {
              setSelectedRecipientHandle(recipientHandle);
              setView("Envoyer");
            }}
          />
        ) : view === "Planifiés" ? (
          <ScheduledTransfersScreen {...runtime} />
        ) : view === "Dépenses" ? (
          <ExpenseShareScreen
            {...runtime}
            sourceEntry={expenseShareSource ?? null}
            {...(onClearExpenseShareSource === undefined
              ? {}
              : { onSourceShared: onClearExpenseShareSource })}
            initialGroupReference={expenseGroupReference}
            trackedExpenseReference={trackedExpenseReference}
            groupRequestKey={expenseGroupRequestKey}
            {...(expenseGroupReturnConversation === null
              ? {}
              : { onReturnFromGroupExpense: returnFromGroupExpense })}
          />
        ) : view === "Conversations" ? (
          <ConversationsScreen
            {...runtime}
            conversationToReopen={conversationToReopen}
            expenseToReopen={expenseToReopen}
            onConsumeExpenseToReopen={consumeExpenseToReopen}
            onConsumeConversationToReopen={consumeConversationToReopen}
            onManageExpense={(reference, conversationReference) => {
              onClearExpenseShareSource?.();
              setExpenseGroupReference(null);
              setTrackedExpenseReference(reference);
              setExpenseGroupReturnConversation(conversationReference);
              setView("Dépenses");
            }}
            onOpenExpenseRequest={(reference, conversationReference, expenseReference) => {
              setRequestedRecipientHandle(null);
              setExpenseRequestReference(reference);
              setExpenseReturnThread({ conversationReference, expenseReference });
              setView("Demander");
            }}
            onRequestFromRecipient={(recipientHandle) => {
              setExpenseReturnThread(null);
              setRequestedRecipientHandle(recipientHandle);
              setRecipientRequestKey((current) => current + 1);
              setView("Demander");
            }}
            onSendToRecipient={(recipientHandle) => {
              setSelectedRecipientHandle(recipientHandle);
              setView("Envoyer");
            }}
            onSplitExpenseGroup={(groupReference, conversationReference) => {
              onClearExpenseShareSource?.();
              setTrackedExpenseReference(null);
              setExpenseGroupReference(groupReference);
              setExpenseGroupReturnConversation(conversationReference);
              setExpenseGroupRequestKey((current) => current + 1);
              setView("Dépenses");
            }}
          />
        ) : view === "Paiements" ? (
          <PaymentHistoryScreen {...runtime} />
        ) : (
          <TransferHistoryScreen
            {...runtime}
            onReconfirmReviewedTransfer={(transfer) => {
              setReviewedTransfer(transfer);
              setView("Envoyer");
            }}
          />
        )}
      </ClientMotionFrame>
      {!quickSheetOpen ? null : (
        <TransferQuickSheet
          {...runtime}
          onClose={() => {
            setQuickSheetOpen(false);
          }}
          onSelect={(nextView) => {
            setQuickSheetOpen(false);
            setExpenseReturnThread(null);
            setExpenseRequestReference(null);
            setTrackedExpenseReference(null);
            setExpenseGroupReturnConversation(null);
            setExpenseGroupReference(null);
            setView(nextView);
          }}
          onSendToRecipient={(recipientHandle) => {
            setSelectedRecipientHandle(recipientHandle);
            setQuickSheetOpen(false);
            setView("Envoyer");
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: foundation.canvas, flex: 1 },
  switcherViewport: { flexGrow: 0 },
  switcher: {
    flexDirection: "row",
    gap: spacing.xs,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
  },
  option: {
    alignItems: "center",
    backgroundColor: foundation.surface,
    borderColor: foundation.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.xs,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  selected: {
    backgroundColor: foundation.raisedSurface,
    borderColor: transferTheme.ambientGlow,
  },
  text: { color: foundation.textSecondary, fontSize: typography.caption, fontWeight: "700" },
  selectedText: { color: foundation.textPrimary, fontWeight: "800" },
});
