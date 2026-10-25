import { readFile } from "node:fs/promises";
import { ConflictException } from "@nestjs/common";
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { serializePaymentReceipt } from "../payment/payment-receipt.js";
import type { serializeTransferReceipt } from "../transfer/transfer-receipt.js";
import { statementHumanDate } from "./wallet-statement-portrait-pdf.js";
import { embedReceiptUnicodeFonts, receiptUnicodeText } from "./receipt-unicode-fonts.js";

export const OPERATION_RECEIPT_PDF_TEMPLATE = "operation-receipt-copy-pdf-v1";
export const OPERATION_RECEIPT_UNICODE_PDF_TEMPLATE = "operation-receipt-copy-unicode-pdf-v2";
type Receipt =
  | { kind: "PAYMENT"; value: ReturnType<typeof serializePaymentReceipt> }
  | { kind: "TRANSFER"; value: ReturnType<typeof serializeTransferReceipt> };
function money(value: string, code: string): string {
  if (!/^(0|[1-9]\d{0,18})$/.test(value) || !/^[A-Z]{3}$/.test(code))
    throw new ConflictException("Invalid receipt amount");
  const digits =
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: code }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  const padded = value.padStart(digits + 1, "0");
  const whole = digits === 0 ? padded : padded.slice(0, -digits);
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ")}${digits === 0 ? "" : `,${padded.slice(-digits)}`}`;
}
export { money as formatOperationReceiptAmount };
function wrap(value: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const char of value.replaceAll("\r\n", "\n").replaceAll("\r", "\n")) {
    if (char === "\n") {
      lines.push(line);
      line = "";
      continue;
    }
    if (line && font.widthOfTextAtSize(line + char, size) > width) {
      lines.push(line);
      line = "";
    }
    line += char;
  }
  lines.push(line);
  return lines;
}
/** A consultation copy of an authorized issued receipt, not a new official issuance or archive. */
export async function renderOperationReceiptPdf(input: Receipt): Promise<Buffer> {
  return renderReceipt(input, false);
}

export async function renderUnicodeOperationReceiptPdf(input: Receipt): Promise<Buffer> {
  return renderReceipt(input, true);
}

