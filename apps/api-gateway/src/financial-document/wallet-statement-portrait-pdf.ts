import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { statementDecimal, validateStatement } from "./wallet-statement-policy.js";

export const WALLET_PORTRAIT_PDF_TEMPLATE = "wallet-private-portrait-pdf-v4";
const months = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];
const shortMonths = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

/** Fixed French labels, independent of host ICU/timezone; never round a timestamp. */
export function statementHumanDate(iso: string, short = false): string {
  const date = new Date(iso.length === 10 ? `${iso}T00:00:00.000Z` : iso);
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid presentation date");
  const month = (short ? shortMonths : months)[date.getUTCMonth()];
  if (month === undefined) throw new Error("Invalid presentation month");
  return `${String(date.getUTCDate())} ${month} ${String(date.getUTCFullYear())}`;
}
function humanTime(iso: string): string {
  // Preserve seconds and milliseconds if present: the compact label must not lose precision.
  const time = iso.slice(11, 23);
  return time.endsWith(":00.000")
    ? time.slice(0, 5)
    : time.endsWith(".000")
      ? time.slice(0, 8)
      : time;
}
export function statementHumanAmount(atoms: string, digits: number): string {
  const [whole = "0", fraction] = statementDecimal(atoms, digits).split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ")}${fraction === undefined ? "" : `,${fraction}`}`;
}
function wrap(value: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const char of value) {
    if (line && font.widthOfTextAtSize(line + char, size) > width) {
      lines.push(line);
      line = "";
    }
    line += char;
  }
  lines.push(line);
  return lines;
}

