import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SharedRequestEntry } from "../api/payment-request-link";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
} from "react-native";
import { ClientModal } from "../components/ClientModal";
import { MotionPressable } from "@mansa/mobile-ui";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { ClientMotionFrame } from "../components/ClientMotionFrame";
import type { ClientRuntime } from "../api/client-session";
import { getClientCapabilities, type ClientCapabilityDecision } from "../api/capabilities";
import { CLIENT_CAPABILITY_KEYS } from "../api/capability-keys";
import { ContentState } from "../components/ContentState";
import { spacing, typography } from "../theme/tokens";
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
import { getPaymentConversations, type PaymentConversation } from "../api/payment-conversations";
import type { WalletHistoryEntry } from "../api/wallet";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { ConversationsScreen } from "./ConversationsScreen";

export type PaymentView =
  | "Aperçu"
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
const transferEarth = require("../../assets/transfer-earth-v1.jpg") as ImageSourcePropType;
const foundation = visual.foundations;
const paymentViews = ["Payer", "Paiements"] as const satisfies readonly PaymentView[];
const transferViews = [
  "Aperçu",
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
  Aperçu: "chevronLeft",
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
  initialTransferRecipient,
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
  initialTransferRecipient?: string | null;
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
  const defaultInitialView: PaymentView = mode === "payment" ? "Payer" : "Aperçu";
  const views: readonly PaymentView[] = mode === "payment" ? paymentViews : transferViews;
  const initialView =
    requestedInitialView !== undefined && views.includes(requestedInitialView)
      ? requestedInitialView
      : defaultInitialView;
  const [view, setView] = useState<PaymentView>(initialView);
  const [reviewedTransfer, setReviewedTransfer] = useState<ClientTransfer | null>(null);
  const [selectedRecipientHandle, setSelectedRecipientHandle] = useState<string | null>(
    initialTransferRecipient ?? null,
  );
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
  const [quickMode, setQuickMode] = useState<"Mobile Money" | "Banque" | "Carte" | "international">(
    "international",
  );
  const [qrOpen, setQrOpen] = useState(false);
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
    setSelectedRecipientHandle(initialTransferRecipient ?? null);
    setExpenseReturnThread(null);
    setExpenseRequestReference(null);
    setTrackedExpenseReference(null);
    setExpenseGroupReturnConversation(null);
    setExpenseGroupReference(null);
  }, [initialTransferRecipient, initialView, viewRequestKey]);

  useEffect(() => {
    if (
      mode === "transfer" &&
      quickSheetRequestKey !== undefined &&
      quickSheetRequestKey > consumedQuickSheetRequestKey.current
    ) {
      consumedQuickSheetRequestKey.current = quickSheetRequestKey;
      setQrOpen(true);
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
      {view === "Aperçu" ? null : (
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
      )}
      <ClientMotionFrame kind="detail" route={view}>
        {view === "Aperçu" ? (
          <TransfersOverview
            {...runtime}
            onNew={(mode) => {
              setQuickMode(mode);
              setQuickSheetOpen(true);
            }}
            onOpen={setView}
            onConversation={(reference) => {
              setConversationToReopen(reference);
              setView("Conversations");
            }}
          />
        ) : runtime.session !== null &&
          runtime.connectionState === "online" &&
          !capabilitiesLoaded ? (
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
          <QrPaymentScreen
            {...runtime}
            onRecipient={(handle) => {
              setSelectedRecipientHandle(handle);
              setReviewedTransfer(null);
              setView("Envoyer");
            }}
          />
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
      {qrOpen ? (
        <ClientModal visible presentationStyle="fullScreen" onRequestClose={() => setQrOpen(false)}>
          <QrPaymentScreen
            {...runtime}
            onClose={() => setQrOpen(false)}
            allowPay={
              capabilitiesLoaded &&
              decisions[CLIENT_CAPABILITY_KEYS.qrPayments]?.visible === true &&
              decisions[CLIENT_CAPABILITY_KEYS.qrPayments]?.allowed === true
            }
            onRecipient={(handle) => {
              setQrOpen(false);
              setSelectedRecipientHandle(handle);
              setReviewedTransfer(null);
              setView("Envoyer");
            }}
          />
        </ClientModal>
      ) : null}
      {!quickSheetOpen ? null : (
        <TransferQuickSheet
          {...runtime}
          initialMode={quickMode}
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

function TransfersOverview({
  session,
  connectionState,
  onNew,
  onOpen,
  onConversation,
}: ClientRuntime & {
  onNew: (mode: "Mobile Money" | "Banque" | "Carte" | "international") => void;
  onOpen: (view: PaymentView) => void;
  onConversation: (reference: string) => void;
}) {
  const [recent, setRecent] = useState<PaymentConversation[]>([]);
  const { width } = useWindowDimensions();
  const [measuredBanner, setBannerWidth] = useState(0);
  const bannerWidth = measuredBanner || Math.max(1, width - spacing.md * 2);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [dismissedInternational, setDismissedInternational] = useState(false);
  const bannerScroll = useRef<ScrollView>(null);
  useEffect(() => {
    let active = true;
    setRecent([]);
    if (session !== null && connectionState === "online")
      void getPaymentConversations(session)
        .then((items) => {
          if (active)
            setRecent(
              [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8),
            );
        })
        .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [session, connectionState]);
  return (
    <ScrollView contentContainerStyle={styles.overview} keyboardShouldPersistTaps="handled">
      <View style={[styles.group, styles.paymentRailCard]}>
        <Text accessibilityRole="header" style={styles.railTitle}>
          Nouveau paiement
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.paymentRail}
        >
          {(
            [
              ["Mansa", "transfer", "Envoyer"],
              ["Mobile Money", "services", "Mobile Money"],
              ["Banque", "finance", "Banque"],
              ["Carte", "cards", "Carte"],
              ["Groupe", "profile", "Dépenses"],
              ["Lien", "share", "Demander"],
            ] as const
          ).map(([label, icon, view]) => (
            <MotionPressable
              key={label}
              accessibilityRole="button"
              onPress={() =>
                view === "Mobile Money" || view === "Banque" || view === "Carte"
                  ? onNew(view)
                  : onOpen(view)
              }
              style={styles.shortcut}
            >
              <View style={styles.shortcutIcon}>
                <MansaIcon name={icon} color={foundation.textPrimary} size={24} />
              </View>
              <Text style={styles.shortcutText}>{label}</Text>
            </MotionPressable>
          ))}
        </ScrollView>
      </View>
      <View
        style={styles.bannerViewport}
        onLayout={(event) => setBannerWidth(event.nativeEvent.layout.width)}
      >
        {bannerWidth > 0 ? (
          <ScrollView
            ref={bannerScroll}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(event) =>
              setBannerIndex(Math.round(event.nativeEvent.contentOffset.x / bannerWidth))
            }
          >
            {!dismissedInternational ? (
              <View style={[styles.transferBanner, { width: bannerWidth }]}>
                <Image
                  accessible={false}
                  source={transferEarth}
                  style={[styles.bannerEarth, { width: bannerWidth, height: 126 }]}
                  resizeMode="stretch"
                />
                <MotionPressable
                  accessibilityRole="button"
                  onPress={() => onNew("international")}
                  style={styles.bannerBody}
                >
                  <Text style={styles.bannerTitle}>Vous envoyez à l’étranger ?</Text>
                  <Text style={styles.bannerCaption}>
                    Explorez les destinations et les moyens de paiement.
                  </Text>
                </MotionPressable>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel="Masquer la bannière internationale"
                  onPress={() => {
                    setDismissedInternational(true);
                    setBannerIndex(0);
                  }}
                  style={styles.bannerClose}
                >
                  <MansaIcon name="close" color={foundation.textPrimary} size={17} />
                </MotionPressable>
              </View>
            ) : null}
            <MotionPressable
              accessibilityRole="button"
              onPress={() => onOpen("Dépenses")}
              style={[styles.transferBanner, styles.shareBanner, { width: bannerWidth }]}
            >
              <View style={styles.bannerBody}>
                <Text style={styles.bannerTitle}>Partagez une dépense</Text>
                <Text style={styles.bannerCaption}>
                  Répartissez le montant et suivez les remboursements.
                </Text>
              </View>
              <View pointerEvents="none" accessibilityElementsHidden style={styles.shareArt}>
                <Svg width={76} height={72} viewBox="0 0 76 72">
                  <Circle cx={38} cy={36} r={32} fill="#222F43" />
                  <Rect
                    x={18}
                    y={14}
                    width={34}
                    height={41}
                    rx={8}
                    fill="#34445C"
                    stroke="#7186A2"
                    transform="rotate(-12 35 35)"
                  />
                  <Rect
                    x={29}
                    y={21}
                    width={32}
                    height={43}
                    rx={8}
                    fill="#1C2637"
                    stroke={transferTheme.accent}
                    transform="rotate(10 45 42)"
                  />
                  <Path
                    d="M37 33h14 M36 40h16 M36 47h10"
                    stroke={transferTheme.accent}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                </Svg>
              </View>
            </MotionPressable>
          </ScrollView>
        ) : null}
        {!dismissedInternational ? (
          <View style={styles.bannerDots}>
            {[0, 1].map((index) => (
              <MotionPressable
                key={index}
                accessibilityRole="button"
                accessibilityLabel={
                  index === 0 ? "Bannière internationale" : "Bannière dépenses partagées"
                }
                accessibilityState={{ selected: bannerIndex === index }}
                onPress={() => {
                  bannerScroll.current?.scrollTo({ x: index * bannerWidth });
                  setBannerIndex(index);
                }}
                style={styles.bannerDotButton}
              >
                <View style={[styles.bannerDot, bannerIndex === index && styles.bannerDotActive]} />
              </MotionPressable>
            ))}
          </View>
        ) : null}
      </View>
      <View style={styles.group}>
        {recent.map((item) => {
          const name =
            item.expenseGroup?.name ||
            item.participants[0]?.user.profile?.firstName ||
            "Conversation Mansa";
          const date = new Date(item.updatedAt);
          return (
            <MotionPressable
              key={item.publicReference}
              accessibilityRole="button"
              onPress={() => onConversation(item.publicReference)}
              style={styles.listRow}
            >
              <View style={styles.shortcutIcon}>
                <MansaIcon
                  name={item.kind === "GROUP" ? "profile" : "message"}
                  color={foundation.textPrimary}
                  size={21}
                />
              </View>
              <View style={styles.rowCopy}>
                <Text style={styles.groupTitle}>{name}</Text>
                <Text style={styles.text}>
                  {item.kind === "GROUP" ? "Groupe" : "Discussion privée"}
                </Text>
              </View>
              {Number.isFinite(date.getTime()) ? (
                <Text style={styles.text}>
                  {date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
                </Text>
              ) : null}
            </MotionPressable>
          );
        })}
        <MotionPressable
          accessibilityRole="button"
          onPress={() => onOpen("Conversations")}
          style={styles.listRow}
        >
          <Text style={[styles.groupTitle, styles.rowCopy]}>Toutes les discussions</Text>
          <MansaIcon name="chevronRight" color={foundation.textSecondary} size={18} />
        </MotionPressable>
        <MotionPressable
          accessibilityRole="button"
          onPress={() => onOpen("Bénéficiaires")}
          style={styles.listRow}
        >
          <Text style={[styles.groupTitle, styles.rowCopy]}>Tous les bénéficiaires</Text>
          <MansaIcon name="chevronRight" color={foundation.textSecondary} size={18} />
        </MotionPressable>
      </View>
      <Text accessibilityRole="header" style={styles.groupTitle}>
        Historique et outils
      </Text>
      <View style={styles.group}>
        {(
          [
            ["Transferts", "Historique des virements"],
            ["Payer", "Scanner un QR"],
          ] as const
        ).map(([view, label]) => (
          <MotionPressable
            key={view}
            accessibilityRole="button"
            onPress={() => onOpen(view)}
            style={styles.listRow}
          >
            <MansaIcon name={paymentViewIcons[view]} color={transferTheme.accent} size={20} />
            <Text style={[styles.groupTitle, styles.rowCopy]}>{label}</Text>
            <MansaIcon name="chevronRight" color={foundation.textSecondary} size={18} />
          </MotionPressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  overview: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  paymentRailCard: { paddingVertical: spacing.md },
  paymentRail: { gap: spacing.sm, paddingTop: spacing.sm },
  railTitle: { color: foundation.textSecondary, fontSize: typography.body, fontWeight: "700" },
  transferBanner: {
    backgroundColor: "#0D1729",
    borderColor: foundation.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 22,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    minHeight: 104,
  },
  bannerViewport: { alignSelf: "stretch" },
  bannerEarth: { position: "absolute", right: 0, bottom: 0 },
  shareBanner: { backgroundColor: foundation.surface },
  shareArt: { position: "absolute", right: spacing.sm, alignSelf: "center" },
  bannerBody: {
    flex: 1,
    padding: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: "27%",
    minHeight: 104,
    justifyContent: "center",
  },
  bannerCaption: { color: "#D4DEEC", fontSize: 13, lineHeight: 18 },
  bannerClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(12,18,26,0.65)",
    justifyContent: "center",
    alignItems: "center",
    position: "absolute",
    right: 7,
    top: 7,
  },
  bannerDots: { flexDirection: "row", justifyContent: "center" },
  bannerDotButton: { width: 36, height: 34, justifyContent: "center", alignItems: "center" },
  bannerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: foundation.raisedSurface },
  bannerDotActive: { backgroundColor: transferTheme.accent },
  bannerTitle: { color: foundation.textPrimary, fontSize: 19, fontWeight: "700", marginBottom: 4 },
  shortcut: { minWidth: 75, alignItems: "center", gap: spacing.xs, paddingVertical: spacing.xs },
  shortcutIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: foundation.raisedSurface,
  },
  shortcutText: {
    color: foundation.textPrimary,
    fontSize: typography.caption,
    textAlign: "center",
  },
  groupTitle: { color: foundation.textPrimary, fontSize: typography.body, fontWeight: "700" },
  group: { backgroundColor: foundation.surface, borderRadius: 18, paddingHorizontal: spacing.md },
  listRow: {
    flexDirection: "row",
    minHeight: 54,
    paddingVertical: spacing.xs,
    alignItems: "center",
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: foundation.border,
  },
  rowCopy: { flex: 1 },
  container: { backgroundColor: foundation.canvas, flex: 1 },
  switcherViewport: {
    borderBottomColor: foundation.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexGrow: 0,
  },
  switcher: {
    flexDirection: "row",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
  },
  option: {
    alignItems: "center",
    borderBottomColor: "transparent",
    borderBottomWidth: 2,
    flexDirection: "row",
    gap: spacing.xs,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  selected: {
    borderBottomColor: transferTheme.accent,
  },
  text: { color: foundation.textSecondary, fontSize: typography.caption, fontWeight: "700" },
  selectedText: { color: foundation.textPrimary, fontWeight: "800" },
});
