import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassActionButton, GlassPanel, MotionPressable } from "@mansa/mobile-ui";

import type { MansaPlusDestination } from "../api/mansa-plus";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

interface Journey {
  title: string;
  eyebrow: string;
  icon: MansaIconName;
  description: string;
  tabs: readonly string[];
  stages: readonly string[];
  providerNote: string;
}

interface JourneyCriterion {
  label: string;
  options: readonly string[];
}

const criteriaByDestination: Partial<Record<MansaPlusDestination, readonly JourneyCriterion[]>> = {
  TRAVEL: [
    {
      label: "Destination",
      options: ["Choisir une destination", "Afrique", "Europe", "Autre région"],
    },
    { label: "Dates", options: ["Dates flexibles", "Ce mois-ci", "Prochains mois"] },
    { label: "Voyageurs", options: ["1 voyageur", "2 voyageurs", "Groupe"] },
  ],
  FLIGHTS: [
    { label: "Trajet", options: ["Aller-retour", "Aller simple", "Multi-destinations"] },
    { label: "Dates", options: ["Choisir des dates", "Dates flexibles"] },
    { label: "Voyageurs", options: ["1 voyageur", "2 voyageurs", "Famille"] },
  ],
  ESIM: [
    { label: "Destination", options: ["Pays", "Région", "Mondial"] },
    { label: "Volume", options: ["Données légères", "Données régulières", "Données intensives"] },
    { label: "Durée", options: ["Courte durée", "Une semaine", "Long séjour"] },
  ],
  LOUNGES: [
    { label: "Aéroport", options: ["Choisir un aéroport", "Départ", "Correspondance"] },
    { label: "Terminal", options: ["Terminal à confirmer", "Terminal connu"] },
    { label: "Voyageurs", options: ["Moi uniquement", "Avec invités"] },
  ],
  FAST_TRACK: [
    { label: "Aéroport", options: ["Choisir un aéroport", "Départ", "Arrivée"] },
    { label: "Parcours", options: ["Départ", "Arrivée", "Transit"] },
    { label: "Voyageurs", options: ["1 voyageur", "Plusieurs voyageurs"] },
  ],
  EVENTS: [
    { label: "Catégorie", options: ["Musique", "Sport", "Culture"] },
    { label: "Lieu", options: ["Près de moi", "Une ville", "À l’international"] },
    { label: "Date", options: ["Cette semaine", "Ce mois-ci", "Plus tard"] },
  ],
  EXPERIENCES: [
    { label: "Destination", options: ["Près de moi", "Une ville", "À l’international"] },
    { label: "Catégorie", options: ["Culture", "Gastronomie", "Loisirs"] },
    { label: "Date", options: ["Aujourd’hui", "Cette semaine", "Plus tard"] },
  ],
  TRAVEL_INSURANCE: [
    { label: "Voyageurs", options: ["Moi", "Couple", "Famille"] },
    { label: "Durée", options: ["Court séjour", "Une à deux semaines", "Long séjour"] },
    { label: "Destination", options: ["Zone de voyage", "Plusieurs destinations"] },
  ],
  GIFT_CARDS: [
    { label: "Catégorie", options: ["Shopping", "Restaurants", "Divertissement"] },
    { label: "Valeur", options: ["À choisir", "Petite valeur", "Valeur élevée"] },
  ],
  PARTNERS: [
    { label: "Catégorie", options: ["Voyage", "Shopping", "Services"] },
    { label: "Préférences", options: ["Pour vous", "Nouveautés", "À proximité"] },
  ],
};

