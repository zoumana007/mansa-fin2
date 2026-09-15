import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";

import { colors, radius, spacing, typography } from "../theme/tokens";

const spaces = ["Accueil", "Virements", "Finances", "Crédit", "Mansa+", "Services"] as const;
type PreviewSpace = (typeof spaces)[number];

const descriptions: Record<PreviewSpace, { title: string; body: string; action: string }> = {
  Accueil: { title: "Bonjour, Aminata", body: "Solde disponible · 245 000 XOF", action: "Payer · Envoyer · Demander" },
  Virements: { title: "Payer et transférer", body: "QR, transferts Mansa, demandes et bénéficiaires vérifiés.", action: "Tous les montants restent fictifs" },
  Finances: { title: "Mes finances", body: "Budgets, activité, objectifs et coffres d’épargne.", action: "Coffre Urgence · 85 000 XOF" },
  Crédit: { title: "Crédit", body: "Les offres réelles dépendent de l’éligibilité et des partenaires.", action: "Aucune offre simulée" },
  "Mansa+": { title: "Mansa+", body: "Espace configurable par l’administration selon votre pays.", action: "Disponibilité contrôlée" },
  Services: { title: "Services", body: "Services Mansa disponibles selon votre contexte et vos droits.", action: "Disponibilité contrôlée" },
};

export function ClientPreviewScreen() {
  const [active, setActive] = useState<PreviewSpace>("Accueil");
  const current = descriptions[active];
  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <GlassPanel>
          <Text accessibilityRole="header" style={styles.preview}>APERÇU LOCAL</Text>
          <Text style={styles.notice}>Données fictives · aucune opération n’est possible.</Text>
        </GlassPanel>
        <Text accessibilityRole="header" style={styles.title}>{current.title}</Text>
        <View style={styles.card}>
          <Text style={styles.body}>{current.body}</Text>
          <Text style={styles.action}>{current.action}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.section}>Ce que cet espace montre</Text>
          <Text style={styles.body}>Le design, les états, la navigation et la hiérarchie des informations. Les données, paiements et décisions financières restent exclusivement côté serveur en mode réel.</Text>
        </View>
      </ScrollView>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {spaces.map((space) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: active === space }}
            key={space}
            onPress={() => { setActive(space); }}
            style={[styles.tab, active === space && styles.tabActive]}
          >
            <Text style={[styles.tabText, active === space && styles.tabTextActive]}>{space}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: colors.background, flex: 1 },
  content: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  preview: { color: colors.accent, fontSize: typography.caption, fontWeight: "800" },
  notice: { color: colors.textMuted, fontSize: typography.caption, marginTop: spacing.xs },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg, borderWidth: 1, gap: spacing.sm, padding: spacing.lg },
  section: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  action: { color: colors.primary, fontSize: typography.body, fontWeight: "800" },
  tabs: { backgroundColor: colors.surfaceGlass, borderTopColor: colors.border, borderTopWidth: 1, flexDirection: "row", minHeight: 64, padding: spacing.xs },
  tab: { alignItems: "center", flex: 1, justifyContent: "center", paddingHorizontal: spacing.xs },
  tabActive: { backgroundColor: colors.surfaceRaised, borderRadius: radius.md },
  tabText: { color: colors.textMuted, fontSize: 11, textAlign: "center" },
  tabTextActive: { color: colors.primary, fontWeight: "800" },
});
