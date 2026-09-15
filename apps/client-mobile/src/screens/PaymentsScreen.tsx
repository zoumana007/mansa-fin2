import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { getClientCapabilities, type ClientCapabilityDecision } from "../api/capabilities";
import { CLIENT_CAPABILITY_KEYS } from "../api/capability-keys";
import { ContentState } from "../components/ContentState";
import { colors, spacing, typography } from "../theme/tokens";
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

export type PaymentView =
  | "Payer"
  | "Envoyer"
  | "Demander"
  | "Bénéficiaires"
  | "Planifiés"
  | "Dépenses"
  | "Paiements"
  | "Transferts";

export function PaymentsScreen({
  initialView: requestedInitialView,
  mode,
  expenseShareSource,
  onClearExpenseShareSource,
  ...runtime
}: ClientRuntime & {
  initialView?: PaymentView;
  mode: "payment" | "transfer";
  expenseShareSource?: WalletHistoryEntry | null;
  onClearExpenseShareSource?: () => void;
}) {
  const defaultInitialView: PaymentView = mode === "payment" ? "Payer" : "Envoyer";
  const views: PaymentView[] =
    mode === "payment"
      ? ["Payer", "Paiements"]
      : ["Payer", "Envoyer", "Demander", "Bénéficiaires", "Planifiés", "Dépenses", "Transferts"];
  const initialView =
    requestedInitialView !== undefined && views.includes(requestedInitialView)
      ? requestedInitialView
      : defaultInitialView;
  const [view, setView] = useState<PaymentView>(initialView);
  const [reviewedTransfer, setReviewedTransfer] = useState<ClientTransfer | null>(null);
  const [selectedRecipientHandle, setSelectedRecipientHandle] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<Record<string, ClientCapabilityDecision>>({});
  const [capabilitiesLoaded, setCapabilitiesLoaded] = useState(false);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const capabilityKeys = useMemo(() => mode === "payment"
    ? [CLIENT_CAPABILITY_KEYS.payments, CLIENT_CAPABILITY_KEYS.qrPayments]
    : [
        CLIENT_CAPABILITY_KEYS.transfers,
        CLIENT_CAPABILITY_KEYS.paymentRequests,
        CLIENT_CAPABILITY_KEYS.beneficiaries,
        CLIENT_CAPABILITY_KEYS.scheduledTransfers,
        CLIENT_CAPABILITY_KEYS.expenseSharing,
        CLIENT_CAPABILITY_KEYS.qrPayments,
      ], [mode]);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);
  useEffect(() => {
    const session = runtime.session;
    if (session === null || runtime.connectionState !== "online") return;
    let cancelled = false;
    setCapabilitiesLoaded(false);
    void getClientCapabilities(session, capabilityKeys)
      .then((entries) => { if (!cancelled) { setDecisions(entries); setCapabilitiesLoaded(true); } })
      .catch(() => { if (!cancelled) { setDecisions({}); setCapabilitiesLoaded(true); } });
    return () => { cancelled = true; };
  }, [capabilityKeys, runtime.connectionState, runtime.session]);
  const capabilityKey = view === "Payer"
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
      {mode === "transfer" ? <View style={styles.quickActions}><Pressable accessibilityLabel="Ouvre les virements planifiés" onPress={() => { setView("Planifiés"); }} style={styles.quickAction}><Text style={styles.quickActionText}>◷</Text></Pressable><Pressable accessibilityLabel="Ouvre un nouveau paiement" onPress={() => { setQuickSheetOpen(true); }} style={styles.quickAction}><Text style={styles.quickActionText}>+</Text></Pressable></View> : null}
      <ScrollView
        accessibilityRole="tablist"
        contentContainerStyle={styles.switcher}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        {views.map((item) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: view === item }}
            key={item}
            onPress={() => {
              if (item !== "Dépenses") onClearExpenseShareSource?.();
              setView(item);
            }}
            style={[styles.option, view === item && styles.selected]}
          >
            <Text style={[styles.text, view === item && styles.selectedText]}>{item}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.content}>
        {runtime.session !== null && runtime.connectionState === "online" && !capabilitiesLoaded ? (
          <ContentState message="Vérification de la disponibilité des services…" state="loading" />
        ) : decision !== undefined && (!decision.visible || !decision.allowed) ? (
          <ContentState message="Ce parcours est temporairement indisponible selon la configuration de votre compte." state="empty" />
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
          />
        ) : view === "Demander" ? (
          <PaymentRequestScreen {...runtime} />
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
      </View>
      {!quickSheetOpen ? null : <TransferQuickSheet {...runtime} onClose={() => { setQuickSheetOpen(false); }} onSelect={(nextView) => { setQuickSheetOpen(false); setView(nextView); }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  quickActions: { alignItems: "center", flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end", paddingHorizontal: spacing.md, paddingTop: spacing.md },
  quickAction: { alignItems: "center", backgroundColor: colors.surfaceGlass, borderColor: colors.border, borderRadius: 22, borderWidth: 1, height: 44, justifyContent: "center", width: 44 },
  quickActionText: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  content: { flex: 1 },
  switcher: { flexDirection: "row", gap: spacing.sm, padding: spacing.md },
  option: { borderRadius: 18, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  selected: { backgroundColor: colors.surfaceRaised, borderColor: colors.primary, borderWidth: 1 },
  text: { color: colors.textMuted, fontSize: typography.body, textAlign: "center" },
  selectedText: { color: colors.primary, fontWeight: "800" },
});
