export interface CountryOption {
  code: string;
  currencyCode: string;
  dialCode: string;
  name: string;
}

/**
 * Catalogue de contexte d'inscription.
 *
 * La disponibilite reelle des services reste pilotee par MANSA Control et les
 * contraintes reglementaires. Cette liste ne promet donc pas qu'un produit est
 * commercialement actif dans chaque pays.
 */
export const defaultCountryOption: CountryOption = {
  code: "ML",
  currencyCode: "XOF",
  dialCode: "+223",
  name: "Mali",
};

export const countryOptions: readonly CountryOption[] = [
  defaultCountryOption,
  { code: "SN", currencyCode: "XOF", dialCode: "+221", name: "Sénégal" },
  { code: "CI", currencyCode: "XOF", dialCode: "+225", name: "Côte d’Ivoire" },
  { code: "BF", currencyCode: "XOF", dialCode: "+226", name: "Burkina Faso" },
  { code: "BJ", currencyCode: "XOF", dialCode: "+229", name: "Bénin" },
  { code: "TG", currencyCode: "XOF", dialCode: "+228", name: "Togo" },
  { code: "NE", currencyCode: "XOF", dialCode: "+227", name: "Niger" },
  { code: "GW", currencyCode: "XOF", dialCode: "+245", name: "Guinée-Bissau" },
  { code: "GN", currencyCode: "GNF", dialCode: "+224", name: "Guinée" },
  { code: "MR", currencyCode: "MRU", dialCode: "+222", name: "Mauritanie" },
  { code: "GM", currencyCode: "GMD", dialCode: "+220", name: "Gambie" },
  { code: "GH", currencyCode: "GHS", dialCode: "+233", name: "Ghana" },
  { code: "NG", currencyCode: "NGN", dialCode: "+234", name: "Nigeria" },
  { code: "SL", currencyCode: "SLE", dialCode: "+232", name: "Sierra Leone" },
  { code: "LR", currencyCode: "LRD", dialCode: "+231", name: "Liberia" },
  { code: "CV", currencyCode: "CVE", dialCode: "+238", name: "Cap-Vert" },
  { code: "CM", currencyCode: "XAF", dialCode: "+237", name: "Cameroun" },
  { code: "CG", currencyCode: "XAF", dialCode: "+242", name: "Congo" },
  { code: "CD", currencyCode: "CDF", dialCode: "+243", name: "République démocratique du Congo" },
  { code: "GA", currencyCode: "XAF", dialCode: "+241", name: "Gabon" },
  { code: "TD", currencyCode: "XAF", dialCode: "+235", name: "Tchad" },
  { code: "CF", currencyCode: "XAF", dialCode: "+236", name: "République centrafricaine" },
  { code: "GQ", currencyCode: "XAF", dialCode: "+240", name: "Guinée équatoriale" },
  { code: "MA", currencyCode: "MAD", dialCode: "+212", name: "Maroc" },
  { code: "DZ", currencyCode: "DZD", dialCode: "+213", name: "Algérie" },
  { code: "TN", currencyCode: "TND", dialCode: "+216", name: "Tunisie" },
  { code: "EG", currencyCode: "EGP", dialCode: "+20", name: "Égypte" },
  { code: "ET", currencyCode: "ETB", dialCode: "+251", name: "Éthiopie" },
  { code: "KE", currencyCode: "KES", dialCode: "+254", name: "Kenya" },
  { code: "UG", currencyCode: "UGX", dialCode: "+256", name: "Ouganda" },
  { code: "TZ", currencyCode: "TZS", dialCode: "+255", name: "Tanzanie" },
  { code: "RW", currencyCode: "RWF", dialCode: "+250", name: "Rwanda" },
  { code: "AO", currencyCode: "AOA", dialCode: "+244", name: "Angola" },
  { code: "MZ", currencyCode: "MZN", dialCode: "+258", name: "Mozambique" },
  { code: "ZM", currencyCode: "ZMW", dialCode: "+260", name: "Zambie" },
  { code: "BW", currencyCode: "BWP", dialCode: "+267", name: "Botswana" },
  { code: "NA", currencyCode: "NAD", dialCode: "+264", name: "Namibie" },
  { code: "ZA", currencyCode: "ZAR", dialCode: "+27", name: "Afrique du Sud" },
  { code: "MG", currencyCode: "MGA", dialCode: "+261", name: "Madagascar" },
  { code: "MU", currencyCode: "MUR", dialCode: "+230", name: "Maurice" },
  { code: "SC", currencyCode: "SCR", dialCode: "+248", name: "Seychelles" },
  { code: "FR", currencyCode: "EUR", dialCode: "+33", name: "France" },
  { code: "BE", currencyCode: "EUR", dialCode: "+32", name: "Belgique" },
  { code: "DE", currencyCode: "EUR", dialCode: "+49", name: "Allemagne" },
  { code: "ES", currencyCode: "EUR", dialCode: "+34", name: "Espagne" },
  { code: "IT", currencyCode: "EUR", dialCode: "+39", name: "Italie" },
  { code: "GB", currencyCode: "GBP", dialCode: "+44", name: "Royaume-Uni" },
  { code: "CH", currencyCode: "CHF", dialCode: "+41", name: "Suisse" },
  { code: "CA", currencyCode: "CAD", dialCode: "+1", name: "Canada" },
  { code: "US", currencyCode: "USD", dialCode: "+1", name: "États-Unis" },
  { code: "BR", currencyCode: "BRL", dialCode: "+55", name: "Brésil" },
  { code: "AE", currencyCode: "AED", dialCode: "+971", name: "Émirats arabes unis" },
  { code: "SA", currencyCode: "SAR", dialCode: "+966", name: "Arabie saoudite" },
  { code: "TR", currencyCode: "TRY", dialCode: "+90", name: "Turquie" },
  { code: "IN", currencyCode: "INR", dialCode: "+91", name: "Inde" },
  { code: "CN", currencyCode: "CNY", dialCode: "+86", name: "Chine" },
  { code: "JP", currencyCode: "JPY", dialCode: "+81", name: "Japon" },
];

export function countryFlag(countryCode: string): string {
  const normalized = countryCode.toUpperCase();
  return `${String.fromCodePoint(127397 + normalized.charCodeAt(0))}${String.fromCodePoint(
    127397 + normalized.charCodeAt(1),
  )}`;
}
