import { ConflictException } from "@nestjs/common";

export interface SubscriptionTaxConfiguration {
  rateBps: number;
  included: boolean;
  jurisdiction: string;
  legalApprovalReference: string;
}

export function parseSubscriptionTaxConfiguration(
  value: unknown,
): SubscriptionTaxConfiguration | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "object" || Array.isArray(value))
    throw new ConflictException("Subscription tax configuration is invalid");
  const tax = value as Record<string, unknown>;
  const rateBps = tax.rateBps;
  if (
    typeof rateBps !== "number" ||
    !Number.isInteger(rateBps) ||
    typeof tax.included !== "boolean" ||
    typeof tax.jurisdiction !== "string" ||
    typeof tax.legalApprovalReference !== "string" ||
    rateBps < 0 ||
    rateBps > 100_000 ||
    tax.jurisdiction.trim() === "" ||
    tax.legalApprovalReference.trim() === ""
  )
    throw new ConflictException("Subscription tax configuration is invalid");
  return {
    rateBps,
    included: tax.included,
    jurisdiction: tax.jurisdiction.trim(),
    legalApprovalReference: tax.legalApprovalReference.trim(),
  };
}

export function calculateSubscriptionTax(baseAmount: bigint, configuration: unknown) {
  const tax = parseSubscriptionTaxConfiguration(configuration);
  if (tax === null || tax.rateBps === 0)
    return { subtotalAmount: baseAmount, taxAmount: 0n, totalAmount: baseAmount, tax };
  if (tax.included) {
    const taxAmount = (baseAmount * BigInt(tax.rateBps)) / BigInt(10_000 + tax.rateBps);
    return { subtotalAmount: baseAmount - taxAmount, taxAmount, totalAmount: baseAmount, tax };
  }
  const taxAmount = (baseAmount * BigInt(tax.rateBps)) / 10_000n;
  return { subtotalAmount: baseAmount, taxAmount, totalAmount: baseAmount + taxAmount, tax };
}
