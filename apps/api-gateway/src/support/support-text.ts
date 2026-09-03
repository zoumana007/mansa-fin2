import { BadRequestException } from "@nestjs/common";

export function normalizeSupportText(
  value: string,
  field: string,
  minimum: number,
  maximum: number,
): string {
  const normalized = value.trim();
  // Count Unicode code points, like class-validator's Length constraint.
  const length = Array.from(normalized).length;
  if (length < minimum || length > maximum) {
    throw new BadRequestException(
      `${field} must contain ${String(minimum)} to ${String(maximum)} characters`,
    );
  }
  return normalized;
}
