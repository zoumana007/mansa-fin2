import type { ClientSession } from "../api/client-session";
import { walletStatementCsvFileName, walletStatementCsvUrl } from "../api/wallet-statement-csv";
import { downloadAndSharePrivateDocument } from "./private-pdf";

export function downloadAndShareWalletStatementCsv(
  session: ClientSession,
  reference: string,
  canShare?: () => boolean,
): Promise<string> {
  return downloadAndSharePrivateDocument(
    session,
    {
      url: walletStatementCsvUrl(session, reference),
      fileName: walletStatementCsvFileName(reference),
      dialogTitle: "Enregistrer ou partager la copie privée CSV du relevé",
      format: "csv",
    },
    canShare,
  );
}
