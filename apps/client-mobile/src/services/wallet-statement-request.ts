import * as SecureStore from "expo-secure-store";
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from "expo-crypto";
import type { ClientSession } from "../api/client-session";
import { walletStatementApiBaseUrl } from "../api/wallet-statement-pdf";
import { requestWalletStatement } from "../api/wallet-statements";
import { createWalletStatementRequestFlow } from "./wallet-statement-request-flow";

const locks = new Map<string, { busy: boolean }>();

/** Native adapter; no access token, balance or statement line is persisted. */
export async function createPrivateWalletStatementRequest(session: ClientSession) {
  const scope = JSON.stringify([walletStatementApiBaseUrl(session), session.payerWalletId]);
  const key = `mansa.statement.request.v1.${await digestStringAsync(CryptoDigestAlgorithm.SHA256, scope)}`;
  const lock = locks.get(key) ?? { busy: false };
  locks.set(key, lock);
  return createWalletStatementRequestFlow(
    session,
    {
      read: () => SecureStore.getItemAsync(key),
      write: (value) => SecureStore.setItemAsync(key, value),
      remove: () => SecureStore.deleteItemAsync(key),
    },
    randomUUID,
    requestWalletStatement,
    lock,
  );
}
