import { BadRequestException } from "@nestjs/common";

/** Postal fields shared by Control and client billing forms. */
export function normalizeBillingAddress(
  value: unknown,
  countryCode: string,
): Record<string, string> {
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new BadRequestException("Invalid billing country");
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new BadRequestException("A postal billing address is required");
  const input = value as Record<string, unknown>;
  const result: Record<string, string> = {};
  for (const field of ["street", "city", "postalCode"] as const) {
    const raw = input[field];
    if (raw !== undefined && typeof raw !== "string")
      throw new BadRequestException(`Invalid billing address ${field}`);
    const text = typeof raw === "string" ? raw.trim() : "";
    if (
      (field !== "postalCode" && text.length === 0) ||
      text.length > 250 ||
      Array.from(text).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
    )
      throw new BadRequestException(`Invalid billing address ${field}`);
    result[field] = text;
  }
  if (input.countryCode !== undefined && input.countryCode !== countryCode)
    throw new BadRequestException("Billing address country does not match profile country");
  result.countryCode = countryCode;
  return result;
}