/** Private copy only. Selection is pinned in the immutable source snapshot. */
export async function renderPortraitWalletStatementPdf(
  value: unknown,
  hash: string,
  reference: string,
): Promise<Buffer> {
  const snapshot = validateStatement(value, hash);
  if (snapshot.pdfPresentation !== WALLET_PORTRAIT_PDF_TEMPLATE)
    throw new Error("Statement presentation version differs");
  if (!/^fnd_[a-f0-9]{40}$/.test(reference))
    throw new Error("Invalid statement document reference");
  const pdf = await PDFDocument.create();
  pdf.setTitle("Votre relevé de compte Mansa - copie privée");
  pdf.setAuthor("Mansa");
  pdf.setSubject("Copie comptable privée non signée - ne constitue pas une attestation officielle");
  pdf.setProducer(`Mansa ${WALLET_PORTRAIT_PDF_TEMPLATE}`);
  pdf.setCreator("Mansa");
  pdf.setCreationDate(new Date(snapshot.capturedAt));
  pdf.setModificationDate(new Date(snapshot.capturedAt));
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(
    await readFile(new URL("./assets/mansa-statement-mark-v4.png", import.meta.url)),
  );
  const ink = rgb(0.09, 0.1, 0.11),
    muted = rgb(0.38, 0.4, 0.43),
    rule = rgb(0.88, 0.89, 0.9);
  const width = 595.28,
    height = 841.89,
    left = 42,
    right = width - left;
  const money = (value: string) => statementHumanAmount(value, snapshot.currencyDigits);
  let page = pdf.addPage([width, height]);
  const text = (
    x: number,
    y: number,
    value: string,
    size = 9,
    heavy = false,
    gray = false,
    alignRight = false,
  ) => {
    const font = heavy ? bold : regular;
    page.drawText(value, {
      x: alignRight ? x - font.widthOfTextAtSize(value, size) : x,
      y,
      size,
      font,
      color: gray ? muted : ink,
    });
  };
  const line = (y: number) => {
    page.drawLine({ start: { x: left, y }, end: { x: right, y }, color: rule, thickness: 0.6 });
  };
  const tableHeader = (y: number) => {
    text(left, y, "DATE DE VALEUR UTC", 7, true, true);
    text(170, y, "ÉCRITURE / COMPTABILISATION", 7, true, true);
    text(432, y, "MONTANT", 7, true, true, true);
    text(right, y, "SOLDE", 7, true, true, true);
    line(y - 11);
  };
  const header = (continuation = false) => {
    page.drawImage(logo, { x: 26, y: 741, width: 68, height: 79 });
    text(105, 782, "MANSA", 17, true);
    text(right, 782, "COPIE PRIVÉE", 8, true, true, true);
    text(right, 765, "Non signée - non officielle", 8, false, true, true);
    if (continuation) {
      text(left, 720, "Mouvements du compte - suite", 17, true);
      text(right, 720, snapshot.currencyCode, 9, false, true, true);
      tableHeader(693);
      return 662;
    }
    text(left, 707, "Votre relevé de compte", 26, true);
    const calendar = snapshot.calendarPeriod;
    if (calendar) {
      text(left, 680, `Du ${statementHumanDate(calendar.startDate)} inclus`, 11, false, true);
      text(left, 662, `au ${statementHumanDate(calendar.endDate)} exclu`, 11, false, true);
      text(
        left,
        642,
        `Calendrier du compte : ${calendar.timeZone} - révision ${String(calendar.timeZoneVersion)}`,
        8,
        false,
        true,
      );
    } else {
      text(
        left,
        680,
        `Du ${statementHumanDate(snapshot.periodStart)} à ${humanTime(snapshot.periodStart)} inclus`,
        10,
        false,
        true,
      );
      text(
        left,
        662,
        `au ${statementHumanDate(snapshot.periodEnd)} à ${humanTime(snapshot.periodEnd)} exclu (UTC)`,
        10,
        false,
        true,
      );
    }
    line(623);
    text(left, 602, `Compte masqué : ...${snapshot.walletId.slice(-8)}`, 10, true);
    text(left, 583, `${snapshot.countryCode} - ${snapshot.currencyCode}`, 9, false, true);
    text(right, 602, `Établi le ${statementHumanDate(snapshot.capturedAt)}`, 9, false, false, true);
    text(right, 583, `${humanTime(snapshot.capturedAt)} UTC`, 9, false, true, true);
    const summaries = [
      ["Solde initial", snapshot.openingAtoms],
      ["Entrées", snapshot.creditAtoms],
      ["Sorties", snapshot.debitAtoms],
    ] as const;
    const summaryLines = summaries.map(([, atoms]) => wrap(money(atoms), regular, 9, 225));
    const panelHeight = Math.max(
      116,
      20 + summaryLines.reduce((sum, lines) => sum + 22 + lines.length * 10, 0),
    );
    const panelBottom = 558 - panelHeight;
    page.drawRectangle({
      x: left,
      y: panelBottom,
      width: right - left,
      height: panelHeight,
      color: rgb(0.96, 0.96, 0.97),
    });
    text(left + 14, 536, "Solde de clôture", 9, false, true);
    const closing = money(snapshot.closingAtoms);
    const closingSize = bold.widthOfTextAtSize(closing, 28) <= 225 ? 28 : 11;
    wrap(closing, bold, closingSize, 225).forEach((part, i) => {
      text(left + 14, 500 - i * 13, part, closingSize, true);
    });
    let summaryY = 536;
    for (const [i, [label]] of summaries.entries()) {
      text(305, summaryY, label, 8, false, true);
      const parts = summaryLines[i] ?? [];
      parts.forEach((part, j) => {
        text(right - 14, summaryY - 14 - j * 10, part, 9, false, false, true);
      });
      summaryY -= 22 + parts.length * 10;
    }
    text(left, panelBottom - 29, "Mouvements du compte", 14, true);
    text(
      right,
      panelBottom - 28,
      `${String(snapshot.lines.length)} opération(s) - ${snapshot.currencyCode}`,
      8,
      false,
      true,
      true,
    );
    tableHeader(panelBottom - 51);
    return panelBottom - 82;
  };
  let y = header();
  if (!snapshot.lines.length)
    text(left, y, "Aucun mouvement comptabilisé sur cette période.", 10, false, true);
  for (const row of snapshot.lines) {
    const amount = `${row.direction === "DEBIT" ? "- " : "+ "}${money(row.amountAtoms)}`;
    const amountLines = wrap(amount, bold, 9, 108),
      balanceLines = wrap(money(row.balanceAtoms), regular, 9, 108);
    const references = wrap(row.entryId, regular, 7, 140);
    const h = Math.max(
      52,
      17 + references.length * 9 + 20,
      12 * Math.max(amountLines.length, balanceLines.length) + 12,
    );
    if (y - h < 135) {
      page = pdf.addPage([width, height]);
      y = header(true);
    }
    text(left, y, statementHumanDate(row.effectiveAt, true), 9);
    text(left, y - 15, humanTime(row.effectiveAt), 8, false, true);
    text(170, y, row.direction === "DEBIT" ? "Débit comptabilisé" : "Crédit comptabilisé", 9, true);
    references.forEach((part, i) => {
      text(170, y - 13 - i * 9, part, 7, false, true);
    });
    text(
      170,
      y - 16 - references.length * 9,
      `${statementHumanDate(row.postedAt, true)} · ${humanTime(row.postedAt)}`,
      7,
      false,
      true,
    );
    amountLines.forEach((part, i) => {
      text(432, y - i * 12, part, 9, true, false, true);
    });
    balanceLines.forEach((part, i) => {
      text(right, y - i * 12, part, 9, false, false, true);
    });
    y -= h;
    line(y + 14);
  }
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    page = p;
    text(
      left,
      117,
      "Mouvements et heures en UTC. Disponibilité et réserves non attestées.",
      7,
      false,
      true,
    );
    text(
      left,
      104,
      `Bornes UTC : ${snapshot.periodStart} inclus / ${snapshot.periodEnd} exclu`,
      6.5,
      false,
      true,
    );
    text(left, 91, `Référence : ${reference}`, 7, false, true);
    text(left, 78, `Empreinte : ${hash}`, 6.5, false, true);
    line(66);
    text(left, 48, "MANSA - Copie privée, sans valeur d'attestation officielle", 7, false, true);
    text(right, 48, `Page ${String(i + 1)} / ${String(pages.length)}`, 8, false, true, true);
    text(left, 32, WALLET_PORTRAIT_PDF_TEMPLATE, 6, false, true);
  });
  return Buffer.from(await pdf.save());
}
