import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import type { ClientSession } from "../api/client-session";
import {
  subscriptionInvoicePdfFileName,
  subscriptionInvoicePdfUrl,
  isValidInvoicePdfDownload,
} from "../api/subscription-invoice-pdf";

/** Downloads an authenticated invoice into Mansa's private document storage. */
export async function downloadAndShareSubscriptionInvoicePdf(
  session: ClientSession,
  invoiceReference: string,
): Promise<string> {
  const documentDirectory = FileSystem.documentDirectory;
  if (documentDirectory === null)
    throw new Error("Le stockage sécurisé de cet appareil n’est pas disponible.");
  if (!(await Sharing.isAvailableAsync()))
    throw new Error("Le partage de fichiers n’est pas disponible sur cet appareil.");

  const directory = `${documentDirectory}invoice-${Date.now()}-${Math.random().toString(36).slice(2)}/`;
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  const destination = `${directory}${subscriptionInvoicePdfFileName(invoiceReference)}`;
  try {
    const result = await FileSystem.downloadAsync(
      subscriptionInvoicePdfUrl(session, invoiceReference),
      destination,
      { headers: { authorization: `Bearer ${session.accessToken}` } },
    );
    if (result.status < 200 || result.status >= 300)
      throw new Error("La facture PDF n’a pas pu être téléchargée.");
    const prefix = await FileSystem.readAsStringAsync(result.uri, {
      encoding: FileSystem.EncodingType.Base64,
      position: 0,
      length: 5,
    });
    if (!isValidInvoicePdfDownload(result.status, result.headers, prefix))
      throw new Error("Le fichier reçu n’est pas une facture PDF valide. Réessayez.");

    await Sharing.shareAsync(result.uri, {
      UTI: "com.adobe.pdf",
      mimeType: "application/pdf",
      dialogTitle: "Enregistrer ou partager la facture Mansa",
    });
    return result.uri;
  } catch (error) {
    // Only this attempt's directory is removed; previous downloads are preserved.
    await FileSystem.deleteAsync(directory, { idempotent: true }).catch(() => undefined);
    throw error;
  }
}
