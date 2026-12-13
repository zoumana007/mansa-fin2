import * as Crypto from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { Image } from "react-native";
import type { ClientSession } from "../api/client-session";
import {
  defaultHomeAppearance,
  defaultHomeFraming,
  homePhotoExtension,
  homePhotoName,
  maxHomePhotoBytes,
  parseHomeAppearance,
  type HomeAppearance,
  type StoredHomeAppearance,
} from "../theme/home-appearance";
import { pickPrivateDocument } from "./private-document-file";

type Scope = Pick<ClientSession, "apiBaseUrl" | "payerWalletId">;
const draftDirectory = () => new Directory(Paths.cache, "mansa-home-photo-draft");

type PickedPhoto = NonNullable<Awaited<ReturnType<typeof pickHomePhoto>>>;
let deferredPhoto: {
  scope: string;
  photo: PickedPhoto;
  expires: ReturnType<typeof setTimeout>;
} | null = null;
const scopeId = (scope: Scope) =>
  JSON.stringify([scope.apiBaseUrl.replace(/\/$/, ""), scope.payerWalletId]);

// Native file selection may background the app and trigger its biometric lock.
// Keep only one short-lived, in-memory handoff, available solely to the same wallet.
export function deferHomePhoto(scope: Scope, photo: PickedPhoto) {
  if (deferredPhoto !== null) {
    clearTimeout(deferredPhoto.expires);
    deferredPhoto.photo.dispose();
  }
  const expires = setTimeout(
    () => {
      deferredPhoto = null;
      photo.dispose();
    },
    5 * 60 * 1000,
  );
  deferredPhoto = { scope: scopeId(scope), photo, expires };
}

export function claimDeferredHomePhoto(scope: Scope) {
  if (deferredPhoto?.scope !== scopeId(scope)) return null;
  const { photo, expires } = deferredPhoto;
  deferredPhoto = null;
  clearTimeout(expires);
  return photo;
}

type AppearanceSurface = "home" | "finance" | "profile";

async function location(scope: Scope, surface: AppearanceSurface = "home") {
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    JSON.stringify([scope.apiBaseUrl.replace(/\/$/, ""), scope.payerWalletId]),
  );
  return {
    key: `mansa.${surface}.appearance.v1.${hash}`,
    directory: new Directory(Paths.document, `mansa-${surface}`, hash),
  };
}

function remove(file: File | null) {
  try {
    if (file?.exists) file.delete();
  } catch {
    /* Best effort for an app-owned copy only. */
  }
}

export async function pickHomePhoto() {
  const picked = await pickPrivateDocument(["image/jpeg", "image/png"], (file) => {
    if (file.byteSize <= 0 || file.byteSize > maxHomePhotoBytes)
      throw new Error("La photo doit faire au plus 8 Mo.");
  });
  if (picked === null) return null;
  let file: File | null = null;
  try {
    const bytes = await picked.read();
    const extension = homePhotoExtension(bytes);
    const directory = draftDirectory();
    directory.create({ intermediates: true, idempotent: true });
    file = new File(directory, `${Crypto.randomUUID()}.${extension}`);
    file.create({ overwrite: false });
    file.write(bytes);
    const { height, width } = await Image.getSize(file.uri);
    if (!Number.isFinite(width * height) || width < 1 || height < 1 || width * height > 24_000_000)
      throw new Error("Choisissez une photo de moins de 24 mégapixels.");
    return {
      appearance: { kind: "photo", uri: file.uri, ...defaultHomeFraming } as const,
      dispose: () => {
        remove(file);
      },
    };
  } catch (error) {
    remove(file);
    throw error;
  } finally {
    try {
      await picked.dispose();
    } catch {
      /* A picker cleanup failure must not replace the result. */
    }
  }
}

export async function loadHomeAppearance(scope: Scope, surface: AppearanceSurface = "home"): Promise<HomeAppearance> {
  const { key, directory } = await location(scope, surface);
  const prefs = parseHomeAppearance(await SecureStore.getItemAsync(key));
  if (prefs.kind !== "photo") return prefs;
  const { file: fileName, ...framing } = prefs;
  const file = new File(directory, fileName);
  return file.exists && file.size > 0 && file.size <= maxHomePhotoBytes
    ? { ...framing, uri: file.uri }
    : defaultHomeAppearance;
}

export async function saveHomeAppearance(
  scope: Scope,
  appearance: HomeAppearance,
  surface: AppearanceSurface = "home",
): Promise<HomeAppearance> {
  const { key, directory } = await location(scope, surface);
  const previous = parseHomeAppearance(await SecureStore.getItemAsync(key));
  const oldFile = previous.kind === "photo" ? new File(directory, previous.file) : null;
  let result = appearance;
  let stored: StoredHomeAppearance;
  let created: File | null = null;
  try {
    if (appearance.kind === "photo") {
      const { uri, ...framing } = appearance;
      const file = new File(uri);
      if (
        !homePhotoName.test(file.name) ||
        !file.exists ||
        file.size < 1 ||
        file.size > maxHomePhotoBytes
      )
        throw new Error("Cette photo n’est plus disponible.");
      if (uri !== oldFile?.uri) {
        if (new File(draftDirectory(), file.name).uri !== uri)
          throw new Error("Le fichier photo n’est pas autorisé.");
        directory.create({ intermediates: true, idempotent: true });
        created = new File(directory, file.name);
        await file.copy(created);
      }
      stored = { ...framing, file: file.name };
      result = { ...framing, uri: created?.uri ?? file.uri };
    } else stored = appearance;
    const serialized = JSON.stringify({ version: 1, ...stored });
    if (parseHomeAppearance(serialized).kind !== stored.kind)
      throw new Error("Le cadre de la photo n’est pas valide.");
    await SecureStore.setItemAsync(key, serialized);
  } catch (error) {
    remove(created);
    throw error;
  }
  if (result.kind !== "photo" || result.uri !== oldFile?.uri) remove(oldFile);
  return result;
}
