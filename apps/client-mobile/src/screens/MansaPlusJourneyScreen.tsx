import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassActionButton, GlassPanel, MotionPressable } from "@mansa/mobile-ui";

import {
  getMansaPlusRuntime,
  type MansaPlusDestination,
  type MansaPlusItem,
} from "../api/mansa-plus";
import type { ClientRuntime } from "../api/client-session";
import { PlusEditorialImage } from "../components/PlusEditorialImage";
import { DateField } from "../components/DateField";
import { PlusChoiceField } from "../components/PlusChoiceField";
import { ClientMotionFrame } from "../components/ClientMotionFrame";
import { MansaPlusEventsScreen } from "./MansaPlusEventsScreen";
import { normalizePlusQuery, plusFieldChoices, plusPreview } from "../utils/mansa-plus-preview";
import { activePlusSections, composePlusHome } from "../utils/mansa-plus-live-content";
import { mansaPlusLabels } from "../utils/mansa-plus-labels";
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
  POINTS: [{ label: "Afficher", options: ["Avantages", "Règles de gain", "Utiliser mes points"] }],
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
    { label: "Destination", options: ["Pays", "Région", "International"] },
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
  PARTNERS: [{ label: "Disponibilité", options: ["Tout afficher", "Disponible"] }],
};

const journeys: Partial<Record<MansaPlusDestination, Journey>> = {
  DONATIONS: {
    title: "Dons",
    eyebrow: "SOLIDARITÉ",
    icon: "target",
    description: "Découvrez les causes à soutenir.",
    tabs: ["Associations", "Contributions"],
    stages: ["Cause", "Montant", "Confirmation"],
    providerNote: "Une contribution réelle doit être vérifiée et confirmée avant envoi.",
  },
  POINTS_POCKET: {
    title: "Poche de points",
    eyebrow: "MANSA POINTS",
    icon: "sparkle",
    description: "Retrouvez les récompenses et le suivi de votre poche.",
    tabs: [],
    stages: ["Récompenses", "Historique"],
    providerNote: "La démonstration n’affiche et ne modifie aucun solde.",
  },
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
    title: mansaPlusLabels.TRAVEL,
    eyebrow: "MANSA+",
    icon: "globe",
    description:
      "Préparez un séjour : destination, dates, voyageurs, recherche, conditions et réservations.",
    tabs: ["Découvrir", "Favoris", "Réservations", "Transferts"],
    stages: [
      "Destination, dates et voyageurs",
      "Résultats et filtres",
      "Réservation, voucher et assistance",
    ],
    providerNote:
      "Les disponibilités, prix et réservations apparaîtront après activation d’un fournisseur autorisé.",
  },
  FLIGHTS: {
    title: mansaPlusLabels.FLIGHTS,
    eyebrow: "MANSA+",
    icon: "globe",
    description:
      "Recherchez par trajet, date et voyageurs ; comparez les conditions avant une réservation confirmée.",
    tabs: ["Compagnies", "Rechercher des vols"],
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
    tabs: [],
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
    title: mansaPlusLabels.FAST_TRACK,
    eyebrow: "VOYAGE",
    icon: "ticket",
    description:
      "Préparez un passage prioritaire avec les créneaux, voyageurs et restrictions applicables.",
    tabs: [],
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
    title: mansaPlusLabels.PARTNERS,
    eyebrow: "MANSA+",
    icon: "profile",
    description:
      "Retrouvez les partenaires, leurs avantages, leurs conditions et les offres auxquelles vous êtes éligible.",
    tabs: ["Offres", "Exclusivités", "Marques", "Vos articles"],
    stages: ["Marques et catégories", "Éligibilité et conditions", "Avantage, suivi et assistance"],
    providerNote:
      "Les marques et avantages ne s’affichent qu’après validation, publication et ciblage côté Mansa Control.",
  },
};

export function isMansaPlusJourney(destination: MansaPlusDestination): boolean {
  return journeys[destination] !== undefined;
}

