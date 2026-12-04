import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import type { ClientSession } from "../api/client-session";
import { matchesPendingQr, parsePendingQr, type PendingQrPayment } from "../api/pending-qr-record";
import { payMerchantQr, verifyPendingMerchantQr } from "../api/qr-payment";

const active = new Set<string>();
type Scope = Pick<ClientSession, "apiBaseUrl" | "payerWalletId">;
async function key(scope: Scope) {
  return `mansa.client.qr.v1.${await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify([scope.apiBaseUrl.replace(/\/$/, ""), scope.payerWalletId]))}`;
}

export async function loadPendingQr(scope: Scope) {
  return parsePendingQr(await SecureStore.getItemAsync(await key(scope)), scope.payerWalletId);
}

export async function closePendingQr(scope: Scope, intent: PendingQrPayment) {
  const storageKey = await key(scope);
  if (active.has(storageKey)) throw new Error("Vérification QR déjà en cours.");
  active.add(storageKey);
  try {
    const stored = await SecureStore.getItemAsync(storageKey);
    const previous = parsePendingQr(stored, scope.payerWalletId);
    if (previous === null) return;
    if (!matchesPendingQr(previous, intent)) throw new Error("La demande QR locale a changé.");
    await SecureStore.deleteItemAsync(storageKey);
  } finally {
    active.delete(storageKey);
  }
}

export async function submitPendingQr(
  session: ClientSession,
  intent: PendingQrPayment,
  verifyOnly = false,
) {
  const storageKey = await key(session);
  if (active.has(storageKey)) throw new Error("Vérification QR déjà en cours.");
  active.add(storageKey);
  try {
    const stored = await SecureStore.getItemAsync(storageKey);
    const previous = parsePendingQr(stored, session.payerWalletId);
    const serialized = JSON.stringify({ version: 1, ...intent });
    parsePendingQr(serialized, session.payerWalletId);
    if (previous !== null && !matchesPendingQr(previous, intent))
      throw new Error("Une autre demande QR attend une vérification.");
    if (previous === null) await SecureStore.setItemAsync(storageKey, serialized);
    const checked = verifyOnly
      ? await verifyPendingMerchantQr(session.apiBaseUrl, session.accessToken, intent.command)
      : null;
    if (checked?.state === "UNKNOWN") return checked;
    if (checked?.state === "NOT_EXECUTED") {
      const closed = await SecureStore.deleteItemAsync(storageKey).then(
        () => true,
        () => false,
      );
      return { ...checked, closed };
    }
    const payment =
      checked?.payment ??
      (await payMerchantQr(session.apiBaseUrl, session.accessToken, intent.command));
    if (payment.amount !== intent.amount || payment.currencyCode !== intent.currencyCode)
      throw new Error("Montant ou devise inattendus.");
    const closed = await SecureStore.deleteItemAsync(storageKey).then(
      () => true,
      () => false,
    );
    return { state: "COMPLETED" as const, payment, closed };
  } finally {
    active.delete(storageKey);
  }
}
