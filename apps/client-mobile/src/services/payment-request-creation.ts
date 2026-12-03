import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { ClientSession } from "../api/client-session";
import { withDocumentRequestDeadline } from "../api/document-request-deadline";
import {
  createClientPaymentRequest,
  reconcileClientPaymentRequest,
  type ClientPaymentRequest,
} from "../api/transfers";
import { createRequestCreationJournal, type RequestCreation } from "./request-creation-journal";

type Scope = Pick<ClientSession, "apiBaseUrl" | "payerWalletId">;
const journal = createRequestCreationJournal({
  read: SecureStore.getItemAsync,
  write: SecureStore.setItemAsync,
  remove: SecureStore.deleteItemAsync,
});

async function key(scope: Scope) {
  const scopeHash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    JSON.stringify([scope.apiBaseUrl.replace(/\/$/, ""), scope.payerWalletId]),
  );
  return `mansa.client.request-creation.v1.${scopeHash}`;
}

export async function loadRequestCreation(scope: Scope) {
  return journal.load(await key(scope));
}
export async function closeRequestCreation(scope: Scope, command: RequestCreation) {
  await journal.close(await key(scope), command);
}

function verifyResult(result: ClientPaymentRequest, original: RequestCreation) {
  if (
    !/^cpr_[a-f0-9]{32}$/.test(result.publicReference) ||
    result.currencyCode !== original.currencyCode ||
    result.amount !== (original.amount ?? null)
  )
    throw new Error("La réponse ne correspond pas à la demande d’origine.");
  return result;
}

export async function verifyRequestCreation(session: ClientSession) {
  return journal.reconcile(await key(session), async (original) => {
    const { request } = await withDocumentRequestDeadline((signal) =>
      reconcileClientPaymentRequest(session, original, (input, init) =>
        fetch(input, { ...init, signal, redirect: "error", cache: "no-store" }),
      ),
    );
    return request === null ? null : verifyResult(request, original);
  });
}

export async function submitRequestCreation(session: ClientSession, command: RequestCreation) {
  let status: number | undefined;
  return journal.run(
    await key(session),
    command,
    async (original) => {
      const result = await withDocumentRequestDeadline((signal) =>
        createClientPaymentRequest(session, original, async (input, init) => {
          const response = await fetch(input, {
            ...init,
            signal,
            redirect: "error",
            cache: "no-store",
          });
          status = response.status;
          return response;
        }),
      );
      return verifyResult(result, original);
    },
    () => status !== undefined && [400, 401, 403, 404, 422].includes(status),
  );
}