const fieldsByDestination: Partial<Record<MansaPlusDestination, readonly string[]>> = {
  TRAVEL: ["Ville ou pays", "Date de départ", "Date de retour"],
  FLIGHTS: ["Aéroport de départ", "Aéroport d’arrivée", "Date de départ"],
  ESIM: ["Pays de destination"],
  GIFT_CARDS: ["Rechercher une marque"],
  LOUNGES: ["Ville ou code aéroport", "Terminal", "Date de passage"],
  FAST_TRACK: ["Ville ou code aéroport", "Date de passage"],
  EVENTS: ["Ville ou événement"],
  EXPERIENCES: ["Ville ou activité", "Date souhaitée"],
  TRAVEL_INSURANCE: ["Pays de destination", "Date de départ", "Date de retour"],
  PARTNERS: ["Rechercher une offre"],
};
const discoveryDestinations = [
  "LOUNGES",
  "TRAVEL",
  "FLIGHTS",
  "ESIM",
  "GIFT_CARDS",
  "FAST_TRACK",
  "EVENTS",
  "EXPERIENCES",
  "TRAVEL_INSURANCE",
] as const;

const catalogueTitles: Partial<Record<MansaPlusDestination, string>> = {
  TRAVEL: "Séjours à découvrir",
  FLIGHTS: "Compagnies et offres de vol",
  ESIM: "Forfaits publiés",
  LOUNGES: "Salons disponibles au catalogue",
  FAST_TRACK: "Accès aéroport",
  GIFT_CARDS: "Marques et cartes cadeaux",
  EXPERIENCES: "Expériences à découvrir",
  EVENTS: "Événements à découvrir",
  TRAVEL_INSURANCE: "Couvertures publiées",
  DONATIONS: "Associations à découvrir",
  POINTS_POCKET: "Récompenses à la une",
};

function journeyTabIcon(tab: string, fallback: MansaIconName): MansaIconName {
  if (/recherch/i.test(tab)) return "search";
  if (/réservations|historique/i.test(tab)) return "calendar";
  if (/favoris|associations/i.test(tab)) return "heart";
  if (/transferts|contributions/i.test(tab)) return "transfer";
  if (/marques|articles/i.test(tab)) return "bag";
  if (/exclusivités|avantages/i.test(tab)) return "sparkle";
  return fallback;
}

const travelHelp: Partial<Record<MansaPlusDestination, readonly (readonly [string, string])[]>> = {
  ESIM: [
    [
      "Mon téléphone est-il compatible ?",
      "Vérifiez que votre téléphone accepte les eSIM et n’est pas verrouillé par son opérateur.",
    ],
    [
      "Quand installer mon forfait ?",
      "L’installation et le début de la validité ne coïncident pas toujours. Consultez les conditions du forfait avant de l’activer.",
    ],
  ],
  FAST_TRACK: [
    [
      "Que couvre un accès rapide ?",
      "Un accès rapide concerne une file dédiée au contrôle de sécurité. Il ne remplace ni la carte d’embarquement ni les documents de voyage.",
    ],
    [
      "Où trouver les conditions d’un créneau ?",
      "La fiche de l’accès indique le terminal, le créneau et les restrictions lorsqu’ils sont publiés.",
    ],
  ],
  LOUNGES: [
    [
      "Puis-je venir avec un invité ?",
      "Consultez les règles du salon : les invités, les horaires et les conditions d’accès varient selon le lieu.",
    ],
  ],
};

type MansaPlusJourneyProps = ClientRuntime & {
  destination: MansaPlusDestination;
  onBack: () => void;
  onBrowse: (destination: MansaPlusDestination) => void;
};

export function MansaPlusJourneyScreen(props: MansaPlusJourneyProps) {
  return props.destination === "EVENTS" ? (
    <MansaPlusEventsScreen {...props} />
  ) : (
    <MansaPlusGenericJourneyScreen {...props} />
  );
}

