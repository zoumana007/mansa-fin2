import type { CardControl, CardLifecycleState, CardType, ClientCardProduct } from "../api/cards";

export const cardTypeLabels: Record<CardType, string> = {
  PHYSICAL: "Physique",
  VIRTUAL: "Virtuelle",
  TEMPORARY: "Temporaire",
  DISPOSABLE: "Jetable",
  EMPLOYEE: "Employé",
};
export const cardProductLabels: Record<ClientCardProduct["status"], string> = {
  AVAILABLE: "Au catalogue",
  COMING_SOON: "Bientôt",
  UNAVAILABLE: "Indisponible",
};
export const cardStateLabels: Record<CardLifecycleState, string> = {
  REQUESTED: "Demandée",
  ELIGIBILITY_REVIEW: "Éligibilité en cours",
  PENDING_PAYMENT: "Paiement en attente",
  SUBMITTED_TO_ISSUER: "Transmise à l’émetteur",
  APPROVED: "Approuvée",
  PERSONALIZATION_PENDING: "Personnalisation en attente",
  IN_PRODUCTION: "En fabrication",
  SHIPPED: "Expédiée",
  DELIVERED: "Livrée",
  PENDING_ACTIVATION: "À activer",
  ACTIVE: "Active",
  FROZEN: "Gelée",
  SUSPENDED: "Suspendue",
  BLOCKED: "Bloquée",
  LOST: "Perdue",
  STOLEN: "Volée",
  COMPROMISED: "Compromise",
  REPLACEMENT_PENDING: "Remplacement en cours",
  EXPIRED: "Expirée",
  CLOSED: "Clôturée",
  CANCELLED: "Annulée",
};

export const cardControlLabels: Record<CardControl, string> = {
  FREEZE: "Geler la carte",
  UNFREEZE: "Dégeler la carte",
  ECOMMERCE: "Paiements en ligne",
  INTERNATIONAL: "Usage international",
  CASH_WITHDRAWAL: "Retraits au distributeur",
  CONTACTLESS: "Sans contact",
  RECURRING: "Paiements récurrents",
  MAGSTRIPE: "Bande magnétique",
  VIEW_SENSITIVE_DATA: "Données de la carte",
  CHANGE_LIMITS: "Plafonds",
  REPORT_LOST: "Déclarer une perte",
  REPORT_STOLEN: "Déclarer un vol",
  REPORT_COMPROMISED: "Déclarer une compromission",
  REPLACE: "Remplacer la carte",
};
