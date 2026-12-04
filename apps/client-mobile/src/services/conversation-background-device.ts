import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { ClientSession } from "../api/client-session";
import {
  parseConversationBackground,
  type ConversationBackgroundId,
} from "../theme/conversation-background";
import { loadHomeAppearance, pickHomePhoto, saveHomeAppearance } from "./home-appearance-device";

type Scope = Pick<ClientSession, "apiBaseUrl" | "payerWalletId">;
export type ConversationBackground =
  { kind: "preset"; id: ConversationBackgroundId } | { kind: "photo"; uri: string };
const photoScope = (scope: Scope, reference: string): Scope => ({
  apiBaseUrl: scope.apiBaseUrl,
  payerWalletId: JSON.stringify(["conversation-background", scope.payerWalletId, reference]),
});
async function presetKey(scope: Scope, reference: string) {
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    JSON.stringify([scope.apiBaseUrl.replace(/\/$/, ""), scope.payerWalletId, reference]),
  );
  return `mansa.conversation.background.v1.${hash}`;
}

export async function loadConversationBackground(
  scope: Scope,
  reference: string,
): Promise<ConversationBackground> {
  const photo = await loadHomeAppearance(photoScope(scope, reference));
  if (photo.kind === "photo") return { kind: "photo", uri: photo.uri };
  return {
    kind: "preset",
    id: parseConversationBackground(
      await SecureStore.getItemAsync(await presetKey(scope, reference)),
    ),
  };
}

export async function saveConversationPreset(
  scope: Scope,
  reference: string,
  id: ConversationBackgroundId,
): Promise<ConversationBackground> {
  await SecureStore.setItemAsync(await presetKey(scope, reference), id);
  await saveHomeAppearance(photoScope(scope, reference), { kind: "obsidian" });
  return { kind: "preset", id };
}

export async function importConversationPhoto(
  scope: Scope,
  reference: string,
): Promise<ConversationBackground | null> {
  const selected = await pickHomePhoto();
  if (selected === null) return null;
  try {
    const saved = await saveHomeAppearance(photoScope(scope, reference), selected.appearance);
    if (saved.kind !== "photo") throw new Error("Impossible d’enregistrer la photo.");
    return { kind: "photo", uri: saved.uri };
  } finally {
    selected.dispose();
  }
}
