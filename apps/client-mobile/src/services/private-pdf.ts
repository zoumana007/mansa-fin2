import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import type { ClientSession } from "../api/client-session";
import { downloadPrivateDocument } from "./private-pdf-download";

export function downloadAndSharePrivatePdf(
  session: ClientSession,
  input: { url: string; fileName: string; dialogTitle: string },
): Promise<string> {
  return downloadAndSharePrivateDocument(session, { ...input, format: "pdf" });
}

export function downloadAndSharePrivateDocument(
  session: ClientSession,
  input: { url: string; fileName: string; dialogTitle: string; format: "pdf" | "csv" },
): Promise<string> {
  const request = Object.freeze({
    url: input.url,
    fileName: input.fileName,
    dialogTitle: input.dialogTitle,
    format: input.format,
  });
  return downloadPrivateDocument(session, request, {
    documentDirectory: FileSystem.documentDirectory,
    isSharingAvailable: () => Sharing.isAvailableAsync(),
    makeDirectory: (directory) => FileSystem.makeDirectoryAsync(directory, { intermediates: true }),
    download: (url, destination, authorization) =>
      FileSystem.downloadAsync(url, destination, { headers: { authorization } }),
    readPrefix: (uri) =>
      FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
        position: 0,
        length: 5,
      }),
    fileSize: async (uri) => {
      const info = await FileSystem.getInfoAsync(uri);
      return info.exists && !info.isDirectory ? info.size : 0;
    },
    share: (uri, dialogTitle) =>
      Sharing.shareAsync(uri, {
        UTI: request.format === "pdf" ? "com.adobe.pdf" : "public.comma-separated-values-text",
        mimeType: request.format === "pdf" ? "application/pdf" : "text/csv",
        dialogTitle,
      }),
    removeDirectory: (directory) => FileSystem.deleteAsync(directory, { idempotent: true }),
  });
}
