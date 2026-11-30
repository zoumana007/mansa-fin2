import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { statementDecimal, validateStatement } from "./wallet-statement-policy.js";

export const WALLET_PDF_TEMPLATE = "wallet-pdf-v1";
export const WALLET_ARCHIVE_PDF_TEMPLATE = "wallet-private-pdf-v2";
export const WALLET_CALENDAR_PDF_TEMPLATE = "wallet-private-calendar-pdf-v3";
const width = 841.89,
  height = 595.28,
  margin = 40;
const columns = [112, 112, 58, 120, 120, 239.89];

function wrap(text: string, font: PDFFont, size: number, available: number): string[] {
  const result: string[] = [];
  let line = "";
  for (const character of text) {
    if (font.widthOfTextAtSize(line + character, size) > available && line) {
      result.push(line);
      line = "";
    }
    line += character;
  }
  result.push(line);
  return result;
}
/** Private on-demand copy of a frozen snapshot, never an official issuance. */
export async function renderWalletStatementPdf(
  value: unknown,
  hash: string,
  reference: string,
): Promise<Buffer> {
  return renderPrivateWalletPdf(value, hash, reference, false);
}

/** Eligible for private archival; rendering alone never certifies persistence. */
export async function renderArchiveReadyWalletStatementPdf(
  value: unknown,
  hash: string,
  reference: string,
): Promise<Buffer> {
  return renderPrivateWalletPdf(value, hash, reference, true);
}

