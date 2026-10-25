import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import { ConflictException } from "@nestjs/common";
import type { PDFDocument, PDFFont } from "pdf-lib";

const fonts = [
  ["NotoSans-Regular.ttf", "b85c38ecea8a7cfb39c24e395a4007474fa5a4fc864f6ee33309eb4948d232d5"],
  ["NotoSans-Bold.ttf", "c976e4b1b99edc88775377fcc21692ca4bfa46b6d6ca6522bfda505b28ff9d6a"],
] as const;
const characterSets = new WeakMap<PDFFont, Set<number>>();

/** Only bundled, pinned assets are parsed. Never accept an uploaded font or a remote URL. */
export async function embedReceiptUnicodeFonts(
  pdf: PDFDocument,
): Promise<{ regular: PDFFont; bold: PDFFont }> {
  const bytes = await Promise.all(
    fonts.map(async ([name, hash]) => {
      const data = await readFile(new URL(`./assets/fonts/receipt-v2/${name}`, import.meta.url));
      if (createHash("sha256").update(data).digest("hex") !== hash)
        throw new ConflictException("Receipt font integrity check failed");
      return data;
    }),
  );
  const [regularBytes, boldBytes] = bytes;
  if (!regularBytes || !boldBytes) throw new ConflictException("Receipt fonts missing");
  pdf.registerFontkit(fontkit);
  // Embed only glyphs used by this document. Disable discretionary Latin ligatures for extraction.
  const options = { subset: true, features: { liga: false, clig: false } };
  const regular = await pdf.embedFont(regularBytes, options);
  const bold = await pdf.embedFont(boldBytes, options);
  return { regular, bold };
}

/** Fontkit can silently emit .notdef; explicit coverage prevents lost or replaced identities. */
export function receiptUnicodeText(value: string, font: PDFFont): string {
  const normalized = value.normalize("NFC");
  let coverage = characterSets.get(font);
  if (!coverage) {
    coverage = new Set(font.getCharacterSet());
    characterSets.set(font, coverage);
  }
  for (const char of normalized) {
    if (char === "\n" || char === "\r") continue;
    const point = char.codePointAt(0);
    if (point === undefined || /[\p{Cc}\p{Cf}]/u.test(char) || !coverage.has(point))
      throw new ConflictException(
        "Ce texte n’est pas couvert par la police du reçu PDF. Le partage texte reste disponible.",
      );
  }
  return normalized;
}
