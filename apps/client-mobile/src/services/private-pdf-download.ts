import type { ClientSession } from "../api/client-session";
import { isValidInvoicePdfDownload } from "../api/subscription-invoice-pdf";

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
  share(uri: string, title: string): Promise<void>;
  removeDirectory(directory: string): Promise<void>;
}

export async function downloadPrivatePdf(
  session: ClientSession,
  input: { url: string; fileName: string; dialogTitle: string },
  device: PrivatePdfDevice,
): Promise<string> {
  if (!/^[A-Za-z0-9_-]+\.pdf$/.test(input.fileName))
    throw new Error("Nom de fichier PDF invalide.");
  const base = new URL(session.apiBaseUrl),
    download = new URL(input.url);
  if (download.origin !== base.origin || download.username !== "" || download.password !== "")
    throw new Error("Destination du téléchargement PDF invalide.");
  if (device.documentDirectory === null)
    throw new Error("Le stockage sécurisé de cet appareil n’est pas disponible.");
  if (!(await device.isSharingAvailable()))
    throw new Error("Le partage de fichiers n’est pas disponible sur cet appareil.");
  const directory = `${device.documentDirectory}pdf-${String(Date.now())}-${Math.random().toString(36).slice(2)}/`;
  try {
    await device.makeDirectory(directory);
    const destination = `${directory}${input.fileName}`;
    const result = await device.download(input.url, destination, `Bearer ${session.accessToken}`);
    if (result.uri !== destination || result.status !== 200)
      throw new Error("Le PDF n’a pas pu être téléchargé.");
    const prefix = await device.readPrefix(result.uri);
    if (!isValidInvoicePdfDownload(result.status, result.headers, prefix))
      throw new Error("Le fichier reçu n’est pas un PDF valide. Réessayez.");
    await device.share(result.uri, input.dialogTitle);
    return result.uri;
  } catch (error) {
    await device.removeDirectory(directory).catch(() => undefined);
    throw error;
  }
}
