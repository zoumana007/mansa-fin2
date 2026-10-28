import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import { validateBudgetExportSnapshot, type BudgetExportSnapshot } from "./budget-csv.js";
import { EXACT_LEDGER_SCALE } from "../ledger/exact-ledger-precision.js";
import {
  statementHumanAmount,
  statementHumanDate,
} from "../financial-document/wallet-statement-portrait-pdf.js";
import {
  embedReceiptUnicodeFonts,
  receiptUnicodeText,
} from "../financial-document/receipt-unicode-fonts.js";

export const BUDGET_PDF_TEMPLATE = "budget-private-pdf-v1";
export const BUDGET_PDF_MAX_PAGES = 128;
const scopeLabels: Record<string, string> = {
  CATEGORY: "Catégorie",
  PERIOD: "Période",
  MERCHANT: "Commerçant",
  PROJECT: "Projet",
  GROUP: "Groupe",
};

export function budgetPdfAmount(atoms: string, currency: string) {
  const digits =
    new Intl.NumberFormat("fr-FR", { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  if (!Number.isInteger(digits) || digits < 0 || digits > 4)
    throw new Error("Unsupported currency precision");
  return statementHumanAmount(atoms, digits);
}
function wrap(value: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const char of receiptUnicodeText(value, font).replace(/\r\n?|\n/g, " ")) {
    if (line !== "" && font.widthOfTextAtSize(line + char, size) > width) {
      const boundary = line.lastIndexOf(" ");
      if (boundary > 0) {
        lines.push(line.slice(0, boundary));
        line = line.slice(boundary + 1);
      } else {
        lines.push(line);
        line = "";
      }
    }
    line += char;
  }
  lines.push(line);
  return lines;
}

/** Private planning report. No new issuance, legal numbering or financial posting. */
export async function renderBudgetPdf(input: BudgetExportSnapshot): Promise<Buffer> {
  const snapshot = structuredClone(input);
  validateBudgetExportSnapshot(snapshot);
  const pdf = await PDFDocument.create();
  pdf.setTitle("Suivi du budget Mansa - copie privée");
  pdf.setSubject("Suivi budgétaire non signé. Ne constitue pas un relevé bancaire.");
  pdf.setAuthor("Mansa");
  pdf.setCreator("Mansa");
  pdf.setProducer(`Mansa ${BUDGET_PDF_TEMPLATE}`);
  pdf.setCreationDate(new Date(snapshot.calculatedAt));
  pdf.setModificationDate(new Date(snapshot.calculatedAt));
  const { regular, bold } = await embedReceiptUnicodeFonts(pdf);
  // This presentation pins the same approved asset as the existing document family.
  const logo = await pdf.embedPng(
    await readFile(
      new URL("../financial-document/assets/mansa-statement-mark-v4.png", import.meta.url),
    ),
  );
  const left = 44,
    right = 551.28,
    height = 841.89;
  const ink = rgb(0.09, 0.1, 0.11),
    muted = rgb(0.4, 0.42, 0.44),
    rule = rgb(0.89, 0.9, 0.91);
  let page = pdf.addPage([595.28, height]);
  const draw = (
    x: number,
    y: number,
    value: string,
    size = 9,
    heavy = false,
    gray = false,
    end = false,
  ) => {
    const font = heavy ? bold : regular;
    const safe = receiptUnicodeText(value, font);
    page.drawText(safe, {
      x: end ? x - font.widthOfTextAtSize(safe, size) : x,
      y,
      size,
      font,
      color: gray ? muted : ink,
    });
  };
  const hr = (y: number) => {
    page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.5, color: rule });
  };
  const brand = () => {
    page.drawImage(logo, { x: 34, y: 761, width: 38, height: 44 });
    draw(82, 779, "MANSA", 14, true);
    draw(right, 788, "SUIVI PRIVÉ", 8, false, true, true);
    draw(right, 771, "Non signé - non officiel", 8, false, true, true);
  };
  const newPage = () => {
    if (pdf.getPageCount() >= BUDGET_PDF_MAX_PAGES)
      throw new Error("Budget PDF exceeds page limit; CSV remains available");
    page = pdf.addPage([595.28, height]);
    brand();
  };
  const money = (atoms: string) => budgetPdfAmount(atoms, snapshot.currencyCode);
  const tableHeader = (y: number) => {
    draw(left, y, "Date UTC", 8, false, true);
    draw(150, y, "Dépense comptée", 8, false, true);
    draw(right, y, `Montant ${snapshot.currencyCode}`, 8, false, true, true);
    hr(y - 11);
  };
  brand();
  draw(left, 713, "Suivi du budget", 25, true);
  const title = wrap(snapshot.title, bold, 13, right - left);
  title.forEach((line, i) => {
    draw(left, 685 - i * 18, line, 13, true);
  });
  let y = 652 - (title.length - 1) * 18;
  draw(
    left,
    y,
    `${statementHumanDate(snapshot.periodStart, true)} - ${statementHumanDate(snapshot.periodEnd, true)}`,
    9,
    false,
    true,
  );
  draw(right, y, scopeLabels[snapshot.scope] ?? snapshot.scope, 9, false, true, true);
  y -= 42;
  draw(left, y, "Consommé", 10, false, true);
  y -= 38;
  const consumed = wrap(money(snapshot.spentAtoms), bold, 27, right - left - 80);
  consumed.forEach((part, i) => {
    draw(left, y - i * 32, part, 27, true);
  });
  draw(right, y, snapshot.currencyCode, 11, false, true, true);
  y -= (consumed.length - 1) * 32 + 31;
  hr(y);
  y -= 23;
  const totalAtoms = BigInt(snapshot.limitAmount) * EXACT_LEDGER_SCALE;
  const totals = [
    ["Limite prévue", totalAtoms.toString()],
    ["Écart restant", (totalAtoms - BigInt(snapshot.spentAtoms)).toString()],
  ] as const;
  let summaryLines = 1;
  totals.forEach(([label, atoms], index) => {
    const x = left + index * 260;
    draw(x, y, label, 8, false, true);
    const parts = wrap(`${money(atoms)} ${snapshot.currencyCode}`, bold, 12, 245);
    summaryLines = Math.max(summaryLines, parts.length);
    parts.forEach((part, i) => {
      draw(x, y - 23 - i * 16, part, 12, true);
    });
  });
  y -= 24 + summaryLines * 16 + 25;
  draw(
    left,
    y,
    "Ces montants suivent un budget. Ils ne représentent pas votre solde disponible.",
    8,
    false,
    true,
  );
  y -= 35;
  tableHeader(y);
  y -= 30;
  if (snapshot.items.length === 0)
    draw(left, y, "Aucune dépense comptabilisée dans ce budget sur cette période.", 9, false, true);
  snapshot.items.forEach((item, index) => {
    const descriptions = wrap(item.description, regular, 9, 245);
    const amounts = wrap(money(item.atoms), bold, 10, 140);
    const contentHeight = Math.max(descriptions.length * 13 + 9, amounts.length * 14 + 4, 28);
    const rowHeight = contentHeight + 20;
    if (y - rowHeight < 82) {
      newPage();
      draw(left, 720, "Dépenses - suite", 18, true);
      tableHeader(690);
      y = 660;
    }
    draw(left, y, statementHumanDate(item.effectiveAt, true), 8);
    draw(left, y - 14, item.effectiveAt.slice(11, 16), 8, false, true);
    descriptions.forEach((part, i) => {
      draw(150, y - i * 13, part, 9);
    });
    amounts.forEach((part, i) => {
      draw(right, y - i * 14, part, 10, true, false, true);
    });
    draw(
      150,
      y - descriptions.length * 13,
      `Référence ${String(index + 1)} en annexe`,
      7,
      false,
      true,
    );
    hr(y - contentHeight);
    y -= rowHeight;
  });
  newPage();
  draw(left, 720, "Informations du suivi", 20, true);
  const facts = [
    "Ce document n’est pas un relevé bancaire, un justificatif fiscal ou une attestation.",
    "Les montants sont exacts ; des fractions d’unité peuvent être présentes.",
    "Dates en UTC. Horodatages complets à la milliseconde ci-dessous ; heures compactes en tête.",
    "Dans les libellés, les retours à la ligne sont présentés sous forme d’espaces.",
    `Calcul : ${statementHumanDate(snapshot.calculatedAt)}, ${snapshot.calculatedAt.slice(11, 23)} UTC`,
    `Budget : ${snapshot.budgetId}`,
    `Période : ${snapshot.periodStart} / ${snapshot.periodEnd}`,
    `Modèle : ${BUDGET_PDF_TEMPLATE}`,
    `Source SHA-256 : ${createHash("sha256").update(JSON.stringify(snapshot)).digest("hex")}`,
  ];
  y = 687;
  for (const fact of facts) {
    for (const part of wrap(fact, regular, 8, right - left)) {
      draw(left, y, part, 8, false, true);
      y -= 13;
    }
    y -= 8;
  }
  y -= 20;
  draw(left, y, "Références des dépenses", 12, true);
  y -= 27;
  snapshot.items.forEach((item, index) => {
    if (y < 95) {
      newPage();
      draw(left, 720, "Références - suite", 18, true);
      y = 688;
    }
    draw(left, y, `${String(index + 1)}. ${item.transactionId}`, 8);
    draw(right, y, item.effectiveAt, 8, false, true, true);
    y -= 22;
  });
  for (const [index, sheet] of pdf.getPages().entries()) {
    page = sheet;
    hr(59);
    draw(left, 40, "Suivi privé Mansa - aucune émission officielle", 7, false, true);
    draw(right, 40, `${String(index + 1)} / ${String(pdf.getPageCount())}`, 8, false, true, true);
  }
  return Buffer.from(await pdf.save());
}
