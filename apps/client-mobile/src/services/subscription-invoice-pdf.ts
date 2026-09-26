import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import type { ClientSession } from "../api/client-session";
import {
  subscriptionInvoicePdfFileName,
  subscriptionInvoicePdfUrl,
} from "../api/subscription-invoice-pdf";

/** Downloads an authenticated invoice into Mansa's private document storage. */
export async function downloadAndShareSubscriptionInvoicePdf(
  session: ClientSession,
  invoiceReference: string,
): Promise<string> {
  const documentDirectory = FileSystem.documentDirectory;
  if (documentDirectory === null)
    throw new Error("Le stockage sécurisé de cet appareil n’est pas disponible.");

  const result = await FileSystem.downloadAsync(
    subscriptionInvoicePdfUrl(session, invoiceReference),
    `${documentDirectory}${subscriptionInvoicePdfFileName(invoiceReference)}`,
    { headers: { authorization: `Bearer ${session.accessToken}` } },
  );
  if (result.status < 200 || result.status >= 300)
    throw new Error("La facture PDF n’a pas pu être téléchargée.");
  if (!(await Sharing.isAvailableAsync()))
    throw new Error("Le partage de fichiers n’est pas disponible sur cet appareil.");

  await Sharing.shareAsync(result.uri, {
    UTI: "com.adobe.pdf",
    mimeType: "application/pdf",
    dialogTitle: "Enregistrer ou partager la facture Mansa",
  });
  return result.uri;
}
