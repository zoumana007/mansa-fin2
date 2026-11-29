import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

import { PrismaService } from "../database/prisma.service.js";
import {
  hashSubscriptionInvoiceDocument,
  type SubscriptionInvoiceDocumentSnapshot,
} from "./subscription-invoice-document.js";

function addressLines(address: Record<string, unknown>): string[] {
  return Object.values(address)
    .filter(
      (value): value is string | number => typeof value === "string" || typeof value === "number",
    )
    .map((value) => String(value).trim())
    .filter((value) => value.length > 0)
    .slice(0, 4);
}

function wrapDescription(description: string, font: PDFFont): string[] {
  const lines: string[] = [];
  let line = "";
  for (const character of description.replace(/\s+/g, " ").trim()) {
    if (font.widthOfTextAtSize(line + character, 9) > 245) {
      const boundary = line.lastIndexOf(" ");
      if (boundary > 0) {
        lines.push(line.slice(0, boundary));
        line = line.slice(boundary + 1);
      } else {
        lines.push(line.trimEnd());
        line = "";
      }
    }
    line += character;
  }
  return [...lines, line.trim()];
}

@Injectable()
export class SubscriptionInvoicePdfService {
  constructor(private readonly prisma: PrismaService) {}

  async renderForSubscriber(userId: string, publicReference: string) {
    const invoice = await this.prisma.subscriptionInvoice.findFirst({
      where: { publicReference, subscription: { subscriberUserId: userId } },
      select: {
        legalNumber: true,
        financialDocument: { select: { sourceSnapshot: true, sourceSnapshotHash: true } },
      },
    });
    if (invoice === null) throw new NotFoundException("Subscription invoice not found");
    const financialDocument = invoice.financialDocument;
    if (
      invoice.legalNumber === null ||
      financialDocument?.sourceSnapshot == null ||
      financialDocument.sourceSnapshotHash === null
    )
      throw new ConflictException("Subscription invoice document is not ready");
    const snapshot =
      financialDocument.sourceSnapshot as unknown as SubscriptionInvoiceDocumentSnapshot;
    const issuer = snapshot.issuer as Partial<SubscriptionInvoiceDocumentSnapshot["issuer"]>;
    if (
      snapshot.legalNumber !== invoice.legalNumber ||
      hashSubscriptionInvoiceDocument(snapshot) !== financialDocument.sourceSnapshotHash
    )
      throw new ConflictException("Subscription invoice document integrity check failed");

    const document = await PDFDocument.create();
    let page = document.addPage([595.28, 841.89]);
    const regular = await document.embedFont(StandardFonts.Helvetica);
    const bold = await document.embedFont(StandardFonts.HelveticaBold);
    const navy = rgb(0.05, 0.12, 0.2);
    const muted = rgb(0.3, 0.35, 0.4);
    page.drawRectangle({ x: 0, y: 765, width: 595.28, height: 76.89, color: navy });
    // Legacy snapshots predate legal profiles; preserve their original content
    // and hash instead of filling in today's legal identity retroactively.
    page.drawText(issuer.legalName ?? "MANSA", {
      x: 48,
      y: 796,
      size: 18,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText("FACTURE D'ABONNEMENT", {
      x: 48,
      y: 775,
      size: 10,
      font: regular,
      color: rgb(0.85, 0.91, 0.96),
    });
    page.drawText(`N° ${snapshot.legalNumber}`, {
      x: 48,
      y: 725,
      size: 16,
      font: bold,
      color: navy,
    });
    let partyY = 700;
    for (const line of addressLines(issuer.address ?? {})) {
      page.drawText(line, { x: 48, y: partyY, size: 8, font: regular, color: muted });
      partyY -= 11;
    }
    if (typeof snapshot.issuer.taxIdentifier === "string")
      page.drawText(`Identifiant fiscal : ${snapshot.issuer.taxIdentifier}`, {
        x: 48,
        y: partyY,
        size: 8,
        font: regular,
        color: muted,
      });
    if (snapshot.customer != null) {
      page.drawText("Facturé à", { x: 350, y: 700, size: 9, font: bold, color: navy });
      page.drawText(snapshot.customer.legalName, {
        x: 350,
        y: 687,
        size: 8.5,
        font: regular,
        color: muted,
      });
      let customerY = 676;
      for (const line of addressLines(snapshot.customer.address)) {
        page.drawText(line, { x: 350, y: customerY, size: 8, font: regular, color: muted });
        customerY -= 11;
      }
      if (typeof snapshot.customer.taxIdentifier === "string")
        page.drawText(`Identifiant fiscal : ${snapshot.customer.taxIdentifier}`, {
          x: 350,
          y: customerY,
          size: 8,
          font: regular,
          color: muted,
        });
    }
    const facts: [string, string][] = [
      ["Référence", snapshot.invoiceReference],
      [
        "Émise le",
        new Intl.DateTimeFormat("fr-FR", {
          dateStyle: "long",
          timeStyle: "short",
          timeZone: "UTC",
        }).format(new Date(snapshot.issuedAt)) + " UTC",
      ],
      [
        "Période",
        `${new Date(snapshot.periodStart).toLocaleDateString("fr-FR", { timeZone: "UTC" })} - ${new Date(snapshot.periodEnd).toLocaleDateString("fr-FR", { timeZone: "UTC" })}`,
      ],
      ["Devise", snapshot.currencyCode],
    ];
    let y = 610;
    for (const [label, value] of facts) {
      page.drawText(label, { x: 48, y, size: 10, font: regular, color: muted });
      page.drawText(value, { x: 350, y, size: 10, font: regular, color: navy });
      page.drawLine({
        start: { x: 48, y: y - 10 },
        end: { x: 547, y: y - 10 },
        thickness: 0.5,
        color: rgb(0.85, 0.87, 0.9),
      });
      y -= 36;
    }
    const tableHeader = () => {
      page.drawText("Désignation", { x: 48, y, size: 9, font: bold, color: navy });
      page.drawText("Qté", { x: 314, y, size: 9, font: bold, color: navy });
      page.drawText("Prix unitaire", { x: 350, y, size: 9, font: bold, color: navy });
      page.drawText("Total", { x: 475, y, size: 9, font: bold, color: navy });
      y -= 22;
    };
    const nextPage = () => {
      page = document.addPage([595.28, 841.89]);
      page.drawText(`Facture n° ${snapshot.legalNumber} - suite`, {
        x: 48,
        y: 785,
        size: 13,
        font: bold,
        color: navy,
      });
      y = 750;
    };
    if (snapshot.lines !== undefined && snapshot.lines.length > 0) {
      tableHeader();
      for (const line of snapshot.lines) {
        if (y < 115) {
          nextPage();
          tableHeader();
        }
        page.drawText(line.quantity, { x: 314, y, size: 9, font: regular, color: navy });
        page.drawText(line.unitAmount, { x: 350, y, size: 9, font: regular, color: navy });
        page.drawText(line.totalAmount, { x: 475, y, size: 9, font: regular, color: navy });
        for (const text of wrapDescription(line.description, regular)) {
          if (y < 115) {
            nextPage();
            tableHeader();
          }
          page.drawText(text, { x: 48, y, size: 9, font: regular, color: muted });
          y -= 13;
        }
        y -= 9;
      }
    }
    if (y < 225) nextPage();
    const totals: [string, string][] = [
      ["Sous-total", snapshot.subtotalAmount],
      ["Remise", snapshot.discountAmount],
      ["Taxes", snapshot.taxAmount],
      ["Total TTC", snapshot.totalAmount],
    ];
    for (const [label, value] of totals) {
      page.drawText(label, { x: 48, y, size: 10, font: regular, color: muted });
      page.drawText(value, {
        x: 350,
        y,
        size: 10,
        font: label === "Total TTC" ? bold : regular,
        color: navy,
      });
      page.drawLine({
        start: { x: 48, y: y - 10 },
        end: { x: 547, y: y - 10 },
        thickness: 0.5,
        color: rgb(0.85, 0.87, 0.9),
      });
      y -= 30;
    }
    page.drawText(`Empreinte: ${financialDocument.sourceSnapshotHash}`, {
      x: 48,
      y: 85,
      size: 6.5,
      font: regular,
      color: muted,
    });
    if (typeof snapshot.issuer.legalMentions === "string")
      page.drawText(snapshot.issuer.legalMentions.slice(0, 180), {
        x: 48,
        y: 52,
        size: 7,
        font: regular,
        color: muted,
        maxWidth: 499,
        lineHeight: 9,
      });
    page.drawText("Document généré depuis le snapshot immuable de la facture.", {
      x: 48,
      y: 35,
      size: 8,
      font: regular,
      color: muted,
    });
    const pages = document.getPages();
    for (const [index, current] of pages.entries()) {
      current.drawText(`${String(index + 1)} / ${String(pages.length)}`, {
        x: 505,
        y: 35,
        size: 8,
        font: regular,
        color: muted,
      });
    }
    return Buffer.from(await document.save());
  }
}
