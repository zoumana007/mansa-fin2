import { formatMinorAmount } from "@mansa/mobile-ui/money";

export interface ExactMinorAmount {
  version: 1;
  unit: "MINOR_UNIT";
  numerator: string;
  denominator: string;
}

/** Internal atoms, never a rail authorization or a rounded monetary Number. */
export function exactMinorAtoms(value: unknown): bigint {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Montant comptable exact invalide.");
  const item = value as Record<string, unknown>;
  if (
    item.version !== 1 ||
    item.unit !== "MINOR_UNIT" ||
    typeof item.numerator !== "string" ||
    !/^(0|-?[1-9]\d{0,79})$/.test(item.numerator) ||
    typeof item.denominator !== "string" ||
    !/^[1-9]\d{0,4}$/.test(item.denominator)
  )
    throw new Error("Précision comptable inconnue.");
  const numerator = BigInt(item.numerator),
    denominator = BigInt(item.denominator);
  if (10000n % denominator !== 0n) throw new Error("Précision comptable non représentable.");
  let a = numerator < 0n ? -numerator : numerator,
    b = denominator;
  while (b !== 0n) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  if (a !== 1n) throw new Error("Montant comptable non canonique.");
  return numerator * (10000n / denominator);
}

export function formatWalletAmount(
  whole: string,
  currency: string,
  exact?: ExactMinorAmount,
): string {
  if (exact === undefined) return formatMinorAmount(whole, currency);
  const atoms = exactMinorAtoms(exact),
    magnitude = atoms < 0n ? -atoms : atoms;
  const formatted = formatMinorAmount(
    (magnitude / 10000n).toString(),
    currency,
    Number(magnitude % 10000n),
  );
  return atoms < 0n ? `−${formatted}` : formatted;
}

export function assertExactProjection(whole: string, exact: ExactMinorAmount) {
  const atoms = exactMinorAtoms(exact);
  const floor = atoms >= 0n ? atoms / 10000n : (atoms - 9999n) / 10000n;
  if (!/^(0|-?[1-9]\d*)$/.test(whole) || BigInt(whole) !== floor)
    throw new Error("Projection comptable incohérente.");
  return atoms;
}
