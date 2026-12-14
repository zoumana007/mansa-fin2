import type { ServiceCategory } from "../api/services";

export const servicesDemo = {
  PUBLIC_SERVICES: {
    organization: "Maison des démarches",
    summary: "Dossier fictif · pièces à préparer et rendez-vous",
    stages: ["Préparer les pièces", "Vérifier le dossier", "Suivre la démarche"],
  },
  BILLS: {
    organization: "Espace factures",
    summary: "Référence et montant de démonstration",
    stages: ["Consulter la référence", "Vérifier le montant", "Consulter le reçu"],
  },
  TELECOM: {
    organization: "Teranga Mobile",
    summary: "Exemple d’opérateur · recharges, data et pass",
    stages: ["Choisir le bénéficiaire", "Choisir un forfait", "Vérifier la recharge"],
  },
  VEHICLE: {
    organization: "Espace véhicule",
    summary: "Véhicule fictif · documents et échéances",
    stages: ["Identifier le véhicule", "Consulter les pièces", "Voir les échéances"],
  },
  EDUCATION: {
    organization: "Campus Horizon",
    summary: "Établissement fictif · scolarité et bénéficiaires",
    stages: [
      "Choisir le bénéficiaire",
      "Consulter la démarche scolaire",
      "Voir les pièces demandées",
    ],
  },
  MOBILITY: {
    organization: "Réseau Escales",
    summary: "Transport fictif · trajets et billets",
    stages: ["Consulter les trajets", "Vérifier les conditions du billet", "Retrouver ses titres"],
  },
  INSURANCE: {
    organization: "Équinoxe Protection",
    summary: "Assureur fictif · garanties et attestations",
    stages: ["Choisir une protection", "Consulter les garanties", "Retrouver les attestations"],
  },
  OTHER: {
    organization: "Guichet du quotidien",
    summary: "Catalogue fictif · informations et accompagnement",
    stages: ["Découvrir le service", "Vérifier les étapes", "Consulter l’assistance"],
  },
} as const satisfies Record<
  ServiceCategory,
  { organization: string; summary: string; stages: readonly string[] }
>;

export const serviceAmbience = {
  PUBLIC_SERVICES: "#C9AB76",
  BILLS: "#D6B775",
  TELECOM: "#79AFF2",
  VEHICLE: "#C6A7E6",
  EDUCATION: "#ADC7A1",
  MOBILITY: "#75C4C3",
  INSURANCE: "#E4A991",
  OTHER: "#B7B6CC",
} as const satisfies Record<ServiceCategory, string>;

export const demoBills = {
  Électricité: {
    label: "Facture d’électricité fictive",
    amount: "25 000 XOF",
    fee: "100 XOF",
    total: "25 100 XOF",
  },
  Eau: { label: "Facture d’eau fictive", amount: "8 500 XOF", fee: "100 XOF", total: "8 600 XOF" },
  Internet: {
    label: "Abonnement Internet fictif",
    amount: "15 000 XOF",
    fee: "100 XOF",
    total: "15 100 XOF",
  },
  Télévision: {
    label: "Abonnement TV fictif",
    amount: "6 000 XOF",
    fee: "100 XOF",
    total: "6 100 XOF",
  },
  Gaz: { label: "Facture de gaz fictive", amount: "7 500 XOF", fee: "100 XOF", total: "7 600 XOF" },
  Autres: {
    label: "Facture de service fictive",
    amount: "5 000 XOF",
    fee: "100 XOF",
    total: "5 100 XOF",
  },
} as const;
export type DemoBill = keyof typeof demoBills;

export function resolveDemoBill(title: string): DemoBill | null {
  return Object.prototype.hasOwnProperty.call(demoBills, title) ? (title as DemoBill) : null;
}
