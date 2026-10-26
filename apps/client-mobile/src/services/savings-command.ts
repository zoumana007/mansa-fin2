import * as SecureStore from "expo-secure-store";
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from "expo-crypto";
import type { ClientSession } from "../api/client-session";
import { walletStatementApiBaseUrl } from "../api/wallet-statement-pdf";
import { createSavingsCommandFlow } from "./savings-command-flow";
const locks = new Map<string, { busy: boolean }>();

export async function createPrivateSavingsCommand(session: ClientSession) {
  const scope = JSON.stringify([walletStatementApiBaseUrl(session), session.payerWalletId]);
  const key = `mansa.savings.command.v1.${await digestStringAsync(CryptoDigestAlgorithm.SHA256, scope)}`;
  const lock = locks.get(key) ?? { busy: false };
  locks.set(key, lock);
  return createSavingsCommandFlow(
    session,
    {
      read: () => SecureStore.getItemAsync(key),
      write: (value) => SecureStore.setItemAsync(key, value),
      remove: () => SecureStore.deleteItemAsync(key),
    },
    randomUUID,
    undefined,
    lock,
  );
}
