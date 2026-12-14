import type { ServiceCategory } from "../api/services";
import type { MansaIconName } from "../components/MansaIcon";

type Topic = readonly [title: string, subtitle: string, icon: MansaIconName];
interface Universe {
  title: string;
  caption: string;
  hero: string;
  description: string;
  icon: MansaIconName;
  layout: "rows" | "grid";
  topics: readonly Topic[];
}

// Navigation taxonomy only. Available actions and organizations come from the published catalogue.
export const servicesDesign: Record<ServiceCategory, Universe> = {
  PUBLIC_SERVICES: {
    title: "Services publics",
    caption: "Vos démarches",
    hero: "Vos démarches administratives",
    description: "Accédez aux organismes disponibles dans votre pays.",
    icon: "civic",
    layout: "rows",
    topics: [
      ["Passeport", "Demandes et renouvellements", "cards"],
      ["État civil", "Actes et documents", "ticket"],
      ["Taxes et redevances", "Paiements administratifs", "finance"],
      ["Contraventions", "Amendes et infractions", "vehicle"],
      ["Bourses et aides", "Accompagnement public", "heart"],
      ["Rendez-vous", "Organismes publics", "calendar"],
    ],
  },
  BILLS: {
    title: "Factures",
    caption: "Vos paiements",
    hero: "Vos factures, au même endroit.",
    description: "Retrouvez vos fournisseurs et références.",
    icon: "receipt",
    layout: "grid",
    topics: [
      ["Électricité", "Factures et compteurs", "electric"],
      ["Eau", "Factures et contrats", "water"],
      ["Internet", "Abonnements", "wifi"],
      ["Télévision", "Abonnements", "television"],
      ["Gaz", "Factures et contrats", "sparkle"],
      ["Autres", "Autres fournisseurs", "bag"],
    ],
  },
  TELECOM: {
    title: "Télécom",
    caption: "Recharges et forfaits",
    hero: "Restez connecté.",
    description: "Retrouvez les recharges et forfaits disponibles.",
    icon: "sim",
    layout: "grid",
    topics: [
      ["Crédit d’appel", "Recharge mobile", "sim"],
      ["Forfaits Internet", "Données mobiles", "wifi"],
      ["Pass et forfaits", "Offres publiées", "ticket"],
      ["Recharge internationale", "Opérateurs disponibles", "transfer"],
    ],
  },
  VEHICLE: {
    title: "Véhicule",
    caption: "Documents et amendes",
    hero: "Mes véhicules",
    description: "Documents, démarches et échéances de vos véhicules.",
    icon: "vehicle",
    layout: "grid",
    topics: [
      ["Carte grise", "Immatriculation", "cards"],
      ["Contraventions", "Amendes et infractions", "ticket"],
      ["Assurance", "Garanties du véhicule", "shield"],
      ["Contrôle technique", "Vérification et documents", "target"],
      ["Échéances", "Dates à suivre", "calendar"],
      ["Vignettes", "Autorisations de circulation", "ticket"],
    ],
  },
  EDUCATION: {
    title: "Éducation",
    caption: "Scolarité et frais",
    hero: "Investir dans l’avenir.",
    description: "Retrouvez vos services scolaires et universitaires.",
    icon: "education",
    layout: "rows",
    topics: [
      ["Frais de scolarité", "Écoles et établissements", "home"],
      ["Frais universitaires", "Universités et instituts", "ticket"],
      ["Bourses et aides", "Dispositifs disponibles", "heart"],
      ["Documents scolaires", "Demandes administratives", "cards"],
      ["Mes bénéficiaires", "Étudiants et enfants", "profile"],
    ],
  },
  MOBILITY: {
    title: "Mobilité",
    caption: "Vos déplacements",
    hero: "Où allez-vous ?",
    description: "Vos déplacements avec MANSA.",
    icon: "train",
    layout: "grid",
    topics: [
      ["Bus", "Transport routier", "bus"],
      ["Train", "Transport ferroviaire", "train"],
      ["Avion", "Transport aérien", "plane"],
      ["Taxi", "Déplacements locaux", "vehicle"],
      ["Titres de transport", "Billets et pass", "ticket"],
      ["Stationnement", "Places et abonnements", "target"],
    ],
  },
  INSURANCE: {
    title: "Assurances",
    caption: "Vos protections",
    hero: "Votre protection au quotidien.",
    description: "Vos contrats, garanties et échéances.",
    icon: "shield",
    layout: "grid",
    topics: [
      ["Automobile", "Véhicules", "qr"],
      ["Habitation", "Logement", "home"],
      ["Santé", "Soins et protection", "heart"],
      ["Voyage", "Déplacements", "plane"],
      ["Appareils", "Équipements", "sim"],
      ["Famille", "Vos proches", "profile"],
    ],
  },
  OTHER: {
    title: "Autres services",
    caption: "Découvrir",
    hero: "Tous vos services.",
    description: "Retrouvez les autres services publiés pour votre compte.",
    icon: "services",
    layout: "rows",
    topics: [],
  },
};

export const servicesUniverseOrder = [
  "PUBLIC_SERVICES",
  "BILLS",
  "TELECOM",
  "VEHICLE",
  "EDUCATION",
  "MOBILITY",
  "INSURANCE",
  "OTHER",
] as const satisfies readonly ServiceCategory[];
export const serviceShortcuts = [
  ["Recharge mobile", "TELECOM", "sim"],
  ["Factures", "BILLS", "receipt"],
  ["Internet", "TELECOM", "wifi"],
  ["Électricité", "BILLS", "electric"],
  ["Eau", "BILLS", "water"],
  ["Télévision", "BILLS", "television"],
  ["Administration", "PUBLIC_SERVICES", "civic"],
  ["Identité", "PUBLIC_SERVICES", "profile"],
  ["Documents", "PUBLIC_SERVICES", "cards"],
  ["Éducation", "EDUCATION", "education"],
  ["Santé", "INSURANCE", "heart"],
  ["Transport", "MOBILITY", "bus"],
] as const satisfies readonly (readonly [string, ServiceCategory, MansaIconName])[];

export function normalizeServiceQuery(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .trim();
}
