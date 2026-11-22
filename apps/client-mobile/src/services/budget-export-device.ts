import { Directory, File, Paths } from "expo-file-system";
import * as Crypto from "expo-crypto";
import * as Sharing from "expo-sharing";
import type { BudgetExportDevice } from "./budget-export";

export function createPrivateExportDevice(options: {
  fileNamePattern: RegExp;
  directoryPrefix: string;
  dialogTitle: string;
}) {
  return {
    available: () => Sharing.isAvailableAsync(),
    create: (contents: Uint8Array<ArrayBuffer> | string, fileName: string) => {
      if (!options.fileNamePattern.test(fileName)) throw new Error("Nom d’export invalide.");
      const directory = new Directory(
        Paths.cache,
        `${options.directoryPrefix}-${Crypto.randomUUID()}`,
      );
      const dispose = () => {
        if (directory.exists) directory.delete();
        return Promise.resolve();
      };
      try {
        directory.create();
        const file = new File(directory, fileName);
        file.create({ overwrite: false });
        file.write(contents);
        return Promise.resolve({ uri: file.uri, dispose });
      } catch (error) {
        if (directory.exists) directory.delete();
        throw error;
      }
    },
    share: (uri: string, format: "csv" | "pdf" = "csv") =>
      Sharing.shareAsync(uri, {
        mimeType: format === "pdf" ? "application/pdf" : "text/csv",
        UTI: format === "pdf" ? "com.adobe.pdf" : "public.comma-separated-values-text",
        dialogTitle: options.dialogTitle,
      }),
  };
}

export const budgetExportDevice: BudgetExportDevice = createPrivateExportDevice({
  fileNamePattern: /^mansa-budget-[0-9a-f-]{36}\.(csv|pdf)$/i,
  directoryPrefix: "mansa-budget",
  dialogTitle: "Enregistrer ou partager le suivi privé du budget",
});