function MansaPlusGenericJourneyScreen({
  destination,
  onBack,
  onBrowse,
  session,
  connectionState,
}: MansaPlusJourneyProps) {
  const journey = journeys[destination];
  const [selectedTab, setSelectedTab] = useState(0);
  const journeyScroll = useRef<ScrollView>(null);
  const [criteria, setCriteria] = useState<Record<string, string>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [review, setReview] = useState(false);
  const [offers, setOffers] = useState<MansaPlusItem[]>([]);
  const [activeDestinations, setActiveDestinations] = useState<MansaPlusDestination[]>([]);
  const [publishedImage, setPublishedImage] = useState<string | undefined>();
  const [catalogueState, setCatalogueState] = useState<"loading" | "ready" | "unavailable">(
    "loading",
  );
  const [expandedOffer, setExpandedOffer] = useState<string | null>(null);
  const [expandedHelp, setExpandedHelp] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setOffers([]);
    setActiveDestinations([]);
    setPublishedImage(undefined);
    if (session === null || connectionState !== "online") {
      setCatalogueState("unavailable");
      return;
    }
    setCatalogueState("loading");
    void getMansaPlusRuntime(session).then(
      (runtime) => {
        if (!active) return;
        const sections = activePlusSections(runtime);
        const home = composePlusHome(sections, false);
        setActiveDestinations(
          (home.productSection?.items ?? []).flatMap((item) =>
            item.destination ? [item.destination] : [],
          ),
        );
        setPublishedImage(
          sections
            .flatMap((section) => section.items)
            .find((item) => item.destination === destination && item.imageUrl)?.imageUrl,
        );
        setOffers(
          home.marketplace
            .flatMap((section) => section.items)
            .filter(
              (item, index, list) =>
                (destination === "PARTNERS" || item.destination === destination) &&
                list.findIndex((candidate) => candidate.id === item.id) === index,
            ),
        );
        setCatalogueState(runtime.state !== "READY" ? "unavailable" : "ready");
      },
      () => {
        if (active) setCatalogueState("unavailable");
      },
    );
    return () => {
      active = false;
    };
  }, [session, connectionState, destination]);
  if (journey === undefined) return null;
  const activeTab = journey.tabs[selectedTab] ?? "Découvrir";
  const airlineTab = destination === "FLIGHTS" && activeTab === "Compagnies";
  const collectionTitle = airlineTab
    ? "Compagnies à découvrir"
    : destination === "FLIGHTS"
      ? "Vols à découvrir"
      : destination === "PARTNERS" && activeTab === "Marques"
        ? "Répertoire des marques"
        : destination === "PARTNERS" && activeTab === "Exclusivités"
          ? "Sélection Mansa+"
          : (catalogueTitles[destination] ?? "Offres publiées");
  const personalTab =
    selectedTab > 0 &&
    destination !== "FLIGHTS" &&
    (destination !== "PARTNERS" || activeTab === "Vos articles");
  const previewKey = normalizePlusQuery(
    values["Rechercher une offre"] ?? values["Rechercher une marque"] ?? "",
  );
  const previewEntries = (
    destination === "PARTNERS" ? [] : (plusPreview[destination] ?? [])
  ).filter(
    ([title, detail], index) =>
      normalizePlusQuery(`${title} ${detail}`).includes(previewKey) &&
      (destination !== "FLIGHTS" || (selectedTab === 0 ? index === 0 : index > 0)),
  );
  const personalTitle = activeTab === "Avantages" ? "Vos avantages" : activeTab;
  const personalDescription =
    activeTab === "Avantages"
      ? "Les avantages auxquels votre compte est réellement éligible apparaîtront ici après publication et vérification."
      : `Vos ${activeTab.toLocaleLowerCase("fr-FR")} confirmés apparaîtront ici. Aucun élément n’est créé localement.`;
  const journeyCriteria = criteriaByDestination[destination] ?? [];
  const matchingOffers = offers.filter(
    (item) =>
      (criteria.Disponibilité !== "Disponible" ||
        item.availability === "AVAILABLE" ||
        item.availability === "AVAILABLE_WITH_PROVIDER") &&
      `${item.title} ${item.subtitle ?? ""}`
        .toLocaleLowerCase()
        .includes((values["Rechercher une offre"] ?? "").trim().toLocaleLowerCase()),
  );
  return (
    <View style={styles.journeySurface}>
      <ClientMotionFrame kind="detail" route={activeTab}>
        <ScrollView
          ref={journeyScroll}
          style={styles.journeyScroll}
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topBar}>
            <GlassActionButton
              accessibilityLabel="Retour à Mansa+"
              accentColor={colors.accent}
              onPress={onBack}
              shape="circle"
            >
              <MansaIcon color={colors.accent} name="chevronLeft" />
            </GlassActionButton>
            <Text style={styles.topTitle}>Mansa+</Text>
            <View style={styles.topSpacer} />
          </View>
          {destination === "PARTNERS" ? (
            <View style={styles.marketIntro}>
              <Text style={styles.eyebrow}>MANSA+</Text>
              <Text accessibilityRole="header" style={styles.title}>
                {journey.title}
              </Text>
              <Text style={styles.description}>
                Explorez par univers ou recherchez une offre publiée.
              </Text>
            </View>
          ) : (
            <View style={styles.marketIntro}>
              <Text accessibilityRole="header" style={styles.title}>
                {journey.title}
              </Text>
              <Text style={styles.description}>{journey.description}</Text>
            </View>
          )}
          {personalTab ? (
            <View style={styles.section}>
              <GlassPanel accentColor={colors.accent} style={styles.notice}>
                <Text style={styles.noticeTitle}>{personalTitle}</Text>
                <Text style={styles.noticeText}>{personalDescription}</Text>
              </GlassPanel>
              {offers.length === 0 && plusPreview[destination]?.[0] ? (
                <View style={styles.offer}>
                  <Text style={styles.eyebrow}>APERÇU · AUCUNE OPÉRATION RÉELLE</Text>
                  <Text style={styles.previewTitle}>{plusPreview[destination][0][0]}</Text>
                  <Text style={styles.noticeText}>{plusPreview[destination][0][1]}</Text>
                </View>
              ) : null}
            </View>
          ) : (
            <>
              {journeyCriteria.length === 0 || airlineTab ? null : (
                <View style={styles.section}>
                  {destination === "ESIM" ? (
                    <View accessibilityRole="tablist" style={styles.scopeRow}>
                      {["Pays", "Région", "International"].map((scope) => {
                        const selected = (criteria.Destination ?? "Pays") === scope;
                        return (
                          <MotionPressable
                            key={scope}
                            accessibilityRole="tab"
                            accessibilityState={{ selected }}
                            containerStyle={styles.scopeCell}
                            style={[styles.scopeTab, selected && styles.tabSelected]}
                            onPress={() => {
                              setCriteria((current) => ({ ...current, Destination: scope }));
                              setValues({});
                              setReview(false);
                            }}
                          >
                            <Text style={[styles.tabText, selected && styles.tabTextSelected]}>
                              {scope}
                            </Text>
                          </MotionPressable>
                        );
                      })}
                    </View>
                  ) : null}
                  {(destination === "ESIM"
                    ? criteria.Destination === "International"
                      ? []
                      : [
                          criteria.Destination === "Région"
                            ? "Région de destination"
                            : "Pays de destination",
                        ]
                    : (fieldsByDestination[destination] ?? [])
                  ).map((label) =>
                    label.startsWith("Date") ? (
                      <DateField
                        key={label}
                        accessibilityLabel={label}
                        value={values[label] ?? ""}
                        minimumDate={
                          label === "Date de retour" && values["Date de départ"]
                            ? new Date(values["Date de départ"])
                            : undefined
                        }
                        onChange={(value) => {
                          setValues((current) => {
                            const next = { ...current, [label]: value };
                            if (
                              label === "Date de départ" &&
                              next["Date de retour"] &&
                              next["Date de retour"] < value
                            ) {
                              delete next["Date de retour"];
                            }
                            return next;
                          });
                          setReview(false);
                        }}
                      />
                    ) : plusFieldChoices(label).length ? (
                      <PlusChoiceField
                        key={label}
                        label={label}
                        value={values[label] ?? ""}
                        onChange={(value) => {
                          setValues((current) => ({ ...current, [label]: value }));
                          setReview(false);
                          setExpandedOffer(null);
                        }}
                      />
                    ) : (
                      <View key={label} style={styles.criterion}>
                        <Text style={styles.criterionLabel}>{label}</Text>
                        <TextInput
                          accessibilityLabel={label}
                          value={values[label] ?? ""}
                          onChangeText={(value) => {
                            setValues((current) => ({ ...current, [label]: value }));
                            setReview(false);
                          }}
                          placeholder={label}
                          placeholderTextColor={colors.textMuted}
                          maxLength={70}
                          style={styles.field}
                        />
                      </View>
                    ),
                  )}
                  {journeyCriteria
                    .filter((criterion) => destination !== "ESIM" || criterion.label === "Durée")
                    .map((criterion) => (
                      <View key={criterion.label} style={styles.criterion}>
                        <Text style={styles.criterionLabel}>{criterion.label}</Text>
                        <View style={styles.criteriaOptions}>
                          {criterion.options.map((option) => {
                            const selected = criteria[criterion.label] === option;
                            return (
                              <MotionPressable
                                accessibilityLabel={`${criterion.label} : ${option}`}
                                accessibilityState={{ selected }}
                                key={option}
                                onPress={() => {
                                  setCriteria((current) => ({
                                    ...current,
                                    [criterion.label]: option,
                                  }));
                                  setReview(false);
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
                  {destination === "PARTNERS" ? null : (
                    <>
                      <MotionPressable
                        accessibilityRole="button"
                        onPress={() => {
                          setReview((value) => !value);
                        }}
                        style={styles.reviewButton}
                      >
                        <Text style={styles.reviewLabel}>
                          {review ? "Masquer le récapitulatif" : "Voir mes critères"}
                        </Text>
                      </MotionPressable>
                      {review ? (
                        <View accessibilityLiveRegion="polite" style={styles.notice}>
                          {Object.entries({ ...criteria, ...values })
                            .filter(([, value]) => value.trim())
                            .map(([label, value]) => (
                              <Text style={styles.noticeText} key={label}>
                                {label} ·{" "}
                                {label.startsWith("Date") && /^\d{4}-\d{2}-\d{2}T/.test(value)
                                  ? new Date(value).toLocaleDateString("fr-FR")
                                  : value}
                              </Text>
                            ))}
                          <Text style={styles.noticeText}>
                            Préparation locale uniquement. Aucune réservation ni demande n’a été
                            envoyée.
                          </Text>
                        </View>
                      ) : null}
                    </>
                  )}
                </View>
              )}
              {destination !== "PARTNERS" &&
              destination !== "ESIM" &&
              destination !== "FAST_TRACK" ? (
                <PlusEditorialImage destination={destination} imageUrl={publishedImage} />
              ) : null}
              {destination === "PARTNERS" &&
              discoveryDestinations.some((next) => activeDestinations.includes(next)) ? (
                <View style={styles.section}>
                  <Text accessibilityRole="header" style={styles.sectionTitle}>
                    Explorer les univers
                  </Text>
                  <View style={styles.marketGrid}>
                    {discoveryDestinations
                      .filter((next) => activeDestinations.includes(next))
                      .map((next) => {
                        const info = journeys[next];
                        if (!info) return null;
                        return (
                          <MotionPressable
                            key={next}
                            accessibilityRole="button"
                            onPress={() => {
                              onBrowse(next);
                            }}
                            style={styles.marketTile}
                            containerStyle={styles.marketCell}
                          >
                            <PlusEditorialImage destination={next} compact />
                            <View style={styles.marketTileCopy}>
                              <Text numberOfLines={2} style={styles.marketTileTitle}>
                                {info.title}
                              </Text>
                              <MansaIcon name="chevronRight" color={colors.textMuted} size={16} />
                            </View>
                          </MotionPressable>
                        );
                      })}
                  </View>
                </View>
              ) : null}
              <View style={styles.section}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  {collectionTitle}
                </Text>
                {offers.length === 0 && previewEntries.length === 0 ? (
                  <Text style={styles.noticeText}>
                    {catalogueState === "loading"
                      ? "Chargement des offres…"
                      : catalogueState === "unavailable"
                        ? "Catalogue des partenaires indisponible."
                        : "Aucune offre n’a été publiée pour votre compte."}
                  </Text>
                ) : null}
                {offers.length === 0 && previewEntries.length > 0 ? (
                  <>
                    <Text style={styles.eyebrow}>CATALOGUE DE DÉMONSTRATION</Text>
                    {previewEntries.map(([title, detail, price]) => (
                      <MotionPressable
                        key={title}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: expandedOffer === title }}
                        onPress={() => {
                          setExpandedOffer((current) => (current === title ? null : title));
                        }}
                        style={styles.offer}
                      >
                        {destination === "ESIM" ||
                        destination === "FAST_TRACK" ||
                        activeTab === "Marques" ? null : (
                          <PlusEditorialImage destination={destination} compact />
                        )}
                        <View style={styles.previewLine}>
                          <Text style={styles.previewTitle}>{title}</Text>
                          {price ? <Text style={styles.previewPrice}>{price}</Text> : null}
                        </View>
                        <Text style={styles.noticeText}>{detail}</Text>
                        {expandedOffer === title ? (
                          <Text style={styles.noticeText}>
                            Aperçu de la fiche · aucun paiement ni réservation ne sera effectué.
                          </Text>
                        ) : null}
                      </MotionPressable>
                    ))}
                  </>
                ) : null}
                {offers.length > 0 && matchingOffers.length === 0 ? (
                  <Text style={styles.noticeText}>Aucune offre ne correspond à ces critères.</Text>
                ) : null}
                {matchingOffers.map((item) => (
                  <MotionPressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: expandedOffer === item.id }}
                    onPress={() => {
                      setExpandedOffer((value) => (value === item.id ? null : item.id));
                    }}
                    style={styles.offer}
                  >
                    <PlusEditorialImage
                      destination={
                        destination === "PARTNERS" ? undefined : (item.destination ?? destination)
                      }
                      imageUrl={item.imageUrl}
                    />
                    <View style={styles.previewLine}>
                      <Text style={styles.previewTitle}>{item.title}</Text>
                      {item.priceLabel ? (
                        <Text style={styles.previewPrice}>{item.priceLabel}</Text>
                      ) : null}
                    </View>
                    {item.badge ? <Text style={styles.eyebrow}>{item.badge}</Text> : null}
                    {expandedOffer === item.id ? (
                      <Text style={styles.noticeText}>
                        {item.subtitle ?? "Consultez les conditions lorsqu’elles sont publiées."}
                      </Text>
                    ) : null}
                  </MotionPressable>
                ))}
              </View>
              {travelHelp[destination] ? (
                <View style={styles.section}>
                  <Text accessibilityRole="header" style={styles.sectionTitle}>
                    À savoir
                  </Text>
                  {travelHelp[destination].map(([question, answer]) => (
                    <MotionPressable
                      key={question}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: expandedHelp === question }}
                      onPress={() => {
                        setExpandedHelp((value) => (value === question ? null : question));
                      }}
                      style={styles.offer}
                    >
                      <View style={styles.previewLine}>
                        <Text style={styles.previewTitle}>{question}</Text>
                        <MansaIcon name="chevronDown" color={colors.accent} size={16} />
                      </View>
                      {expandedHelp === question ? (
                        <Text style={styles.noticeText}>{answer}</Text>
                      ) : null}
                    </MotionPressable>
                  ))}
                </View>
              ) : null}
              <GlassPanel accentColor={clientSpaceThemes.plus.accent} style={styles.notice}>
                <Text style={styles.noticeTitle}>Préparation du service</Text>
                <Text style={styles.noticeText}>{journey.providerNote}</Text>
              </GlassPanel>
            </>
          )}
        </ScrollView>
      </ClientMotionFrame>
      {journey.tabs.length > 0 ? (
        <View style={styles.tabBar} accessibilityRole="tablist">
          <View style={styles.tabs}>
            {journey.tabs.map((tab, index) => (
              <MotionPressable
                accessibilityLabel={`Afficher ${tab}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: index === selectedTab }}
                key={tab}
                onPress={() => {
                  if (index === selectedTab) return;
                  setSelectedTab(index);
                  setExpandedOffer(null);
                  journeyScroll.current?.scrollTo({ y: 0, animated: false });
                }}
                containerStyle={styles.tabColumn}
                style={[styles.tab, index === selectedTab && styles.tabSelected]}
              >
                <MansaIcon
                  name={journeyTabIcon(tab, journey.icon)}
                  size={19}
                  color={index === selectedTab ? colors.accent : colors.textMuted}
                />
                <Text
                  numberOfLines={2}
                  style={[styles.navTabText, index === selectedTab && styles.tabTextSelected]}
                >
                  {tab}
                </Text>
              </MotionPressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  previewLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  previewTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "700" },
  previewPrice: { color: colors.accent, fontSize: 14, fontWeight: "700" },
  marketIntro: { paddingVertical: spacing.xs, gap: spacing.xs },
  marketGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: spacing.sm,
  },
  marketCell: { width: "48.5%" },
  marketTile: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.xs,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 5,
  },
  marketTileCopy: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: 40,
    paddingHorizontal: spacing.xs,
  },
  marketTileTitle: { flex: 1, color: colors.text, fontSize: 13, fontWeight: "700" },
  field: {
    minHeight: 46,
    paddingHorizontal: spacing.sm,
    color: colors.text,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  reviewButton: {
    backgroundColor: colors.text,
    minHeight: 45,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  reviewLabel: { color: colors.background, fontWeight: "800" },
  offer: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  journeySurface: { flex: 1, backgroundColor: colors.background },
  journeyScroll: { flex: 1 },
  scopeRow: {
    flexDirection: "row",
    gap: 4,
    padding: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  scopeCell: { flex: 1 },
  scopeTab: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "transparent",
  },
  container: { gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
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
    color: colors.accent,
    fontSize: typography.caption,
    fontWeight: "800",
    letterSpacing: 1,
  },
  title: { color: colors.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.8 },
  description: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  tabBar: {
    flexGrow: 0,
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    backgroundColor: colors.surface,
  },
  tabs: {
    flexDirection: "row",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  tabColumn: { flex: 1, minWidth: 0 },
  navTabText: {
    color: colors.textMuted,
    fontSize: 10,
    lineHeight: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  tab: {
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 2,
    paddingVertical: 5,
    minHeight: 53,
    gap: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  tabSelected: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.accent,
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
