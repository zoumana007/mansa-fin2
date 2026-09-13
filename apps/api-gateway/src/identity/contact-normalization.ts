import { parsePhoneNumberFromString } from "libphonenumber-js";
import type { CountryCode } from "libphonenumber-js";

export function normalizePhoneContact(value: string, defaultCountryCode?: string): string | null {
  const parsed = parsePhoneNumberFromString(
    value.trim(),
    defaultCountryCode as CountryCode | undefined,
  );
  return parsed?.isValid() && parsed.number.startsWith("+") ? parsed.number : null;
}

export function normalizeEmailContact(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ? normalized : null;
}

export function maskVerificationContact(contact: string, contactType: "PHONE" | "EMAIL"): string {
  if (contactType === "EMAIL") {
    const [local = "", domain = ""] = contact.split("@");
    return `${local.slice(0, 1)}•••@${domain}`;
  }
  return `${contact.slice(0, 4)} •• •• ${contact.slice(-4)}`;
}
