import * as SecureStore from "expo-secure-store";
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from "expo-crypto";
import type { ClientSession } from "../api/client-session";
import { walletStatementApiBaseUrl } from "../api/wallet-statement-pdf";
import { createBudgetCreationFlow } from "./budget-creation-flow";
const locks = new Map<string, { busy: boolean }>();
export async function createPrivateBudgetCreation(session: ClientSession) {
  const scope = JSON.stringify([walletStatementApiBaseUrl(session), session.payerWalletId]);
  const key = `mansa.budget.creation.v1.${await digestStringAsync(CryptoDigestAlgorithm.SHA256, scope)}`;
  const lock = locks.get(key) ?? { busy: false };
  locks.set(key, lock);
  return createBudgetCreationFlow(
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
