import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { ClientSession } from "../api/client-session";

export async function bannerPreferencesKey({
  apiBaseUrl,
  payerWalletId,
}: Pick<ClientSession, "apiBaseUrl" | "payerWalletId">) {
  const scope = JSON.stringify([apiBaseUrl.replace(/\/$/, ""), payerWalletId, "mansa-plus"]);
  return `mansa.client.promotions.v1.${await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, scope)}`;
}

export async function loadBannerPreference(key: string) {
  return (await SecureStore.getItemAsync(key)) === "hidden";
}

export async function saveBannerPreference(key: string, hidePromotions: boolean) {
  await SecureStore.setItemAsync(key, hidePromotions ? "hidden" : "visible");
}