async function renderPrivateWalletPdf(
  value: unknown,
  hash: string,
  reference: string,
  archiveReady: boolean,
  calendarPresentation = false,
): Promise<Buffer> {
  const snapshot = validateStatement(value, hash);
  if (snapshot.pdfPresentation !== undefined)
    throw new Error("Statement presentation version differs");
  if ((snapshot.templateVersion === "wallet-csv-v2") !== calendarPresentation)
    throw new Error("Statement presentation version differs");
  if (!/^fnd_[a-f0-9]{40}$/.test(reference))
    throw new Error("Invalid statement document reference");
  const pdf = await PDFDocument.create();
  pdf.setTitle("Relevé Wallet Mansa - copie privée");
  pdf.setAuthor("Mansa");
  const template = calendarPresentation
    ? WALLET_CALENDAR_PDF_TEMPLATE
    : archiveReady
      ? WALLET_ARCHIVE_PDF_TEMPLATE
      : WALLET_PDF_TEMPLATE;
  pdf.setSubject(
    archiveReady
      ? "Capture comptable privée non signée - ne constitue pas une attestation officielle"
      : "Capture comptable privée, non signée et non archivée",
  );
  pdf.setCreationDate(new Date(snapshot.capturedAt));
  pdf.setModificationDate(new Date(snapshot.capturedAt));
  pdf.setProducer(`Mansa ${template}`);
  pdf.setCreator("Mansa");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdf.embedFont(StandardFonts.Courier);
  const ink = rgb(0.08, 0.09, 0.1),
    muted = rgb(0.35, 0.37, 0.4),
    rule = rgb(0.83, 0.84, 0.85);
  const amount = (atoms: string) => {
    const [integer = "0", fraction] = statementDecimal(atoms, snapshot.currencyDigits).split(".");
    return `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, " ")}${fraction === undefined ? "" : `,${fraction}`}`;
  };
  const date = (iso: string) => iso.replace("T", " ").replace(/\.\d{3}Z$/, "");
  const newPage = () => {
    const page = pdf.addPage([width, height]);
    page.drawText("MANSA", { x: margin, y: 558, size: 20, font: bold, color: ink });
    page.drawText("Relevé Wallet - copie privée", {
      x: 240,
      y: 558,
      size: 15,
      font: regular,
      color: ink,
    });
    page.drawText(
      archiveReady
        ? "Copie comptable privée non signée - ne constitue pas une attestation officielle."
        : "Capture comptable non signée et non archivée - ne constitue pas une attestation officielle.",
      { x: margin, y: 538, size: 8, font: regular, color: muted },
    );
    page.drawText(`Référence : ${reference}`, {
      x: margin,
      y: 520,
      size: 8,
      font: regular,
      color: ink,
    });
    page.drawText(
      `Wallet masqué : ...${snapshot.walletId.slice(-8)} | ${snapshot.countryCode} | ${snapshot.currencyCode}`,
      { x: 470, y: 520, size: 8, font: regular, color: ink },
    );
    if (calendarPresentation) {
      const calendar = snapshot.calendarPeriod;
      if (calendar === undefined) throw new Error("Calendar evidence missing");
      const label = `Période du compte : ${calendar.startDate} inclus - ${calendar.endDate} exclu | ${calendar.timeZone} | révision ${String(calendar.timeZoneVersion)}`;
      page.drawText(label, {
        x: margin,
        y: 504,
        size: Math.min(8, (width - 2 * margin) / regular.widthOfTextAtSize(label, 1)),
        font: regular,
        color: muted,
      });
    }
    page.drawText(
      `Période UTC : ${date(snapshot.periodStart)} inclus - ${date(snapshot.periodEnd)} exclu`,
      { x: margin, y: calendarPresentation ? 492 : 504, size: 8, font: regular, color: muted },
    );
    page.drawText(
      `Capture UTC : ${date(snapshot.capturedAt)} | Montants exacts en ${snapshot.currencyCode}`,
      { x: margin, y: calendarPresentation ? 480 : 490, size: 8, font: regular, color: muted },
    );
    const totals = [
      ["Solde d'ouverture", snapshot.openingAtoms],
      ["Total des crédits", snapshot.creditAtoms],
      ["Total des débits", snapshot.debitAtoms],
      ["Solde de clôture", snapshot.closingAtoms],
    ] as const;
    for (const [index, [label, atoms]] of totals.entries()) {
      const x = margin + index * 193;
      page.drawText(label, { x, y: 467, size: 8, font: regular, color: muted });
      for (const [lineIndex, line] of wrap(amount(atoms), mono, 9, 174).entries())
        page.drawText(line, { x, y: 452 - lineIndex * 11, size: 9, font: mono, color: ink });
    }
    const labels = [
      "Date de valeur UTC",
      "Comptabilisée UTC",
      "Sens",
      "Montant",
      "Solde comptable",
      "Référence d'écriture",
    ];
    let x = margin;
    for (const [index, label] of labels.entries()) {
      page.drawText(label, { x: x + 4, y: 398, size: 7.5, font: bold, color: ink });
      x += columns[index] ?? 0;
    }
    page.drawLine({
      start: { x: margin, y: 390 },
      end: { x: width - margin, y: 390 },
      color: rule,
      thickness: 0.7,
    });
    return page;
  };
  let page = newPage(),
    y = 378;
  if (snapshot.lines.length === 0)
    page.drawText("Aucun mouvement comptabilisé sur cette période.", {
      x: margin + 4,
      y,
      size: 9,
      font: regular,
      color: muted,
    });
  for (const line of snapshot.lines) {
    const cells = [
      date(line.effectiveAt),
      date(line.postedAt),
      line.direction === "CREDIT" ? "Crédit" : "Débit",
      amount(line.amountAtoms),
      amount(line.balanceAtoms),
      line.entryId,
    ];
    const wrapped = cells.map((value, index) =>
      wrap(value, index >= 3 ? mono : regular, index === 5 ? 7 : 7.5, (columns[index] ?? 0) - 8),
    );
    const rowHeight = Math.max(...wrapped.map((lines) => lines.length)) * 10 + 8;
    if (y - rowHeight < 60) {
      page = newPage();
      y = 378;
    }
    let x = margin;
    for (const [index, lines] of wrapped.entries()) {
      for (const [lineIndex, text] of lines.entries())
        page.drawText(text, {
          x: x + 4,
          y: y - lineIndex * 10,
          size: index === 5 ? 7 : 7.5,
          font: index >= 3 ? mono : regular,
          color: ink,
        });
      x += columns[index] ?? 0;
    }
    y -= rowHeight;
    page.drawLine({
      start: { x: margin, y: y + 11 },
      end: { x: width - margin, y: y + 11 },
      color: rule,
      thickness: 0.25,
    });
  }
  const pages = pdf.getPages();
  for (const [index, page] of pages.entries()) {
    page.drawText(`Empreinte du snapshot : ${hash}`, {
      x: margin,
      y: 37,
      size: 6.5,
      font: mono,
      color: muted,
    });
    page.drawText(
      `${template} | Mouvements comptabilisés uniquement | Disponibilité et réserves non attestées`,
      { x: margin, y: 24, size: 6.5, font: regular, color: muted },
    );
    const number = `${String(index + 1)} / ${String(pages.length)}`;
    page.drawText(number, {
      x: width - margin - regular.widthOfTextAtSize(number, 8),
      y: 24,
      size: 8,
      font: regular,
      color: muted,
    });
  }
  return Buffer.from(await pdf.save());
}

/** Frozen civil period only: line timestamps stay UTC and historical timezone rules are never rerun. */
export function renderCalendarWalletStatementPdf(
  value: unknown,
  hash: string,
  reference: string,
): Promise<Buffer> {
  return renderPrivateWalletPdf(value, hash, reference, true, true);
}
