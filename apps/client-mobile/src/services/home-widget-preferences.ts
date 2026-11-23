import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { ClientSession } from "../api/client-session";
import { parseHomeWidgets, type HomeWidget } from "../theme/home-widgets";

export async function homeWidgetKey({
  apiBaseUrl,
  payerWalletId,
}: Pick<ClientSession, "apiBaseUrl" | "payerWalletId">) {
  const scope = JSON.stringify([apiBaseUrl.replace(/\/$/, ""), payerWalletId, "home"]);
  return `mansa.client.widgets.v1.${await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, scope)}`;
}

export async function loadHomeWidgets(key: string) {
  return parseHomeWidgets(await SecureStore.getItemAsync(key));
}

export async function saveHomeWidgets(key: string, widgets: readonly HomeWidget[]) {
  await SecureStore.setItemAsync(key, JSON.stringify({ version: 1, widgets }));
}
