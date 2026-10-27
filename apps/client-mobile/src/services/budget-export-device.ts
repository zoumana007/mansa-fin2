import { Directory, File, Paths } from "expo-file-system";
import * as Crypto from "expo-crypto";
import * as Sharing from "expo-sharing";
import type { BudgetExportDevice } from "./budget-export";

export const budgetExportDevice: BudgetExportDevice = {
  available: () => Sharing.isAvailableAsync(),
  create: (bytes, fileName) => {
    if (!/^mansa-budget-[0-9a-f-]{36}\.csv$/i.test(fileName))
      throw new Error("Nom d’export invalide.");
    const directory = new Directory(Paths.cache, `mansa-budget-${Crypto.randomUUID()}`);
    const dispose = () => {
      if (directory.exists) directory.delete();
      return Promise.resolve();
    };
    try {
      directory.create();
      const file = new File(directory, fileName);
      file.create({ overwrite: false });
      file.write(bytes);
      return Promise.resolve({ uri: file.uri, dispose });
    } catch (error) {
      if (directory.exists) directory.delete();
      throw error;
    }
  },
  share: (uri) =>
    Sharing.shareAsync(uri, {
      mimeType: "text/csv",
      UTI: "public.comma-separated-values-text",
      dialogTitle: "Enregistrer ou partager le suivi privé du budget",
    }),
};
