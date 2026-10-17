import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import { allocateTontineNet } from "./tontine-allocation.js";
import { decodeExactLedgerMagnitude } from "../ledger/exact-ledger-precision.js";

export interface TontineReceiptSnapshot {
  payoutReference: string;
  tontineReference: string;
  roundNumber: number;
  grossAmount: string;
  feeAmount: string;
  taxAmount: string;
  netAmount: string;
  allocationBps: number;
  amountReceived: string;
  ledgerTransactionId: string;
  paidAt: string;
  allocationPolicy?: "LARGEST_REMAINDER_V1" | "EXACT_FRACTIONAL_V1";
  amountReceivedFractionalAtoms?: number;
  allocationShares?: number[];
  allocationIndex?: number;
}

export function parseTontineReceipt(value: unknown): TontineReceiptSnapshot {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Invalid tontine receipt");
  const data = value as Record<string, unknown>;
  for (const key of ["payoutReference", "tontineReference", "ledgerTransactionId"])
    if (typeof data[key] !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(data[key]))
      throw new Error("Invalid receipt reference");
  for (const key of ["grossAmount", "feeAmount", "taxAmount", "netAmount", "amountReceived"])
    if (typeof data[key] !== "string" || !/^(0|[1-9]\d{0,37})$/.test(data[key]))
      throw new Error("Invalid receipt amount");
  if (
    typeof data.roundNumber !== "number" ||
    !Number.isSafeInteger(data.roundNumber) ||
    data.roundNumber < 1 ||
    typeof data.allocationBps !== "number" ||
    !Number.isInteger(data.allocationBps) ||
    data.allocationBps < 1 ||
    data.allocationBps > 10000 ||
    typeof data.paidAt !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(data.paidAt) ||
    !Number.isFinite(Date.parse(data.paidAt)) ||
    new Date(data.paidAt).toISOString() !== data.paidAt
  )
    throw new Error("Invalid receipt distribution");
  const receipt = data as unknown as TontineReceiptSnapshot;
  let expected: string;
  if (data.allocationPolicy === undefined) {
    if (
      data.allocationShares !== undefined ||
      data.allocationIndex !== undefined ||
      data.amountReceivedFractionalAtoms !== undefined
    )
      throw new Error("Invalid legacy receipt allocation");
    const numerator = BigInt(receipt.netAmount) * BigInt(receipt.allocationBps);
    if (numerator % 10000n !== 0n) throw new Error("Unbalanced receipt amounts");
    expected = (numerator / 10000n).toString();
  } else if (data.allocationPolicy === "EXACT_FRACTIONAL_V1") {
    if (
      typeof data.amountReceivedFractionalAtoms !== "number" ||
      data.allocationShares !== undefined ||
      data.allocationIndex !== undefined
    )
      throw new Error("Invalid exact receipt allocation");
    const exact = decodeExactLedgerMagnitude({
      amount: receipt.amountReceived,
      fractionalAtoms: data.amountReceivedFractionalAtoms,
    });
    if (
      BigInt(exact.numerator) <= 0n ||
      BigInt(exact.numerator) * 10000n !==
        BigInt(receipt.netAmount) * BigInt(receipt.allocationBps) * BigInt(exact.denominator)
    )
      throw new Error("Unbalanced exact receipt amount");
    expected = receipt.amountReceived;
  } else {
    if (
      data.allocationPolicy !== "LARGEST_REMAINDER_V1" ||
      data.amountReceivedFractionalAtoms !== undefined ||
      !Array.isArray(data.allocationShares) ||
      !Number.isSafeInteger(data.allocationIndex) ||
      (data.allocationIndex as number) < 0 ||
      data.allocationShares[data.allocationIndex as number] !== receipt.allocationBps
    )
      throw new Error("Invalid receipt allocation proof");
    const credits = allocateTontineNet(
      BigInt(receipt.netAmount),
      data.allocationShares as number[],
      true,
    );
    const credit = credits[data.allocationIndex as number];
    if (credit === undefined) throw new Error("Missing receipt allocation");
    expected = credit;
  }
  if (
    BigInt(receipt.grossAmount) !==
      BigInt(receipt.netAmount) + BigInt(receipt.feeAmount) + BigInt(receipt.taxAmount) ||
    BigInt(receipt.netAmount) <= 0n ||
    (data.allocationPolicy !== "EXACT_FRACTIONAL_V1" && BigInt(receipt.amountReceived) <= 0n) ||
    receipt.amountReceived !== expected
  )
    throw new Error("Unbalanced receipt amounts");
  return receipt;
}

