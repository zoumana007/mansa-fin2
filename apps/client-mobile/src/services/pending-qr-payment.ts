import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import type { ClientSession } from "../api/client-session";
import { parsePendingQr, type PendingQrPayment } from "../api/pending-qr-record";
import { payMerchantQr } from "../api/qr-payment";

const active = new Set<string>();
type Scope = Pick<ClientSession, "apiBaseUrl" | "payerWalletId">;
async function key(scope: Scope) {
  return `mansa.client.qr.v1.${await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify([scope.apiBaseUrl.replace(/\/$/, ""), scope.payerWalletId]))}`;
}

export async function loadPendingQr(scope: Scope) {
  return parsePendingQr(await SecureStore.getItemAsync(await key(scope)), scope.payerWalletId);
}

export async function submitPendingQr(session: ClientSession, intent: PendingQrPayment) {
  const storageKey = await key(session);
  if (active.has(storageKey)) throw new Error("Vérification QR déjà en cours.");
  active.add(storageKey);
  try {
    const stored = await SecureStore.getItemAsync(storageKey);
    const previous = parsePendingQr(stored, session.payerWalletId);
    const serialized = JSON.stringify({ version: 1, ...intent });
    parsePendingQr(serialized, session.payerWalletId);
    if (previous !== null && JSON.stringify(previous) !== JSON.stringify(intent))
      throw new Error("Une autre demande QR attend une vérification.");
    if (previous === null) await SecureStore.setItemAsync(storageKey, serialized);
    const payment = await payMerchantQr(session.apiBaseUrl, session.accessToken, intent.command);
    if (payment.amount !== intent.amount || payment.currencyCode !== intent.currencyCode)
      throw new Error("Montant ou devise inattendus.");
    await SecureStore.deleteItemAsync(storageKey).catch(() => undefined);
    return payment;
  } finally {
    active.delete(storageKey);
  }
}
