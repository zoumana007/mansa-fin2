import { colors, spacing, typography } from "@mansa/mobile-ui";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AgentDashboardScreen } from "../screens/AgentDashboardScreen";
import { AgentPlaceholderScreen } from "../screens/AgentPlaceholderScreen";
import type { AgentRuntime } from "../api/agent-session";
import { availableProSpaces } from "../api/agent-session";
import { ProMerchantDashboardScreen } from "../screens/ProMerchantDashboardScreen";
import { ProMerchantActivityScreen } from "../screens/ProMerchantActivityScreen";
import { ProMerchantCatalogScreen } from "../screens/ProMerchantCatalogScreen";
import { ProMerchantSalesScreen } from "../screens/ProMerchantSalesScreen";
const agentTabs = ["Accueil", "Dépôt", "Retrait", "Caisse", "Activité"] as const;
const merchantTabs = ["Accueil", "Ventes", "Catalogue", "Activité", "Plus"] as const;
type Tab = (typeof agentTabs)[number] | (typeof merchantTabs)[number];
export function AgentNavigation(runtime: AgentRuntime & { onLogout: () => Promise<void> }) {
  const spaces = availableProSpaces(runtime.session);
  const [space, setSpace] = useState<"MERCHANT" | "AGENT">(spaces[0] ?? "MERCHANT");
  const activeSpace = spaces.includes(space) ? space : (spaces[0] ?? "MERCHANT");
  const [active, setActive] = useState<Tab>("Accueil");
  const tabs = activeSpace === "AGENT" ? agentTabs : merchantTabs;
  return (
    <View style={styles.container}>
      {spaces.length < 2 ? null : (
        <View style={styles.spaces}>
          {spaces.map((item) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: activeSpace === item }}
              key={item}
              onPress={() => {
                setSpace(item);
                setActive("Accueil");
              }}
              style={[styles.space, activeSpace === item && styles.selectedSpace]}
            >
              <Text style={styles.tabText}>
                {item === "AGENT" ? "Espace Agent" : "Espace Commerce"}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.content}>
        {active === "Accueil" ? (
          activeSpace === "AGENT" ? (
            <AgentDashboardScreen {...runtime} />
          ) : runtime.session.merchant === undefined ? null : (
            <ProMerchantDashboardScreen {...runtime} onLogout={runtime.onLogout} />
          )
        ) : active === "Ventes" && activeSpace === "MERCHANT" ? (
          <ProMerchantSalesScreen
            connectionState={runtime.connectionState}
            session={runtime.session}
          />
        ) : active === "Activité" && activeSpace === "MERCHANT" ? (
          <ProMerchantActivityScreen
            connectionState={runtime.connectionState}
            session={runtime.session}
          />
        ) : active === "Catalogue" && activeSpace === "MERCHANT" ? (
          <ProMerchantCatalogScreen
            connectionState={runtime.connectionState}
            session={runtime.session}
          />
        ) : (
          <AgentPlaceholderScreen title={active} />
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
  tabs: { borderTopColor: colors.border, borderTopWidth: 1, flexDirection: "row", minHeight: 64 },
  tab: { alignItems: "center", flex: 1, justifyContent: "center", paddingHorizontal: spacing.xs },
  tabText: { color: colors.textMuted, fontSize: typography.caption },
  active: { color: colors.primary, fontWeight: "800" },
  spaces: { flexDirection: "row", gap: spacing.sm, padding: spacing.sm },
  space: {
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selectedSpace: { backgroundColor: colors.surface, borderColor: colors.primary },
});
