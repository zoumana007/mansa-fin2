import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { validateStatement } from "./wallet-statement-policy.js";
import { statementHumanAmount, statementHumanDate } from "./wallet-statement-portrait-pdf.js";

export const WALLET_REFINED_PDF_TEMPLATE = "wallet-private-refined-pdf-v5";
function time(iso: string): string {
  const value = iso.slice(11, 23);
  return value.endsWith(":00.000")
    ? value.slice(0, 5)
    : value.endsWith(".000")
      ? value.slice(0, 8)
      : value;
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

/** Approved simplified presentation. Technical evidence remains in the same PDF, in an annex. */
export async function renderRefinedWalletStatementPdf(
  value: unknown,
  hash: string,
  reference: string,
): Promise<Buffer> {
  const snapshot = validateStatement(value, hash);
  if (snapshot.pdfPresentation !== WALLET_REFINED_PDF_TEMPLATE)
    throw new Error("Statement presentation version differs");
  if (!/^fnd_[a-f0-9]{40}$/.test(reference))
    throw new Error("Invalid statement document reference");
  const pdf = await PDFDocument.create();
  pdf.setTitle("Relevé de compte Mansa - copie privée");
  pdf.setAuthor("Mansa");
  pdf.setSubject("Copie privée non signée, non officielle, avec annexe de traçabilité");
  pdf.setProducer(`Mansa ${WALLET_REFINED_PDF_TEMPLATE}`);
  pdf.setCreator("Mansa");
  pdf.setCreationDate(new Date(snapshot.capturedAt));
  pdf.setModificationDate(new Date(snapshot.capturedAt));
  const regular = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(
    await readFile(new URL("./assets/mansa-statement-mark-v4.png", import.meta.url)),
  );
  const width = 595.28,
    height = 841.89,
    left = 44,
    right = width - left;
  const ink = rgb(0.094, 0.102, 0.11),
    muted = rgb(0.392, 0.412, 0.431),
    rule = rgb(0.898, 0.906, 0.914);
  let page = pdf.addPage([width, height]);
  const text = (
    x: number,
    y: number,
    label: string,
    size = 9,
    heavy = false,
    gray = false,
    alignRight = false,
  ) => {
    const font = heavy ? bold : regular;
    page.drawText(label, {
      x: alignRight ? x - font.widthOfTextAtSize(label, size) : x,
      y,
      size,
      font,
      color: gray ? muted : ink,
    });
  };
  const line = (y: number) => {
    page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.55, color: rule });
  };
  const brand = () => {
    page.drawImage(logo, { x: 32, y: 753, width: 49, height: 57 });
    text(91, 777, "MANSA", 15, true);
    text(right, 783, "COPIE PRIVÉE", 7, false, true, true);
    text(right, 768, "Non signée - non officielle", 8, false, true, true);
  };
  const money = (atoms: string) => statementHumanAmount(atoms, snapshot.currencyDigits);
  const tableHeader = (y: number) => {
    text(left, y, "Date", 8.5, false, true);
    text(152, y, "Opération", 8.5, false, true);
    text(438, y, "Montant", 8.5, false, true, true);
    text(right, y, "Solde", 8.5, false, true, true);
    line(y - 12);
  };
  const mainHeader = (continued = false) => {
    brand();
    text(
      left,
      710,
      continued ? "Opérations - suite" : "Relevé de compte",
      continued ? 20 : 26,
      true,
    );
    text(right, 710, `Compte ...${snapshot.walletId.slice(-4)}`, 9, false, true, true);
    text(right, 689, snapshot.currencyCode, 9, false, true, true);
    if (continued) {
      tableHeader(672);
      return 639;
    }
    const calendar = snapshot.calendarPeriod;
    text(
      left,
      682,
      `${statementHumanDate(calendar?.startDate ?? snapshot.periodStart)} - ${statementHumanDate(calendar?.endDate ?? snapshot.periodEnd)}`,
      10,
      false,
      true,
    );
    const totals = [
      ["Solde initial", snapshot.openingAtoms],
      ["Entrées", snapshot.creditAtoms],
      ["Sorties", snapshot.debitAtoms],
    ] as const;
    const groups = totals.map(([, atoms]) => wrap(money(atoms), bold, 12, 145));
    const maxLines = Math.max(...groups.map((g) => g.length));
    const panelTop = 650,
      panelHeight = 166 + (maxLines - 1) * 13,
      panelBottom = panelTop - panelHeight;
    const panelWidth = right - left,
      radius = 12;
    page.drawSvgPath(
      [
        "M",
        radius,
        0,
        "H",
        panelWidth - radius,
        "Q",
        panelWidth,
        0,
        panelWidth,
        radius,
        "V",
        panelHeight - radius,
        "Q",
        panelWidth,
        panelHeight,
        panelWidth - radius,
        panelHeight,
        "H",
        radius,
        "Q",
        0,
        panelHeight,
        0,
        panelHeight - radius,
        "V",
        radius,
        "Q",
        0,
        0,
        radius,
        0,
        "Z",
      ]
        .map(String)
        .join(" "),
      { x: left, y: panelTop, color: rgb(0.961, 0.965, 0.969) },
    );
    text(left + 20, panelTop - 28, "Solde de clôture", 10, false, true);
    const closing = money(snapshot.closingAtoms),
      size = bold.widthOfTextAtSize(closing, 32) < 400 ? 32 : 11;
    wrap(closing, bold, size, 430).forEach((part, i) => {
      text(left + 20, panelTop - 69 - i * 13, part, size, true);
    });
    // Currency stays separate from the amount, including extremely long exact balances.
    text(right - 20, panelTop - 69, snapshot.currencyCode, 9, false, true, true);
    page.drawLine({
      start: { x: left + 20, y: panelTop - 92 },
      end: { x: right - 20, y: panelTop - 92 },
      thickness: 0.55,
      color: rule,
    });
    totals.forEach(([label], i) => {
      const x = left + 20 + i * 169;
      text(x, panelTop - 115, label, 8.5, false, true);
      (groups[i] ?? []).forEach((part, j) => {
        text(x, panelTop - 138 - j * 13, part, 12, true);
      });
    });
    text(left, panelBottom - 40, "Opérations", 14, true);
    text(
      right,
      panelBottom - 39,
      `${String(snapshot.lines.length)} mouvement${snapshot.lines.length === 1 ? "" : "s"}`,
      9,
      false,
      true,
      true,
    );
    tableHeader(panelBottom - 68);
    return panelBottom - 105;
  };
  let y = mainHeader();
  if (!snapshot.lines.length)
    text(left, y, "Aucun mouvement comptabilisé sur cette période.", 10, false, true);
  for (const row of snapshot.lines) {
    const amounts = wrap(
      `${row.direction === "DEBIT" ? "- " : "+ "}${money(row.amountAtoms)}`,
      bold,
      10,
      102,
    );
    const balances = wrap(money(row.balanceAtoms), regular, 10, 101);
    const rowHeight = Math.max(54, Math.max(amounts.length, balances.length) * 12 + 20);
    if (y - rowHeight < 125) {
      page = pdf.addPage([width, height]);
      y = mainHeader(true);
    }
    text(left, y, statementHumanDate(row.effectiveAt, true), 9);
    text(left, y - 16, time(row.effectiveAt), 8, false, true);
    text(152, y, row.direction === "DEBIT" ? "Sortie du compte" : "Entrée sur le compte", 10);
    amounts.forEach((part, i) => {
      text(438, y - i * 12, part, 10, true, false, true);
    });
    balances.forEach((part, i) => {
      text(right, y - i * 12, part, 10, false, false, true);
    });
    y -= rowHeight;
    line(y + 25);
  }
  const mainPageCount = pdf.getPageCount();
  const annexHeader = (continued = false) => {
    brand();
    text(left, 710, continued ? "Références - suite" : "Informations du relevé", 22, true);
    text(left, 685, "Traçabilité - Annexe", 11, false, true);
  };
  page = pdf.addPage([width, height]);
  annexHeader();
  y = 650;
  const details: [string, string][] = [
    [
      "Compte",
      `...${snapshot.walletId.slice(-8)} - ${snapshot.countryCode} - ${snapshot.currencyCode}`,
    ],
    ["Environnement", snapshot.environment],
    ["Début inclus UTC", snapshot.periodStart],
    ["Fin exclue UTC", snapshot.periodEnd],
    ["Génération UTC", snapshot.capturedAt],
  ];
  if (snapshot.calendarPeriod)
    details.push([
      "Calendrier du compte",
      `${snapshot.calendarPeriod.timeZone} - révision ${String(snapshot.calendarPeriod.timeZoneVersion)}`,
    ]);
  for (const [label, content] of details) {
    text(left, y, label, 8.5, false, true);
    text(220, y, content, 8.5);
    y -= 20;
  }
  for (const [label, content] of [
    ["Référence", reference],
    ["Empreinte de la capture", hash],
    ["Modèle", WALLET_REFINED_PDF_TEMPLATE],
  ]) {
    text(left, y, label ?? "", 8, false, true);
    y -= 15;
    for (const part of wrap(content ?? "", regular, 8, right - left)) {
      text(left, y, part, 8);
      y -= 12;
    }
    y -= 3;
  }
  line(y);
  y -= 27;
  text(left, y, "Références des mouvements", 13, true);
  y -= 29;
  for (const [i, row] of snapshot.lines.entries()) {
    if (y - 80 < 80) {
      page = pdf.addPage([width, height]);
      annexHeader(true);
      y = 650;
    }
    text(
      left,
      y,
      `Mouvement ${String(i + 1)} - ${statementHumanDate(row.effectiveAt, true)}`,
      9,
      true,
    );
    text(left, y - 17, `Écriture : ${row.entryId}`, 8, false, true);
    text(left, y - 32, `Date de valeur UTC : ${row.effectiveAt}`, 8, false, true);
    text(left, y - 47, `Comptabilisation UTC : ${row.postedAt}`, 8, false, true);
    line(y - 61);
    y -= 80;
  }
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    page = p;
    if (i < mainPageCount) {
      text(
        left,
        113,
        `Heures en UTC - Tous les montants sont en ${snapshot.currencyCode}.`,
        8,
        false,
        true,
      );
      text(
        left,
        98,
        "Début inclus, fin exclue. Disponibilité et réserves non attestées.",
        8,
        false,
        true,
      );
      text(
        left,
        83,
        `Références détaillées : annexe à partir de la page ${String(mainPageCount + 1)}.`,
        8,
        false,
        true,
      );
    }
    line(66);
    text(
      left,
      46,
      "Copie privée non signée - Sans valeur d'attestation officielle",
      7.5,
      false,
      true,
    );
    text(right, 46, `${String(i + 1)} / ${String(pages.length)}`, 8, false, true, true);
  });
  return Buffer.from(await pdf.save());
}
