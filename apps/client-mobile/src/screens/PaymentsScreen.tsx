import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { colors, spacing, typography } from "../theme/tokens";
import { PaymentHistoryScreen } from "./PaymentHistoryScreen";
import { MansaTransferScreen } from "./MansaTransferScreen";
import { PaymentRequestScreen } from "./PaymentRequestScreen";
import { BeneficiariesScreen } from "./BeneficiariesScreen";
import { QrPaymentScreen } from "./QrPaymentScreen";
import { TransferHistoryScreen } from "./TransferHistoryScreen";
import { ScheduledTransfersScreen } from "./ScheduledTransfersScreen";
import { ExpenseShareScreen } from "./ExpenseShareScreen";
import type { ClientTransfer } from "../api/transfers";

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
  ...runtime
}: ClientRuntime & { initialView?: PaymentView; mode: "payment" | "transfer" }) {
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

  useEffect(() => {
    setView(initialView);
  }, [initialView]);
  return (
    <View style={styles.container}>
      <View style={styles.switcher}>
        {views.map((item) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: view === item }}
            key={item}
            onPress={() => {
              setView(item);
            }}
            style={[styles.option, view === item && styles.selected]}
          >
            <Text style={[styles.text, view === item && styles.selectedText]}>{item}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.content}>
        {view === "Payer" ? (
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
          <ExpenseShareScreen {...runtime} />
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1 },
  switcher: { flexDirection: "row", gap: spacing.sm, padding: spacing.md },
  option: { flex: 1, padding: spacing.sm },
  selected: { borderBottomColor: colors.primary, borderBottomWidth: 2 },
  text: { color: colors.textMuted, fontSize: typography.body, textAlign: "center" },
  selectedText: { color: colors.primary, fontWeight: "800" },
});
