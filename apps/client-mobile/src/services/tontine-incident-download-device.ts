import { File, Paths } from "expo-file-system";
import * as Crypto from "expo-crypto";
import * as Sharing from "expo-sharing";
import type { IncidentDownloadDevice } from "./tontine-incident-download";

export const incidentDownloadDevice: IncidentDownloadDevice = {
  available: () => Sharing.isAvailableAsync(),
  create: (bytes, extension) => {
    const file = new File(Paths.cache, `mansa-justificatif-${Crypto.randomUUID()}.${extension}`);
    let created = false;
    const dispose = () => {
      if (file.exists) file.delete();
      return Promise.resolve();
    };
    try {
      file.create({ overwrite: false });
      created = true;
      file.write(bytes);
      return Promise.resolve({ uri: file.uri, dispose });
    } catch (error) {
      if (created && file.exists) file.delete();
      throw error;
    }
  },
  share: (uri, contentType) =>
    Sharing.shareAsync(uri, {
      mimeType: contentType,
      UTI:
        contentType === "application/pdf"
          ? "com.adobe.pdf"
          : contentType === "image/png"
            ? "public.png"
            : "public.jpeg",
      dialogTitle: "Justificatif Tontine",
    }),
};
