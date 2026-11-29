import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import type { ClientSession } from "./client-session";
import { createPendingTransferStore } from "./pending-transfer-store";
import type { PendingMansaTransfer } from "./pending-transfer-record";

export type { PendingMansaTransfer } from "./pending-transfer-record";

type Scope = Pick<ClientSession, "apiBaseUrl" | "payerWalletId">;
const store = createPendingTransferStore(SecureStore);

async function key(scope: Scope) {
  const digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    JSON.stringify([scope.apiBaseUrl.replace(/\/$/, ""), scope.payerWalletId]),
  );
  return `mansa.client.pending-transfer.v2.${digest}`;
}

export async function loadPendingMansaTransfer(scope: Scope) {
  return store.load(await key(scope), scope.payerWalletId);
}

export async function savePendingMansaTransfer(scope: Scope, input: PendingMansaTransfer) {
  return store.save(await key(scope), scope.payerWalletId, input);
}

export async function clearPendingMansaTransfer(
  scope: Scope,
  input: PendingMansaTransfer,
  legacy = false,
) {
  return store.clear(await key(scope), input, legacy);
}