export function formatReceiptAmount(amount: string, currency: string): string {
  const digits =
    new Intl.NumberFormat("fr-FR", { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  const padded = amount.padStart(digits + 1, "0");
  const whole = digits === 0 ? padded : padded.slice(0, -digits);
  const fraction = digits === 0 ? "" : `,${padded.slice(-digits)}`;
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ")}${fraction} ${currency}`;
}

export function formatExactReceiptAmount(
  amount: string,
  fractionalAtoms: number,
  currency: string,
): string {
  decodeExactLedgerMagnitude({ amount, fractionalAtoms });
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Invalid receipt currency");
  const digits =
    new Intl.NumberFormat("fr-FR", { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  const encoded = (BigInt(amount) * 10000n + BigInt(fractionalAtoms))
    .toString()
    .padStart(digits + 5, "0");
  const whole = encoded.slice(0, -(digits + 4));
  let fraction = encoded.slice(-(digits + 4));
  while (fraction.length > digits && fraction.endsWith("0")) fraction = fraction.slice(0, -1);
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ")}${fraction ? `,${fraction}` : ""} ${currency}`;
}

/** Render immutable financial evidence; never invent a legal invoice number. */
export async function renderTontineReceiptPdf(input: {
  publicReference: string;
  currencyCode: string;
  countryCode: string;
  sourceSnapshotHash: string;
  sourceSnapshot: unknown;
}): Promise<Buffer> {
  const receipt = parseTontineReceipt(input.sourceSnapshot);
  if (payoutSnapshotHash(input.sourceSnapshot) !== input.sourceSnapshotHash)
    throw new Error("Receipt document integrity check failed");
  if (
    !/^[A-Za-z0-9_-]{1,80}$/.test(input.publicReference) ||
    !/^[A-Z]{3}$/.test(input.currencyCode) ||
    !/^[A-Z]{2}$/.test(input.countryCode) ||
    !/^[a-f0-9]{64}$/.test(input.sourceSnapshotHash)
  )
    throw new Error("Invalid receipt document metadata");
  const pdf = await PDFDocument.create();
  pdf.setTitle("Reçu de distribution Tontine Mansa");
  pdf.setAuthor("Mansa");
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.09, 0.1),
    muted = rgb(0.36, 0.38, 0.4);
  page.drawText("MANSA", { x: 48, y: 786, font: bold, size: 20, color: ink });
  page.drawText("Reçu de distribution Tontine", {
    x: 48,
    y: 752,
    font: bold,
    size: 17,
    color: ink,
  });
  page.drawText("Distribution confirmée dans le Ledger Mansa", {
    x: 48,
    y: 728,
    font: regular,
    size: 10,
    color: muted,
  });
  page.drawLine({
    start: { x: 48, y: 709 },
    end: { x: 547, y: 709 },
    color: rgb(0.8, 0.8, 0.8),
    thickness: 0.6,
  });
  const money = (amount: string) => formatReceiptAmount(amount, input.currencyCode);
  let received = money(receipt.amountReceived);
  if (receipt.allocationPolicy === "EXACT_FRACTIONAL_V1") {
    if (receipt.amountReceivedFractionalAtoms === undefined)
      throw new Error("Missing receipt fraction");
    received = formatExactReceiptAmount(
      receipt.amountReceived,
      receipt.amountReceivedFractionalAtoms,
      input.currencyCode,
    );
  }
  const facts: [string, string][] = [
    ["Référence du reçu", input.publicReference],
    ["Tontine", receipt.tontineReference],
    ["Tour", String(receipt.roundNumber)],
    ["Versement", receipt.payoutReference],
    ["Confirmé le (UTC)", receipt.paidAt.replace("T", " ").replace(".000Z", " UTC")],
    ["Pays / devise", `${input.countryCode} / ${input.currencyCode}`],
    ["Montant brut du tour", money(receipt.grossAmount)],
    ["Frais du tour", money(receipt.feeAmount)],
    ["Taxes du tour", money(receipt.taxAmount)],
    ["Montant net du tour", money(receipt.netAmount)],
    ["Votre répartition", `${String(receipt.allocationBps / 100).replace(".", ",")} %`],
    ["Montant reçu sur votre wallet", received],
    ["Transaction Ledger", receipt.ledgerTransactionId],
  ];
  let y = 681;
  for (const [label, value] of facts) {
    page.drawText(label, { x: 48, y, font: regular, size: 9, color: muted });
    const font = label === "Montant reçu sur votre wallet" ? bold : regular;
    const size = Math.min(10, 290 / Math.max(1, font.widthOfTextAtSize(value, 1)));
    page.drawText(value, { x: 252, y, font, size, color: ink });
    y -= 34;
  }
  page.drawText("Les frais et taxes affichés concernent le tour complet, avant répartition.", {
    x: 48,
    y: 183,
    font: regular,
    size: 9,
    color: muted,
  });
  page.drawText("Ce reçu atteste un versement interne. Il ne constitue pas une facture fiscale.", {
    x: 48,
    y: 165,
    font: regular,
    size: 9,
    color: muted,
  });
  page.drawText("Empreinte du justificatif", { x: 48, y: 99, font: bold, size: 8, color: muted });
  page.drawText(input.sourceSnapshotHash, { x: 48, y: 82, font: regular, size: 7, color: muted });
  page.drawText("Mansa - Reçu personnel", { x: 48, y: 42, font: regular, size: 8, color: muted });
  page.drawText("1 / 1", { x: 522, y: 42, font: regular, size: 8, color: muted });
  return Buffer.from(await pdf.save());
}
