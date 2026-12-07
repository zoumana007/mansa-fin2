import * as FileSystem from "expo-file-system/legacy";
import { File } from "expo-file-system";
import { fetch as expoFetch } from "expo/fetch";
import * as Sharing from "expo-sharing";
import type { ClientSession } from "../api/client-session";
import { downloadPrivateDocument } from "./private-pdf-download";
import { streamPrivateDocument } from "./private-document-transport";

export function downloadAndSharePrivatePdf(
  session: ClientSession,
  input: { url: string; fileName: string; dialogTitle: string },
  canShare?: () => boolean,
): Promise<string> {
  return downloadAndSharePrivateDocument(session, { ...input, format: "pdf" }, canShare);
}

export function downloadAndSharePrivateDocument(
  session: ClientSession,
  input: { url: string; fileName: string; dialogTitle: string; format: "pdf" | "csv" },
  canShare?: () => boolean,
): Promise<string> {
  const request = Object.freeze({
    url: input.url,
    fileName: input.fileName,
    dialogTitle: input.dialogTitle,
    format: input.format,
  });
  return downloadPrivateDocument(
    session,
    request,
    {
      // Sharing can consume the file after shareAsync returns; keep successful
      // copies in reclaimable app cache, not in the persistent documents folder.
      documentDirectory: FileSystem.cacheDirectory,
      isSharingAvailable: () => Sharing.isAvailableAsync(),
      makeDirectory: (directory) =>
        FileSystem.makeDirectoryAsync(directory, { intermediates: true }),
      download: (url, destination, authorization) =>
        streamPrivateDocument(
          { url, uri: destination, authorization, format: request.format },
          expoFetch,
          (uri) => {
            const file = new File(uri);
            file.create();
            const handle = file.open();
            return {
              write: (bytes) => {
                handle.writeBytes(bytes);
              },
              close: () => {
                handle.close();
              },
            };
          },
          canShare,
        ),
      readPrefix: (uri) =>
        FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.Base64,
          position: 0,
          length: 5,
        }),
      readTail: (uri, position, length) =>
        FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.Base64,
          position,
          length,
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
    },
    canShare,
  );
}