async function renderReceipt(input: Receipt, unicode: boolean): Promise<Buffer> {
  // Capture before I/O; caller mutation cannot switch content partway through a download.
  const source = structuredClone(input),
    receipt = source.value;
  const operationReference =
    source.kind === "PAYMENT" ? source.value.paymentReference : source.value.transferReference;
  const tax = source.kind === "TRANSFER" ? source.value.taxAmount : "0";
  const expectedVerification = source.kind === "PAYMENT" ? "payment" : "transfer";
  if (
    !new RegExp(`^mansa://${expectedVerification}-receipts/verify/[A-Za-z0-9_-]{43}$`).test(
      receipt.verificationPayload,
    )
  )
    throw new ConflictException("Invalid receipt verification link");
  for (const value of [receipt.amount, receipt.feeAmount, receipt.totalAmount, tax])
    money(value, receipt.currencyCode);
  if (
    BigInt(receipt.amount) <= 0n ||
    BigInt(receipt.amount) + BigInt(receipt.feeAmount) + BigInt(tax) !==
      BigInt(receipt.totalAmount) ||
    receipt.status !== "ISSUED" ||
    !/^[A-Za-z0-9_-]{1,50}$/.test(receipt.reference) ||
    !/^[A-Za-z0-9_-]{1,50}$/.test(operationReference) ||
    !/^[A-Z]{2}$/.test(receipt.countryCode)
  )
    throw new ConflictException("Inconsistent issued receipt");
  const issued = new Date(receipt.issuedAt);
  if (!Number.isFinite(issued.getTime())) throw new ConflictException("Invalid receipt date");
  const pdf = await PDFDocument.create();
  pdf.setTitle(
    source.kind === "PAYMENT"
      ? "Reçu de paiement Mansa - copie de consultation"
      : "Reçu de transfert Mansa - copie de consultation",
  );
  pdf.setAuthor("Mansa");
  const template = unicode
    ? OPERATION_RECEIPT_UNICODE_PDF_TEMPLATE
    : OPERATION_RECEIPT_PDF_TEMPLATE;
  pdf.setProducer(`Mansa ${template}`);
  pdf.setCreator("Mansa");
  pdf.setCreationDate(issued);
  pdf.setModificationDate(issued);
  pdf.setSubject(
    "Copie de consultation non signée. Ne constitue pas une nouvelle émission officielle.",
  );
  const { regular, bold } = unicode
    ? await embedReceiptUnicodeFonts(pdf)
    : {
        regular: await pdf.embedFont(StandardFonts.Helvetica),
        bold: await pdf.embedFont(StandardFonts.HelveticaBold),
      };
  const logo = await pdf.embedPng(
    await readFile(new URL("./assets/mansa-statement-mark-v4.png", import.meta.url)),
  );
  const width = 595.28,
    height = 841.89,
    left = 44,
    right = width - left;
  const ink = rgb(0.094, 0.102, 0.11),
    muted = rgb(0.39, 0.41, 0.43),
    rule = rgb(0.89, 0.9, 0.91);
  let page = pdf.addPage([width, height]);
  const draw = (
    x: number,
    y: number,
    value: string,
    size = 10,
    heavy = false,
    gray = false,
    end = false,
  ) => {
    const font = heavy ? bold : regular;
    if (unicode) value = receiptUnicodeText(value, font);
    page.drawText(value, {
      x: end ? x - font.widthOfTextAtSize(value, size) : x,
      y,
      size,
      font,
      color: gray ? muted : ink,
    });
  };
  const hr = (y: number) => {
    page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.55, color: rule });
  };
  const header = () => {
    page.drawImage(logo, { x: 32, y: 753, width: 49, height: 57 });
    draw(91, 777, "MANSA", 15, true);
    draw(right, 783, "COPIE DE CONSULTATION", 7, false, true, true);
    draw(
      right,
      768,
      receipt.environment === "PRODUCTION"
        ? "Non signée - non archivée"
        : "Environnement de test - Non signée",
      8,
      false,
      true,
      true,
    );
  };
  const facts: [string, string][] =
    source.kind === "PAYMENT"
      ? [
          ["Commerçant", source.value.merchant.tradeName],
          ["Payeur", source.value.payerMasked],
          [
            "Statut du paiement",
            source.value.paymentStatus === "COMPLETED" ? "Terminé" : source.value.paymentStatus,
          ],
        ]
      : [
          ["Expéditeur", source.value.senderMasked],
          ["Destinataire", source.value.recipientMasked],
          [
            "Statut du transfert",
            source.value.transferStatus === "COMPLETED" ? "Terminé" : source.value.transferStatus,
          ],
        ];
  if (source.kind === "TRANSFER" && source.value.message)
    facts.push(["Message", source.value.message]);
  if (unicode) for (const fact of facts) fact[1] = receiptUnicodeText(fact[1], regular);
  const time = issued
    .toISOString()
    .slice(11, 23)
    .replace(/:00\.000$/, "")
    .replace(/\.000$/, "");
  // Never silently drop or transliterate a recipient or merchant identity.
  try {
    for (const [, value] of facts) regular.encodeText(value.replace(/[\r\n]/g, ""));
  } catch {
    throw new ConflictException(
      "La police PDF ne couvre pas ce texte. Le reçu reste consultable dans l’application.",
    );
  }
  header();
  draw(left, 710, source.kind === "PAYMENT" ? "Reçu de paiement" : "Reçu de transfert", 26, true);
  draw(left, 683, `${statementHumanDate(issued.toISOString())} à ${time} UTC`, 10, false, true);
  const panelWidth = right - left;
  page.drawSvgPath(
    [
      "M",
      12,
      0,
      "H",
      panelWidth - 12,
      "Q",
      panelWidth,
      0,
      panelWidth,
      12,
      "V",
      88,
      "Q",
      panelWidth,
      100,
      panelWidth - 12,
      100,
      "H",
      12,
      "Q",
      0,
      100,
      0,
      88,
      "V",
      12,
      "Q",
      0,
      0,
      12,
      0,
      "Z",
    ]
      .map(String)
      .join(" "),
    { x: left, y: 648, color: rgb(0.96, 0.965, 0.97) },
  );
  draw(left + 20, 621, "Total payé", 10, false, true);
  const total = money(receipt.totalAmount, receipt.currencyCode);
  const size = bold.widthOfTextAtSize(total, 32) < 400 ? 32 : 18;
  draw(left + 20, 578, total, size, true);
  draw(right - 20, 579, receipt.currencyCode, 10, false, true, true);
  const amounts: [string, string][] = [
    ["Montant", receipt.amount],
    ["Frais", receipt.feeAmount],
  ];
  if (source.kind === "TRANSFER") amounts.push(["Taxes", tax]);
  let y = 517;
  for (const [label, amount] of amounts) {
    draw(left, y, label, 10, false, true);
    draw(right, y, money(amount, receipt.currencyCode), 11, false, false, true);
    y -= 25;
  }
  hr(y + 8);
  y -= 27;
  for (const [label, value] of facts) {
    const lines = wrap(value, regular, 10, right - 210);
    const required = Math.max(31, lines.length * 13 + 16);
    if (y - required < 105) {
      page = pdf.addPage([width, height]);
      header();
      draw(left, 710, "Détails du reçu - suite", 20, true);
      y = 675;
    }
    // Long messages paginate line by line rather than overflowing a single page.
    draw(left, y, label, 9, false, true);
    for (const part of lines) {
      if (y < 105) {
        page = pdf.addPage([width, height]);
        header();
        y = 710;
      }
      draw(210, y, part, 10);
      y -= 13;
    }
    y -= 16;
  }
  page = pdf.addPage([width, height]);
  header();
  draw(left, 710, "Informations du reçu", 22, true);
  draw(left, 684, "Traçabilité - Annexe", 11, false, true);
  y = 640;
  const details: [string, string][] = [
    ["Référence du reçu", receipt.reference],
    ["Opération", operationReference],
    ["Émission du reçu UTC", issued.toISOString()],
    ["Pays / devise", `${receipt.countryCode} / ${receipt.currencyCode}`],
    ["Modèle de copie", template],
  ];
  if (source.kind === "PAYMENT")
    details.push(["Référence commerçant", source.value.merchant.reference]);
  if (source.kind === "TRANSFER" && source.value.completedAt)
    details.push(["Fin du transfert UTC", new Date(source.value.completedAt).toISOString()]);
  for (const [label, value] of details) {
    draw(left, y, label, 9, false, true);
    y -= 19;
    for (const part of wrap(value, regular, 9, right - left)) {
      draw(left, y, part, 9);
      y -= 13;
    }
    y -= 20;
  }
  draw(
    left,
    145,
    "Cette copie est produite depuis le reçu accessible dans l’application.",
    8,
    false,
    true,
  );
  draw(
    left,
    129,
    "Elle n’est ni signée ni archivée comme un nouveau document officiel.",
    8,
    false,
    true,
  );
  const pages = pdf.getPages();
  draw(left, 191, "Vérifier ce reçu dans Mansa", 10, true);
  const link = pdf.context.register(
    pdf.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: [left, 187, left + 220, 206],
      Border: [0, 0, 0],
      A: { Type: "Action", S: "URI", URI: PDFString.of(receipt.verificationPayload) },
    }),
  );
  page.node.set(PDFName.of("Annots"), pdf.context.obj([link]));
  pages.forEach((p, i) => {
    page = p;
    hr(66);
    draw(left, 46, "Copie de consultation Mansa - Non signée", 8, false, true);
    draw(right, 46, `${String(i + 1)} / ${String(pages.length)}`, 8, false, true, true);
  });
  return Buffer.from(await pdf.save());
}
