import * as DocumentPicker from "expo-document-picker";
import * as Crypto from "expo-crypto";
import { File, Paths } from "expo-file-system";
export interface PrivateDocumentSelection {
  name: string;
  contentType: string;
  byteSize: number;
  read(): Promise<Uint8Array<ArrayBuffer>>;
  dispose(): Promise<void>;
}

export async function pickPrivateDocument(
  types: readonly string[],
  validate: (file: PrivateDocumentSelection) => void,
): Promise<PrivateDocumentSelection | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: [...types],
    multiple: false,
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) throw new Error("Aucun document sélectionné.");
  const file = new File(asset.uri);
  // Only delete the picker copy inside this application's cache, never an original.
  const cache = `${Paths.cache.uri.replace(/\/$/, "")}/`;
  const cached = file.uri.startsWith(cache);
  let removed = false;
  const selection: PrivateDocumentSelection = {
    name: asset.name,
    contentType: asset.mimeType ?? "",
    byteSize: file.size,
    read: async () => {
      if (file.size !== selection.byteSize) throw new Error("Le fichier a changé.");
      return new Uint8Array(await file.arrayBuffer());
    },
    dispose: () => {
      if (cached && !removed) {
        removed = true;
        if (file.exists) file.delete();
      }
      return Promise.resolve();
    },
  };
  try {
    if (!cached) throw new Error("La copie privée du document est indisponible.");
    validate(selection);
    return selection;
  } catch (error) {
    await selection.dispose();
    throw error;
  }
}

export async function digestPrivateDocument(bytes: Uint8Array<ArrayBuffer>) {
  const digest = new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes));
  return Array.from(digest, (value) => value.toString(16).padStart(2, "0")).join("");
}
