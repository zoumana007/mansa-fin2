import type { ClientSession } from "../api/client-session";
import { isValidInvoicePdfDownload } from "../api/subscription-invoice-pdf";
import { walletStatementApiBaseUrl } from "../api/wallet-statement-pdf";

// Technical device protection, not a server retention or document-generation policy.
export const PRIVATE_DOCUMENT_MAX_BYTES = 32 * 1024 * 1024;
export const PRIVATE_PDF_MAX_BYTES = PRIVATE_DOCUMENT_MAX_BYTES;
export const PRIVATE_PDF_TAIL_BYTES = 1024;

export interface PrivatePdfDevice {
  documentDirectory: string | null;
  isSharingAvailable(): Promise<boolean>;
  makeDirectory(directory: string): Promise<void>;
  download(
    url: string,
    destination: string,
    authorization: string,
  ): Promise<{ status: number; headers: Record<string, string>; uri: string }>;
  readPrefix(uri: string): Promise<string>;
  readTail(uri: string, position: number, length: number): Promise<string>;
  fileSize(uri: string): Promise<number>;
  share(uri: string, title: string): Promise<void>;
  removeDirectory(directory: string): Promise<void>;
}

function hasPdfTrailer(base64: string, size: number): boolean {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  if (base64.length > Math.ceil(PRIVATE_PDF_TAIL_BYTES / 3) * 4 || base64.length % 4 !== 0)
    return false;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return false;
  let bits = 0;
  let remaining = 0;
  let text = "";
  for (const character of base64.replace(/=+$/, "")) {
    bits = (bits << 6) | alphabet.indexOf(character);
    remaining += 6;
    if (remaining >= 8) {
      remaining -= 8;
      text += String.fromCharCode((bits >>> remaining) & 255);
    }
  }
  if (text.length !== Math.min(size, PRIVATE_PDF_TAIL_BYTES)) return false;
  const offset = /(?:^|[\r\n])startxref[ \t]*[\r\n]+([0-9]+)[ \t]*[\r\n]+%%EOF[ \t\r\n]*$/.exec(
    text,
  )?.[1];
  return (
    offset !== undefined &&
    Number.isSafeInteger(Number(offset)) &&
    Number(offset) > 0 &&
    Number(offset) < size
  );
}

export async function downloadPrivatePdf(
  session: ClientSession,
  input: { url: string; fileName: string; dialogTitle: string },
  device: PrivatePdfDevice,
): Promise<string> {
  return downloadPrivateDocument(session, { ...input, format: "pdf" }, device);
}

export async function downloadPrivateDocument(
  session: ClientSession,
  input: { url: string; fileName: string; dialogTitle: string; format: "pdf" | "csv" },
  device: PrivatePdfDevice,
  canShare: () => boolean = () => true,
): Promise<string> {
  // All authorization and file decisions use the same values, including after awaits.
  const request = Object.freeze({
    url: input.url,
    fileName: input.fileName,
    dialogTitle: input.dialogTitle,
    format: input.format,
  });
  const authorization = `Bearer ${session.accessToken}`;
  const storageDirectory = device.documentDirectory;
  const ensureSelected = () => {
    if (!canShare()) throw new Error("Le document n’est plus sélectionné.");
  };
  if (
    !["pdf", "csv"].includes(request.format) ||
    !/^[A-Za-z0-9_-]+\.(pdf|csv)$/.test(request.fileName) ||
    !request.fileName.endsWith(`.${request.format}`)
  )
    throw new Error("Nom de fichier documentaire invalide.");
  const base = new URL(walletStatementApiBaseUrl(session)),
    download = new URL(request.url);
  if (
    download.origin !== base.origin ||
    download.username !== "" ||
    download.password !== "" ||
    download.search ||
    download.hash
  )
    throw new Error("Destination du téléchargement documentaire invalide.");
  if (storageDirectory === null)
    throw new Error("Le stockage sécurisé de cet appareil n’est pas disponible.");
  ensureSelected();
  if (!(await device.isSharingAvailable()))
    throw new Error("Le partage de fichiers n’est pas disponible sur cet appareil.");
  ensureSelected();
  const directory = `${storageDirectory}${request.format}-${String(Date.now())}-${Math.random().toString(36).slice(2)}/`;
  try {
    await device.makeDirectory(directory);
    ensureSelected();
    const destination = `${directory}${request.fileName}`;
    const result = await device.download(request.url, destination, authorization);
    ensureSelected();
    if (result.uri !== destination || result.status !== 200)
      throw new Error("Le document n’a pas pu être téléchargé.");
    const size = await device.fileSize(result.uri);
    ensureSelected();
    if (!Number.isSafeInteger(size) || size <= 5 || size > PRIVATE_DOCUMENT_MAX_BYTES)
      throw new Error("La taille du document est invalide ou dépasse la limite de téléchargement.");
    const header = (name: string) =>
      Object.entries(result.headers).find(([key]) => key.toLowerCase() === name)?.[1];
    const length = header("content-length");
    const encoding = header("content-encoding")?.trim().toLowerCase();
    // Compressed wire length differs from the decoded local file length.
    if (length !== undefined && (encoding === undefined || encoding === "identity")) {
      if (
        !/^[1-9]\d*$/.test(length) ||
        !Number.isSafeInteger(Number(length)) ||
        Number(length) !== size
      )
        throw new Error("Le téléchargement documentaire est incomplet. Réessayez.");
    }
    const prefix = await device.readPrefix(result.uri);
    ensureSelected();
    const valid =
      request.format === "pdf"
        ? isValidInvoicePdfDownload(result.status, result.headers, prefix)
        : header("content-type")?.split(";")[0]?.trim().toLowerCase() === "text/csv" &&
          prefix === "c2NoZW0=";
    if (!valid) throw new Error("Le fichier reçu ne correspond pas au format demandé. Réessayez.");
    if (request.format === "pdf") {
      const length = Math.min(size, PRIVATE_PDF_TAIL_BYTES);
      const trailer = await device.readTail(result.uri, size - length, length);
      if (!hasPdfTrailer(trailer, size))
        throw new Error("Le PDF téléchargé est incomplet. Réessayez.");
    }
    ensureSelected();
    await device.share(result.uri, request.dialogTitle);
    return result.uri;
  } catch (error) {
    await device.removeDirectory(directory).catch(() => undefined);
    throw error;
  }
}
