import type { MansaPlusDestination } from "../api/mansa-plus";

type PreviewEntry = readonly [title: string, detail: string, price?: string];

// Display-only fixtures. Never submit these identifiers or prices to a commerce API.
export const plusPreview: Partial<Record<MansaPlusDestination, readonly PreviewEntry[]>> = {
  DONATIONS: [
    ["Lire ensemble", "Exemple d’association · Soutien scolaire"],
    ["Jardins de demain", "Exemple d’association · Projets de quartier"],
  ],
  POINTS_POCKET: [
    ["Atelier Kora", "Exemple de récompense · Carte cadeau", "1 400 pts"],
    ["Maison Naya", "Exemple de récompense · Voyage", "2 500 pts"],
  ],
  TRAVEL: [
    ["Maison Naya", "Dakar · Chambre double · 1 nuit", "89 €"],
    ["Riad Atlas", "Marrakech · Petit-déjeuner inclus", "112 €"],
    ["Escala Lisboa", "Lisbonne · Chambre avec terrasse", "145 €"],
  ],
  FLIGHTS: [
    ["Aéro Baobab", "Programme Escales · Exemple de compagnie"],
    ["Paris → Dakar", "Aller simple · Économique", "249 €"],
    ["Abidjan → Casablanca", "Aller simple · Économique", "185 €"],
  ],
  ESIM: [
    ["1 Go", "7 jours · Données uniquement", "3,99 €"],
    ["3 Go", "30 jours · Données uniquement", "6,49 €"],
    ["10 Go", "30 jours · Données uniquement", "14,49 €"],
    ["Données illimitées", "7 jours · Exemple de forfait", "19,99 €"],
  ],
  GIFT_CARDS: [
    ["Atelier Kora", "Mode et création · Carte numérique", "25 €"],
    ["Maison Naya", "Voyages · Carte numérique", "50 €"],
  ],
  LOUNGES: [
    ["Salon Horizon", "Paris-CDG · Terminal 2 · Accès 3 h", "38 €"],
    ["Salon Teranga", "Dakar-DSS · Zone internationale", "32 €"],
  ],
  FAST_TRACK: [
    ["Paris-Charles de Gaulle", "CDG · Départ · File prioritaire", "14 €"],
    ["Bruxelles", "BRU · Départ · File prioritaire", "12 €"],
  ],
  EXPERIENCES: [
    ["Une table à Dakar", "Gastronomie · 2 h", "39 €"],
    ["Les ateliers de Marrakech", "Culture et artisanat · 3 h", "28 €"],
    ["Lisbonne au coucher du soleil", "Balade guidée · 90 min", "24 €"],
  ],
  EVENTS: [
    ["Nuits de Dakar", "Concert · Billet standard", "25 €"],
    ["Les Rencontres Kora", "Culture · Billet journée", "19 €"],
  ],
  TRAVEL_INSURANCE: [
    ["Escapade", "Exemple de couverture · Un voyage", "À partir de 9 €"],
    ["Grand voyage", "Exemple de couverture · Séjour prolongé", "À partir de 29 €"],
  ],
  PARTNERS: [
    ["Atelier Kora", "Mode et création · Boutique à découvrir"],
    ["Maison Naya", "Voyages · Exemple d’offre exclusive", "89 €"],
    ["Studio Teranga", "Maison et design · Carte cadeau", "25 €"],
  ],
};

const isoRegions =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW";
const regionNames =
  typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["fr"], { type: "region" })
    : undefined;
const fallbackNames: Record<string, string> = {
  FR: "France",
  SN: "Sénégal",
  CI: "Côte d’Ivoire",
  MA: "Maroc",
  PT: "Portugal",
  US: "États-Unis",
  GB: "Royaume-Uni",
  BE: "Belgique",
  CA: "Canada",
};
export const plusCountries = isoRegions
  .split(" ")
  .map((code) => ({
    code,
    name: regionNames?.of(code) ?? fallbackNames[code] ?? code,
  }))
  .sort((a, b) => a.name.localeCompare(b.name, "fr"));

export function normalizePlusQuery(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function plusFieldChoices(label: string) {
  if (/^pays/i.test(label)) return plusCountries;
  const names = /^région/i.test(label)
    ? ["Afrique", "Europe", "Asie", "Amériques", "Océanie", "Moyen-Orient"]
    : /aéroport/i.test(label)
      ? [
          "Paris-Charles de Gaulle · CDG",
          "Paris-Orly · ORY",
          "Dakar-Blaise Diagne · DSS",
          "Abidjan · ABJ",
          "Casablanca · CMN",
          "Bruxelles · BRU",
          "Lisbonne · LIS",
          "Londres-Heathrow · LHR",
        ]
      : /^ville/i.test(label)
        ? [
            "Dakar",
            "Abidjan",
            "Paris",
            "Marrakech",
            "Lisbonne",
            "Bruxelles",
            "Dubaï",
            "Reims",
            "Munich",
            "Casablanca",
          ]
        : [];
  return names.map((name) => ({ name, code: name }));
}
