import type { ClientSession } from "../api/client-session";
import { walletStatementPdfFileName, walletStatementPdfUrl } from "../api/wallet-statement-pdf";
import { downloadAndSharePrivatePdf } from "./private-pdf";

export function downloadAndShareWalletStatementPdf(
  session: ClientSession,
  reference: string,
  canShare?: () => boolean,
): Promise<string> {
  return downloadAndSharePrivatePdf(
    session,
    {
      url: walletStatementPdfUrl(session, reference),
      fileName: walletStatementPdfFileName(reference),
      dialogTitle: "Enregistrer ou partager la copie privée du relevé Wallet",
    },
    canShare,
  );
}
