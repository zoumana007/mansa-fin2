import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { HomeScreen } from "../screens/HomeScreen";
import { PlaceholderScreen } from "../screens/PlaceholderScreen";
import { PaymentsScreen } from "../screens/PaymentsScreen";
import { NotificationsScreen } from "../screens/NotificationsScreen";
import { SessionScreen } from "../screens/SessionScreen";
import { KycScreen } from "../screens/KycScreen";
import type { ClientKycStatus } from "../api/profile";
import type { ClientProfile } from "../api/profile";
import { ProfileEditorScreen } from "../screens/ProfileEditorScreen";
import { SupportScreen } from "../screens/SupportScreen";
import { WalletHistoryScreen } from "../screens/WalletHistoryScreen";
import { MoreScreen } from "../screens/MoreScreen";
import type { ClientRuntime } from "../api/client-session";
import { colors, spacing, typography } from "../theme/tokens";

const tabs = ["Accueil", "Payer", "Transférer", "Cartes", "Plus"] as const;
type Tab = (typeof tabs)[number];
type ViewName =
  Tab | "Hub" | "Profil" | "Notifications" | "KYC" | "EditProfile" | "Support" | "WalletHistory";

export function MainNavigation(runtime: ClientRuntime & { onLogout: () => Promise<void> }) {
  const [active, setActive] = useState<ViewName>("Accueil");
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
              setActive("WalletHistory");
            }}
            onOpenPayments={(view) => {
              setActive(view === "Payer" ? "Payer" : "Transférer");
            }}
          />
        ) : active === "Payer" ? (
          <PaymentsScreen {...runtime} mode="payment" />
        ) : active === "Transférer" ? (
          <PaymentsScreen {...runtime} mode="transfer" />
        ) : active === "Plus" ? (
          <MoreScreen
            onOpenHub={() => {
              setActive("Hub");
            }}
            onOpenProfile={() => {
              setActive("Profil");
            }}
          />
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
              setActive("Support");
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
        ) : active === "Notifications" ? (
          <NotificationsScreen
            {...runtime}
            onBack={() => {
              setActive("Accueil");
            }}
          />
        ) : active === "Support" ? (
          <SupportScreen
            {...runtime}
            onBack={() => {
              setActive("Profil");
            }}
          />
        ) : active === "WalletHistory" ? (
          <WalletHistoryScreen
            {...runtime}
            onBack={() => {
              setActive("Accueil");
            }}
          />
        ) : (
          <PlaceholderScreen title={active} />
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
            style={styles.tab}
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
  tabText: { color: colors.textMuted, fontSize: typography.caption },
  active: { color: colors.primary, fontWeight: "800" },
});