const journeys: Partial<Record<MansaPlusDestination, Journey>> = {
  POINTS: {
    title: "Mansa Points",
    eyebrow: "FIDÉLITÉ",
    icon: "sparkle",
    description:
      "Vos points, avantages et règles de gain sont toujours séparés du solde de votre wallet.",
    tabs: ["Découvrir", "Historique", "Avantages"],
    stages: ["Solde et points en attente", "Gagner et utiliser", "Expiration et conditions"],
    providerNote:
      "Les avantages s’afficheront dès qu’ils auront été publiés et que votre compte sera éligible.",
  },
  TRAVEL: {
    title: "Voyages & séjours",
    eyebrow: "MANSA+",
    icon: "globe",
    description:
      "Préparez un séjour : destination, dates, voyageurs, recherche, conditions et réservations.",
    tabs: ["Découvrir", "Réservations"],
    stages: [
      "Destination, dates et voyageurs",
      "Résultats et filtres",
      "Réservation, voucher et assistance",
    ],
    providerNote:
      "Les disponibilités, prix et réservations apparaîtront après activation d’un fournisseur autorisé.",
  },
  FLIGHTS: {
    title: "Vols",
    eyebrow: "MANSA+",
    icon: "globe",
    description:
      "Recherchez par trajet, date et voyageurs ; comparez les conditions avant une réservation confirmée.",
    tabs: ["Rechercher", "Réservations"],
    stages: ["Trajet et dates", "Vols, bagages et conditions", "Paiement, billet et assistance"],
    providerNote:
      "Aucun vol, prix ou disponibilité n’est affiché tant qu’une source vérifiée n’est pas active.",
  },
  ESIM: {
    title: "eSIM",
    eyebrow: "CONNECTIVITÉ",
    icon: "cards",
    description:
      "Choisissez un pays ou une région, vérifiez la compatibilité puis suivez votre activation et votre consommation.",
    tabs: ["Découvrir", "Mes eSIM"],
    stages: [
      "Pays, volume et durée",
      "Compatibilité de l’appareil",
      "Activation, recharge et assistance",
    ],
    providerNote:
      "Les forfaits et QR d’activation ne sont fournis que par un opérateur intégré et vérifié.",
  },
  GIFT_CARDS: {
    title: "Cartes cadeaux",
    eyebrow: "MANSA+",
    icon: "cards",
    description:
      "Parcourez un catalogue, choisissez une valeur et retrouvez vos vouchers de façon sécurisée.",
    tabs: ["Découvrir", "Vos cartes"],
    stages: [
      "Catalogue et catégories",
      "Valeur, conditions et paiement",
      "Voucher, historique et aide",
    ],
    providerNote:
      "Les marques, montants et codes ne sont affichés qu’après publication d’un catalogue partenaire.",
  },
  LOUNGES: {
    title: "Lounges",
    eyebrow: "VOYAGE",
    icon: "services",
    description:
      "Trouvez les salons accessibles selon votre aéroport, terminal, date et conditions d’entrée.",
    tabs: ["Découvrir", "Mes accès"],
    stages: [
      "Aéroport, terminal et date",
      "Conditions, invités et prix",
      "Accès, QR/pass et historique",
    ],
    providerNote:
      "Les accès ne peuvent être proposés que lorsque les disponibilités du fournisseur sont vérifiées.",
  },
  FAST_TRACK: {
    title: "Fast Track",
    eyebrow: "VOYAGE",
    icon: "ticket",
    description:
      "Préparez un passage prioritaire avec les créneaux, voyageurs et restrictions applicables.",
    tabs: ["Découvrir", "Réservations"],
    stages: ["Aéroport et trajet", "Créneau et voyageurs", "Voucher, restrictions et assistance"],
    providerNote:
      "Les créneaux et réservations restent indisponibles jusqu’au raccordement d’un partenaire autorisé.",
  },
  EVENTS: {
    title: "Événements & billets",
    eyebrow: "MANSA+",
    icon: "ticket",
    description:
      "Découvrez des événements, consultez les conditions puis retrouvez vos billets et vouchers.",
    tabs: ["Découvrir", "Mes billets"],
    stages: [
      "Découverte et catégories",
      "Détails, disponibilités et conditions",
      "Billet, historique et assistance",
    ],
    providerNote:
      "Aucun événement ni billet n’est inventé : le catalogue dépend d’une publication partenaire vérifiée.",
  },
  TRAVEL_INSURANCE: {
    title: "Assurance voyage",
    eyebrow: "PROTECTION",
    icon: "shield",
    description:
      "Comparez les garanties autorisées et retrouvez vos documents, déclarations et aide selon votre contrat.",
    tabs: ["Découvrir", "Mes couvertures"],
    stages: ["Voyageurs et dates", "Garanties et exclusions", "Contrat, sinistre et assistance"],
    providerNote:
      "Aucune couverture n’est affichée ou souscrite sans assureur, territoire et conditions validés.",
  },
  EXPERIENCES: {
    title: "Expériences",
    eyebrow: "MANSA+",
    icon: "sparkle",
    description:
      "Découvrez des activités selon vos envies, une destination et une date, puis retrouvez vos réservations.",
    tabs: ["Découvrir", "Réservations"],
    stages: [
      "Destination et catégories",
      "Disponibilité et détails",
      "Réservation, voucher et historique",
    ],
    providerNote:
      "Les expériences ne seront proposées qu’après publication et contrôle de leur source partenaire.",
  },
  PARTNERS: {
    title: "Partenaires",
    eyebrow: "MANSA+",
    icon: "profile",
    description:
      "Retrouvez les partenaires, leurs avantages, leurs conditions et les offres auxquelles vous êtes éligible.",
    tabs: ["Découvrir", "Avantages"],
    stages: ["Marques et catégories", "Éligibilité et conditions", "Avantage, suivi et assistance"],
    providerNote:
      "Les marques et avantages ne s’affichent qu’après validation, publication et ciblage côté Mansa Control.",
  },
};

