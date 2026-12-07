import { majorAmountToMinor } from "./transfers";
import type { ClientWalletContext } from "./wallet";

// Storage bound for positive minor units, not a configurable product limit.
const signedMinorMaximum = "9223372036854775807";

export function financeMinorAmount(value: string, currency: string): string | null {
  const minor = majorAmountToMinor(value, currency);
  if (
    minor === null ||
    minor.length > signedMinorMaximum.length ||
    (minor.length === signedMinorMaximum.length && minor > signedMinorMaximum)
  )
    return null;
  return minor;
}

export function parseFinanceFundingWallet(value: unknown, walletId: string): ClientWalletContext {
  const invalid = () =>
    new Error("Le compte source actif n’est pas confirmé. Actualisez votre compte.");
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw invalid();
  const row = value as Record<string, unknown>;
  if (
    row.id !== walletId ||
    typeof row.currencyCode !== "string" ||
    !/^[A-Z]{3}$/u.test(row.currencyCode) ||
    typeof row.countryCode !== "string" ||
    !/^[A-Z]{2}$/u.test(row.countryCode) ||
    row.status !== "ACTIVE" ||
    typeof row.environment !== "string" ||
    row.environment.trim() === "" ||
    typeof row.publicReference !== "string" ||
    row.publicReference.trim() === ""
  )
    throw invalid();
  return {
    id: walletId,
    currencyCode: row.currencyCode,
    countryCode: row.countryCode,
    status: row.status,
    environment: row.environment,
    publicReference: row.publicReference,
  };
}

export function assertSavingsWalletScope(
  wallet: ClientWalletContext,
  vault: Pick<ClientWalletContext, "currencyCode" | "countryCode" | "environment">,
) {
  if (
    wallet.currencyCode !== vault.currencyCode ||
    wallet.countryCode !== vault.countryCode ||
    wallet.environment !== vault.environment
  )
    throw new Error(
      "Le compte source et le coffre ne sont pas dans la même devise ou le même environnement.",
    );
}
