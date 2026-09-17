import type { ClientSession } from "./client-session";

export interface ClientCashAgent {
  publicReference: string;
  type: "STANDARD" | "PREMIUM" | "PARTNER_BRANCH" | "MANSA_BRANCH";
  status: "ACTIVE";
  countryCode: string;
  activatedAt: string | null;
  displayName: null;
  address: null;
  city: null;
  coordinates: null;
}

export interface ClientCashAgentDirectory {
  wallet: {
    id: string;
    countryCode: string;
    currencyCode: string;
    environment: string;
  };
  agents: ClientCashAgent[];
  locationDataAvailable: boolean;
}

export interface ClientCashFeeQuote {
  operationType: "DEPOSIT" | "WITHDRAWAL";
  currencyCode: string;
  amount: string;
  feeAmount: string;
  totalCustomerDebit: string;
  ruleVersion: number;
  effectiveFrom: string;
  effectiveTo: string | null;
}

type Fetcher = typeof fetch;

async function parseResponse<T>(response: Response, fallback: string): Promise<T> {
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : fallback;
    throw new Error(message);
  }
  return payload as T;
}

export function listClientCashAgents(
  session: ClientSession,
  fetcher: Fetcher = fetch,
): Promise<ClientCashAgentDirectory> {
  return fetcher(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/client/cash/wallets/${encodeURIComponent(session.payerWalletId)}/agents`,
    { headers: { authorization: `Bearer ${session.accessToken}` } },
  ).then((response) =>
    parseResponse<ClientCashAgentDirectory>(response, "Réseau Cash indisponible."),
  );
}

export function quoteClientCashFee(
  session: ClientSession,
  operationType: "DEPOSIT" | "WITHDRAWAL",
  amount: string,
  fetcher: Fetcher = fetch,
): Promise<ClientCashFeeQuote> {
  return fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}/v1/client/cash/fee-quotes`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ walletId: session.payerWalletId, operationType, amount }),
  }).then((response) =>
    parseResponse<ClientCashFeeQuote>(response, "Devis de frais indisponible."),
  );
}

export function cashAmountToMinor(value: string, currencyCode: string): string {
  const normalized = value.trim().replaceAll(" ", "").replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) throw new Error("Saisissez un montant valide.");
  let fractionDigits: number;
  try {
    fractionDigits =
      new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: currencyCode,
      }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    fractionDigits = 2;
  }
  const [whole = "0", fraction = ""] = normalized.split(".");
  if (fraction.length > fractionDigits)
    throw new Error("Ce montant contient trop de décimales pour cette devise.");
  const scale = 10n ** BigInt(fractionDigits);
  const minor =
    BigInt(whole) * scale +
    BigInt((fraction + "0".repeat(fractionDigits)).slice(0, fractionDigits) || "0");
  if (minor <= 0n) throw new Error("Le montant doit être supérieur à zéro.");
  return minor.toString();
}
