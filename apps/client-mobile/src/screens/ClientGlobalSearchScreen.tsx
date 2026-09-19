import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import { ActionButton } from "../components/ActionButton";
import {
  clientSpaceThemes,
  colors,
  radius,
  spacing,
  typography,
  type ClientSpaceVisualKey,
} from "../theme/tokens";

export type ClientSearchDestination =
  | "Accueil"
  | "Virements"
  | "Finances"
  | "Mansa+"
  | "Services"
  | "Activity"
  | "Profil"
  | "Notifications"
  | "Support"
  | "Marchés"
  | "CashNetwork";

const destinations: { destination: ClientSearchDestination; label: string; description: string }[] =
  [
    {
      destination: "Accueil",
      label: "Accueil",
      description: "Solde, raccourcis et activité récente",
    },
    {
      destination: "Virements",
      label: "Virements",
      description: "Envoyer, demander, planifier et payer",
    },
    {
      destination: "Finances",
      label: "Finances",
      description: "Wallet, budgets, coffres, crédit, projets et analyse",
    },
    {
      destination: "CashNetwork",
      label: "Cash Network",
      description: "Agents actifs, dépôts, retraits et frais Cash",
    },
    {
      destination: "Mansa+",
      label: "Mansa+",
      description: "Points, avantages et expériences disponibles",
    },
    {
      destination: "Services",
      label: "Services",
      description: "Services activés pour votre compte et votre pays",
    },
    {
      destination: "Activity",
      label: "Activité",
      description: "Historique complet et détails des opérations",
    },
    {
      destination: "Profil",
      label: "Profil et sécurité",
      description: "Identité Mansa, KYC, appareils et sessions",
    },
    {
      destination: "Notifications",
      label: "Notifications",
      description: "Alertes et informations de votre compte",
    },
    { destination: "Support", label: "Support", description: "Aide et demandes adressées à Mansa" },
    {
      destination: "Marchés",
      label: "Marchés",
      description: "Accès aux marchés quand une source vérifiée est disponible",
    },
  ];

function normalize(value: string) {
  return value.trim().toLocaleLowerCase("fr-FR");
}

export function ClientGlobalSearchScreen({
  onBack,
  onNavigate,
  space,
}: {
  onBack: () => void;
  onNavigate: (destination: ClientSearchDestination) => void;
  space: ClientSpaceVisualKey;
}) {
  const [query, setQuery] = useState("");
  const theme = clientSpaceThemes[space];
  const results = useMemo(() => {
    const normalized = normalize(query);
    if (normalized.length === 0) return destinations;
    return destinations.filter((item) =>
      normalize(`${item.label} ${item.description}`).includes(normalized),
    );
  }, [query]);

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <ActionButton
          accessibilityHint="Retourne à l’espace précédent"
          onPress={onBack}
          variant="secondary"
        >
          Retour
        </ActionButton>
        <Text accessibilityRole="header" style={styles.title}>
          Recherche Mansa
        </Text>
      </View>
      <TextInput
        accessibilityLabel="Rechercher dans Mansa"
        autoFocus
        onChangeText={setQuery}
        placeholder="Rechercher un espace ou une fonction"
        placeholderTextColor={colors.textMuted}
        returnKeyType="search"
        style={styles.input}
        value={query}
      />
      <Text style={styles.caption}>
        Cette version recherche les destinations réellement raccordées dans l’application. Les
        contacts, marchands et services distants seront ajoutés quand leurs sources réelles seront
        branchées.
      </Text>
      {results.length === 0 ? (
        <GlassPanel accentColor={theme.accent}>
          <Text style={styles.body}>Aucun résultat disponible pour cette recherche.</Text>
        </GlassPanel>
      ) : (
        results.map((item) => (
          <MotionPressable
            accessibilityLabel={item.label}
            accessibilityHint={item.description}
            key={item.destination}
            onPress={() => {
              onNavigate(item.destination);
            }}
            style={[styles.result, { borderColor: theme.accent }]}
          >
            <Text style={styles.resultTitle}>{item.label}</Text>
            <Text style={styles.body}>{item.description}</Text>
          </MotionPressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.md, padding: spacing.lg },
  header: { gap: spacing.sm },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    color: colors.text,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
  },
  caption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  result: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.lg,
  },
  resultTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
});
