import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { createHash } from "node:crypto";
import { formatReceiptAmount } from "./tontine-receipt-pdf.js";

export interface ContributionReceiptSnapshot {
  contributionReference: string;
  tontineReference: string;
  amountBase: string;
  feeAmount: string;
  taxAmount: string;
  totalAmount: string;
  ledgerTransactionId: string;
}
/** Preserve the original ordered SHA-256 used when cotisation documents were created. */
export function contributionReceiptSnapshot(value: unknown): ContributionReceiptSnapshot {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Invalid contribution receipt");
  const row = value as Record<string, unknown>;
  for (const key of ["contributionReference", "tontineReference", "ledgerTransactionId"])
    if (typeof row[key] !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(row[key]))
      throw new Error("Invalid contribution reference");
  for (const key of ["amountBase", "feeAmount", "taxAmount", "totalAmount"])
    if (typeof row[key] !== "string" || !/^(0|[1-9]\d{0,18})$/.test(row[key]))
      throw new Error("Invalid contribution amount");
  const source = row as unknown as ContributionReceiptSnapshot;
  if (
    BigInt(source.amountBase) <= 0n ||
    BigInt(source.totalAmount) !==
      BigInt(source.amountBase) + BigInt(source.feeAmount) + BigInt(source.taxAmount)
  )
    throw new Error("Unbalanced contribution receipt");
  return {
    contributionReference: source.contributionReference,
    tontineReference: source.tontineReference,
    amountBase: source.amountBase,
    feeAmount: source.feeAmount,
    taxAmount: source.taxAmount,
    totalAmount: source.totalAmount,
    ledgerTransactionId: source.ledgerTransactionId,
  };
}
export function contributionReceiptHash(value: ContributionReceiptSnapshot) {
  return createHash("sha256")
    .update(JSON.stringify(contributionReceiptSnapshot(value)))
    .digest("hex");
}
export async function renderContributionReceiptPdf(input: {
  publicReference: string;
  countryCode: string;
  currencyCode: string;
  sourceSnapshot: unknown;
  sourceSnapshotHash: string;
  confirmedAt: string;
}): Promise<Buffer> {
  const source = contributionReceiptSnapshot(input.sourceSnapshot);
  if (
    contributionReceiptHash(source) !== input.sourceSnapshotHash ||
    !/^fnd_[A-Za-z0-9_-]{1,45}$/.test(input.publicReference) ||
    !/^[A-Z]{2}$/.test(input.countryCode) ||
    !/^[A-Z]{3}$/.test(input.currencyCode) ||
    !Number.isFinite(Date.parse(input.confirmedAt)) ||
    new Date(input.confirmedAt).toISOString() !== input.confirmedAt
  )
    throw new Error("Contribution receipt integrity check failed");
  const pdf = await PDFDocument.create();
  pdf.setTitle("Reçu de cotisation Tontine Mansa");
  pdf.setAuthor("Mansa");
  const page = pdf.addPage([595.28, 841.89]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.09, 0.1),
    muted = rgb(0.36, 0.38, 0.4);
  page.drawText("MANSA", { x: 48, y: 786, font: bold, size: 20, color: ink });
  page.drawText("Reçu de cotisation Tontine", { x: 48, y: 752, font: bold, size: 17, color: ink });
  page.drawText("Paiement confirmé depuis votre wallet Mansa", {
    x: 48,
    y: 728,
    font,
    size: 10,
    color: muted,
  });
  const facts: [string, string][] = [
    ["Référence du reçu", input.publicReference],
    ["Tontine", source.tontineReference],
    ["Cotisation", source.contributionReference],
    ["Confirmée le (UTC)", input.confirmedAt.replace("T", " ").replace("Z", " UTC")],
    ["Pays / devise", `${input.countryCode} / ${input.currencyCode}`],
    ["Cotisation affectée au groupe", formatReceiptAmount(source.amountBase, input.currencyCode)],
    ["Frais", formatReceiptAmount(source.feeAmount, input.currencyCode)],
    ["Taxes", formatReceiptAmount(source.taxAmount, input.currencyCode)],
    ["Total débité", formatReceiptAmount(source.totalAmount, input.currencyCode)],
    ["Transaction Ledger", source.ledgerTransactionId],
  ];
  let y = 681;
  for (const [label, value] of facts) {
    page.drawText(label, { x: 48, y, font, size: 9, color: muted });
    const face = label === "Total débité" ? bold : font;
    const size = Math.min(10, 290 / Math.max(1, face.widthOfTextAtSize(value, 1)));
    page.drawText(value, { x: 252, y, font: face, size, color: ink });
    y -= 34;
  }
  page.drawText("Ce reçu atteste un paiement interne. Il ne constitue pas une facture fiscale.", {
    x: 48,
    y: 220,
    font,
    size: 9,
    color: muted,
  });
  page.drawText("Empreinte du justificatif", { x: 48, y: 99, font: bold, size: 8, color: muted });
  page.drawText(input.sourceSnapshotHash, { x: 48, y: 82, font, size: 7, color: muted });
  page.drawText("Mansa - Reçu personnel", { x: 48, y: 42, font, size: 8, color: muted });
  page.drawText("1 / 1", { x: 522, y: 42, font, size: 8, color: muted });
  return Buffer.from(await pdf.save());
}