export function isMansaPlusJourney(destination: MansaPlusDestination): boolean {
  return journeys[destination] !== undefined;
}

export function MansaPlusJourneyScreen({
  destination,
  onBack,
}: {
  destination: MansaPlusDestination;
  onBack: () => void;
}) {
  const journey = journeys[destination];
  const [selectedTab, setSelectedTab] = useState(0);
  const [criteria, setCriteria] = useState<Record<string, string>>({});
  if (journey === undefined) return null;
  const activeTab = journey.tabs[selectedTab] ?? "Découvrir";
  const personalTab = selectedTab > 0;
  const personalTitle = activeTab === "Avantages" ? "Vos avantages" : activeTab;
  const personalDescription =
    activeTab === "Avantages"
      ? "Les avantages auxquels votre compte est réellement éligible apparaîtront ici après publication et vérification."
      : `Vos ${activeTab.toLocaleLowerCase("fr-FR")} confirmés apparaîtront ici. Aucun élément n’est créé localement.`;
  const journeyCriteria = criteriaByDestination[destination] ?? [];
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.topBar}>
        <GlassActionButton
          accessibilityLabel="Retour à Mansa+"
          accentColor={clientSpaceThemes.plus.accent}
          onPress={onBack}
          shape="circle"
        >
          <MansaIcon color={clientSpaceThemes.plus.accent} name="chevronLeft" />
        </GlassActionButton>
        <Text style={styles.topTitle}>Mansa+</Text>
        <View style={styles.topSpacer} />
      </View>
      <GlassPanel accentColor={clientSpaceThemes.plus.accent} style={styles.hero}>
        <View style={styles.icon}>
          <MansaIcon color={clientSpaceThemes.plus.accent} name={journey.icon} size={25} />
        </View>
        <Text style={styles.eyebrow}>{journey.eyebrow}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {journey.title}
        </Text>
        <Text style={styles.description}>{journey.description}</Text>
      </GlassPanel>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {journey.tabs.map((tab, index) => (
          <MotionPressable
            accessibilityLabel={`Afficher ${tab}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: index === selectedTab }}
            key={tab}
            onPress={() => {
              setSelectedTab(index);
            }}
            style={[styles.tab, index === selectedTab && styles.tabSelected]}
          >
            <Text style={[styles.tabText, index === selectedTab && styles.tabTextSelected]}>
              {tab}
            </Text>
          </MotionPressable>
        ))}
      </View>
      {personalTab ? (
        <GlassPanel accentColor={clientSpaceThemes.plus.accent} style={styles.notice}>
          <Text style={styles.noticeTitle}>{personalTitle}</Text>
          <Text style={styles.noticeText}>{personalDescription}</Text>
        </GlassPanel>
      ) : (
        <>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Votre parcours</Text>
            {journey.stages.map((stage, index) => (
              <View key={stage} style={styles.stage}>
                <Text style={styles.stageNumber}>{String(index + 1).padStart(2, "0")}</Text>
                <Text style={styles.stageText}>{stage}</Text>
              </View>
            ))}
          </View>
          {journeyCriteria.length === 0 ? null : (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Préparer votre recherche</Text>
              <Text style={styles.criteriaCaption}>
                Ces choix restent sur votre appareil tant qu’aucune recherche autorisée n’est
                lancée.
              </Text>
              {journeyCriteria.map((criterion) => (
                <View key={criterion.label} style={styles.criterion}>
                  <Text style={styles.criterionLabel}>{criterion.label}</Text>
                  <View style={styles.criteriaOptions}>
                    {criterion.options.map((option, optionIndex) => {
                      const selected =
                        criteria[criterion.label] === option ||
                        (criteria[criterion.label] === undefined && optionIndex === 0);
                      return (
                        <MotionPressable
                          accessibilityLabel={`${criterion.label} : ${option}`}
                          accessibilityState={{ selected }}
                          key={option}
                          onPress={() => {
                            setCriteria((current) => ({ ...current, [criterion.label]: option }));
                          }}
                          style={[
                            styles.criterionOption,
                            selected && styles.criterionOptionSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.criterionOptionText,
                              selected && styles.criterionOptionTextSelected,
                            ]}
                          >
                            {option}
                          </Text>
                        </MotionPressable>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          )}
          <GlassPanel accentColor={clientSpaceThemes.plus.accent} style={styles.notice}>
            <Text style={styles.noticeTitle}>Préparation du service</Text>
            <Text style={styles.noticeText}>{journey.providerNote}</Text>
          </GlassPanel>
        </>
      )}
      <MotionPressable
        accessibilityLabel="Retour à Mansa+"
        onPress={onBack}
        style={styles.returnButton}
      >
        <Text style={styles.returnText}>Retour à Mansa+</Text>
      </MotionPressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xxl },
  topBar: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  topTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "900" },
  topSpacer: { width: 42 },
  hero: { gap: spacing.sm, padding: spacing.xl },
  icon: {
    alignItems: "center",
    backgroundColor: clientSpaceThemes.plus.glow,
    borderRadius: radius.pill,
    height: 50,
    justifyContent: "center",
    width: 50,
  },
  eyebrow: {
    color: clientSpaceThemes.plus.accent,
    fontSize: typography.caption,
    fontWeight: "800",
    letterSpacing: 1,
  },
  title: { color: colors.text, fontSize: 30, fontWeight: "900", letterSpacing: -0.9 },
  description: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tab: {
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  tabSelected: {
    backgroundColor: clientSpaceThemes.plus.glow,
    borderColor: clientSpaceThemes.plus.accent,
  },
  tabText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "800" },
  tabTextSelected: { color: colors.text },
  section: { gap: spacing.sm },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "900" },
  stage: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.md,
  },
  stageNumber: {
    color: clientSpaceThemes.plus.accent,
    fontSize: typography.caption,
    fontWeight: "900",
    width: 24,
  },
  stageText: { color: colors.text, flex: 1, fontSize: typography.body, fontWeight: "700" },
  criteriaCaption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
  criterion: { gap: spacing.xs },
  criterionLabel: { color: colors.text, fontSize: typography.caption, fontWeight: "900" },
  criteriaOptions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  criterionOption: {
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  criterionOptionSelected: {
    backgroundColor: clientSpaceThemes.plus.glow,
    borderColor: clientSpaceThemes.plus.accent,
  },
  criterionOptionText: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  criterionOptionTextSelected: { color: colors.text },
  notice: { gap: spacing.xs, padding: spacing.lg },
  noticeTitle: { color: colors.text, fontSize: typography.body, fontWeight: "900" },
  noticeText: { color: colors.textMuted, fontSize: typography.body, lineHeight: 21 },
  returnButton: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    minHeight: 48,
    justifyContent: "center",
  },
  returnText: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
});
