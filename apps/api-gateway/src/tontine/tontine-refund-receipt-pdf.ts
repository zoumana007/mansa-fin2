import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { payoutSnapshotHash } from "./tontine-payout-policy.js";
import { formatReceiptAmount } from "./tontine-receipt-pdf.js";

export interface TontineRefundReceipt {
  version: 1;
  kind: "TONTINE_REFUND";
  settlementReference: string;
  refundReference: string;
  contributionReference: string;
  tontineReference: string;
  roundNumber: number;
  amountReceived: string;
  refundedFees: "0";
  refundedTaxes: "0";
  walletReference: string;
  paidAt: string;
}
export function parseTontineRefundReceipt(value: unknown): TontineRefundReceipt {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Invalid refund receipt");
  const row = value as Record<string, unknown>;
  for (const key of [
    "settlementReference",
    "refundReference",
    "contributionReference",
    "tontineReference",
    "walletReference",
  ])
    if (typeof row[key] !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(row[key]))
      throw new Error("Invalid refund receipt reference");
  if (
    row.version !== 1 ||
    row.kind !== "TONTINE_REFUND" ||
    typeof row.amountReceived !== "string" ||
    !/^[1-9]\d{0,18}$/.test(row.amountReceived) ||
    row.refundedFees !== "0" ||
    row.refundedTaxes !== "0" ||
    typeof row.roundNumber !== "number" ||
    !Number.isSafeInteger(row.roundNumber) ||
    row.roundNumber < 1 ||
    typeof row.paidAt !== "string" ||
    !Number.isFinite(Date.parse(row.paidAt)) ||
    new Date(row.paidAt).toISOString() !== row.paidAt
  )
    throw new Error("Invalid refund receipt amounts or date");
  return row as unknown as TontineRefundReceipt;
}

/** Personal internal payment proof, never a legal invoice number. */
export async function renderTontineRefundReceiptPdf(input: {
  publicReference: string;
  currencyCode: string;
  countryCode: string;
  sourceSnapshot: unknown;
  sourceSnapshotHash: string;
}): Promise<Buffer> {
  const receipt = parseTontineRefundReceipt(input.sourceSnapshot);
  if (
    payoutSnapshotHash(input.sourceSnapshot) !== input.sourceSnapshotHash ||
    !/^fnd_[A-Za-z0-9_-]{1,45}$/.test(input.publicReference) ||
    !/^[A-Z]{3}$/.test(input.currencyCode) ||
    !/^[A-Z]{2}$/.test(input.countryCode)
  )
    throw new Error("Refund receipt document integrity check failed");
  const pdf = await PDFDocument.create();
  pdf.setTitle("Reçu de remboursement Tontine Mansa");
  pdf.setAuthor("Mansa");
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.09, 0.1),
    muted = rgb(0.36, 0.38, 0.4);
  page.drawText("MANSA", { x: 48, y: 786, font: bold, size: 20, color: ink });
  page.drawText("Reçu de remboursement Tontine", {
    x: 48,
    y: 752,
    font: bold,
    size: 17,
    color: ink,
  });
  page.drawText("Principal crédité sur votre wallet Mansa", {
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
  const facts: [string, string][] = [
    ["Référence du reçu", input.publicReference],
    ["Tontine", receipt.tontineReference],
    ["Tour d'origine", String(receipt.roundNumber)],
    ["Règlement", receipt.settlementReference],
    ["Dossier de remboursement", receipt.refundReference],
    ["Cotisation d'origine", receipt.contributionReference],
    ["Confirmé le (UTC)", receipt.paidAt.replace("T", " ").replace("Z", " UTC")],
    ["Pays / devise", `${input.countryCode} / ${input.currencyCode}`],
    ["Principal remboursé", formatReceiptAmount(receipt.amountReceived, input.currencyCode)],
    ["Frais / taxes remboursés", "0 / 0"],
    ["Wallet crédité", receipt.walletReference],
  ];
  let y = 681;
  for (const [label, value] of facts) {
    page.drawText(label, { x: 48, y, font: regular, size: 9, color: muted });
    const font = label === "Principal remboursé" ? bold : regular;
    const size = Math.min(10, 290 / Math.max(1, font.widthOfTextAtSize(value, 1)));
    page.drawText(value, { x: 252, y, font, size, color: ink });
    y -= 34;
  }
  page.drawText("Les frais et taxes de la cotisation ne sont pas remboursés.", {
    x: 48,
    y: 220,
    font: regular,
    size: 9,
    color: muted,
  });
  page.drawText("Ce reçu atteste un crédit interne. Il ne constitue pas une facture fiscale.", {
    x: 48,
    y: 202,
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
