import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { HomeScreen } from "../screens/HomeScreen";
import { PaymentsScreen } from "../screens/PaymentsScreen";
import type { PaymentView } from "../screens/PaymentsScreen";
import { NotificationsScreen } from "../screens/NotificationsScreen";
import { SessionScreen } from "../screens/SessionScreen";
import { KycScreen } from "../screens/KycScreen";
import type { ClientKycStatus } from "../api/profile";
import type { ClientProfile } from "../api/profile";
import { ProfileEditorScreen } from "../screens/ProfileEditorScreen";
import { SupportScreen } from "../screens/SupportScreen";
import { FinanceScreen } from "../screens/FinanceScreen";
import { ActivityScreen } from "../screens/ActivityScreen";
import { ContactVerificationScreen } from "../screens/ContactVerificationScreen";
import { ConfiguredSpaceScreen } from "../screens/ConfiguredSpaceScreen";
import { CLIENT_CAPABILITY_KEYS } from "../api/capability-keys";
import type { ClientRuntime } from "../api/client-session";
import type { WalletHistoryEntry } from "../api/wallet";
import type { TransactionSupportDraft } from "../utils/transaction-support";
import { colors, spacing, typography } from "../theme/tokens";

const tabs = ["Accueil", "Virements", "Finances", "Mansa+", "Services"] as const;
type Tab = (typeof tabs)[number];
type ViewName = Tab | "Profil" | "Notifications" | "KYC" | "EditProfile" | "Support" | "Activity" | "ContactVerification";

export function MainNavigation(runtime: ClientRuntime & { onLogout: () => Promise<void> }) {
  const [active, setActive] = useState<ViewName>("Accueil");
  const [activityEntryId, setActivityEntryId] = useState<string | null>(null);
  const [supportDraft, setSupportDraft] = useState<TransactionSupportDraft | null>(null);
  const [supportReturnTo, setSupportReturnTo] = useState<"Activity" | "Profil">("Profil");
  const [transferView, setTransferView] = useState<PaymentView>("Envoyer");
  const [expenseShareSource, setExpenseShareSource] = useState<WalletHistoryEntry | null>(null);
  const [kycStatus, setKycStatus] = useState<ClientKycStatus | null>(null);
  const [clientProfile, setClientProfile] = useState<ClientProfile | null>(null);
  return (
    <View style={styles.container}>
      <View style={styles.content}>
        {active === "Accueil" ? (
          <HomeScreen
            {...runtime}
            onOpenNotifications={() => {
              setActive("Notifications");
            }}
            onOpenHistory={() => {
              setActive("Finances");
            }}
            onOpenActivity={(entryId) => {
              setActivityEntryId(entryId ?? null);
              setActive("Activity");
            }}
            onOpenPayment={() => {
              setTransferView("Payer");
              setActive("Virements");
            }}
            onOpenTransfer={() => {
              setTransferView("Envoyer");
              setActive("Virements");
            }}
            onOpenRequest={() => {
              setTransferView("Demander");
              setActive("Virements");
            }}
            onOpenProfile={() => {
              setActive("Profil");
            }}
          />
        ) : active === "Virements" ? (
          <PaymentsScreen
            onClearExpenseShareSource={() => {
              setExpenseShareSource(null);
            }}
            expenseShareSource={expenseShareSource}
            initialView={transferView}
            {...runtime}
            mode="transfer"
          />
        ) : active === "Finances" ? (
          <FinanceScreen {...runtime} />
        ) : active === "Activity" ? (
          <ActivityScreen
            {...runtime}
            initialEntryId={activityEntryId}
            onBack={() => {
              setActivityEntryId(null);
              setActive("Accueil");
            }}
            onOpenSupport={(draft) => {
              setSupportDraft(draft);
              setSupportReturnTo("Activity");
              setActive("Support");
            }}
            onSplitExpense={(entry) => {
              setExpenseShareSource(entry);
              setTransferView("Dépenses");
              setActive("Virements");
            }}
          />
        ) : active === "Mansa+" ? (
          <ConfiguredSpaceScreen {...runtime} capabilityKey={CLIENT_CAPABILITY_KEYS.mansaPlus} title="Mansa+" />
        ) : active === "Services" ? (
          <ConfiguredSpaceScreen {...runtime} capabilityKey={CLIENT_CAPABILITY_KEYS.services} title="Services" />
        ) : active === "Profil" ? (
          <SessionScreen
            {...runtime}
            onOpenKyc={(status) => {
              setKycStatus(status);
              setActive("KYC");
            }}
            onOpenProfile={(profile) => {
              setClientProfile(profile);
              setActive("EditProfile");
            }}
            onOpenSupport={() => {
              setSupportDraft(null);
              setSupportReturnTo("Profil");
              setActive("Support");
            }}
            onOpenContactVerification={() => {
              setActive("ContactVerification");
            }}
          />
        ) : active === "EditProfile" ? (
          <ProfileEditorScreen
            {...runtime}
            initialProfile={clientProfile}
            onBack={() => {
              setActive("Profil");
            }}
            onSaved={setClientProfile}
          />
        ) : active === "KYC" ? (
          <KycScreen
            {...runtime}
            initialStatus={kycStatus}
            onBack={() => {
              setActive("Profil");
            }}
            onStatusChanged={setKycStatus}
          />
        ) : active === "ContactVerification" ? (
          <ContactVerificationScreen {...runtime} />
        ) : active === "Notifications" ? (
          <NotificationsScreen
            {...runtime}
            onBack={() => {
              setActive("Accueil");
            }}
          />
        ) : (
          <SupportScreen
            {...runtime}
            backLabel={supportReturnTo === "Activity" ? "Retour à l’activité" : "Retour au profil"}
            {...(supportDraft === null ? {} : { initialDraft: supportDraft })}
            onBack={() => {
              setSupportDraft(null);
              setActive(supportReturnTo);
            }}
          />
        )}
      </View>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {tabs.map((tab) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: active === tab }}
            key={tab}
            onPress={() => {
              setActive(tab);
            }}
            style={[styles.tab, active === tab && styles.tabActive]}
          >
            <Text style={[styles.tabText, active === tab && styles.active]}>{tab}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: colors.background, flex: 1 },
  content: { flex: 1 },
  tabs: {
    backgroundColor: colors.surfaceGlass,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    elevation: 8,
    flexDirection: "row",
    minHeight: 64,
    shadowColor: "#000000",
    shadowOffset: { height: -8, width: 0 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
  },
  tab: { alignItems: "center", flex: 1, justifyContent: "center", paddingHorizontal: spacing.xs },
  tabActive: { backgroundColor: colors.surfaceRaised, borderRadius: 18, margin: spacing.xs },
  tabText: { color: colors.textMuted, fontSize: typography.caption },
  active: { color: colors.primary, fontWeight: "800" },
});
