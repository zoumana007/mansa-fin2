import { ConflictException } from "@nestjs/common";

/** Signature check, not a parser, malware scan or legal validation. */
export function assertIncidentDocumentContent(bytes: Uint8Array, contentType: string) {
  const starts = (signature: readonly number[]) =>
    signature.every((value, index) => bytes[index] === value);
  const pdfHeader = Buffer.from(bytes.subarray(0, 8)).toString("latin1");
  const valid =
    contentType === "application/pdf"
      ? bytes.length >= 9 &&
        /^%PDF-(?:1\.[0-7]|2\.0)$/.test(pdfHeader) &&
        [10, 13].includes(bytes[8] ?? -1)
      : contentType === "image/png"
        ? bytes.length >= 8 && starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        : contentType === "image/jpeg"
          ? bytes.length >= 3 && starts([0xff, 0xd8, 0xff])
          : false;
  if (!valid)
    throw new ConflictException("Tontine evidence content does not match its declared type");
}
