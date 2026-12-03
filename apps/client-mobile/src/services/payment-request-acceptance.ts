import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import type { ClientSession } from "../api/client-session";
import {
  parsePaymentRequestIntent,
  type PaymentRequestIntent,
} from "../api/payment-request-intent";
import { withDocumentRequestDeadline } from "../api/document-request-deadline";
import { acceptClientPaymentRequest } from "../api/transfers";
import { parseRequestConfirmation } from "../api/payment-request-confirmation";

type Scope = Pick<ClientSession, "apiBaseUrl" | "payerWalletId">;
const active = new Set<string>();
async function key(scope: Scope) {
  return `mansa.client.request-payment.v1.${await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify([scope.apiBaseUrl.replace(/\/$/, ""), scope.payerWalletId]))}`;
}

export async function loadRequestAcceptance(scope: Scope) {
  return parsePaymentRequestIntent(
    await SecureStore.getItemAsync(await key(scope)),
    scope.payerWalletId,
  );
}

export async function closeRequestAcceptance(scope: Scope, intent: PaymentRequestIntent) {
  const storageKey = await key(scope);
  if (active.has(storageKey)) throw new Error("Une vérification de paiement est déjà en cours.");
  active.add(storageKey);
  try {
    const saved = parsePaymentRequestIntent(
      await SecureStore.getItemAsync(storageKey),
      scope.payerWalletId,
    );
    if (saved === null) return;
    if (JSON.stringify(saved) !== JSON.stringify(intent))
      throw new Error("Le suivi local ne correspond pas au paiement confirmé.");
    await SecureStore.deleteItemAsync(storageKey);
  } finally {
    active.delete(storageKey);
  }
}

export async function submitRequestAcceptance(
  session: ClientSession,
  intent: PaymentRequestIntent,
) {
  const storageKey = await key(session);
  if (active.has(storageKey)) throw new Error("Une vérification de paiement est déjà en cours.");
  active.add(storageKey);
  try {
    const previous = parsePaymentRequestIntent(
      await SecureStore.getItemAsync(storageKey),
      session.payerWalletId,
    );
    const serialized = JSON.stringify({ version: 1, ...intent });
    parsePaymentRequestIntent(serialized, session.payerWalletId);
    if (previous !== null && JSON.stringify(previous) !== JSON.stringify(intent))
      throw new Error("Un paiement de demande doit d’abord être vérifié.");
    if (previous === null) await SecureStore.setItemAsync(storageKey, serialized);
    const response = await withDocumentRequestDeadline((signal) =>
      acceptClientPaymentRequest(session, intent.reference, intent.command, (input, init) =>
        fetch(input, { ...init, signal, redirect: "error", cache: "no-store" }),
      ),
    );
    if (
      response.status !== "ACCEPTED" ||
      response.publicReference !== intent.reference ||
      response.currencyCode !== intent.currencyCode ||
      (response.amount !== null && response.amount !== intent.command.amount)
    )
      throw new Error("Le résultat du paiement ne correspond pas à la demande.");
    const confirmation = parseRequestConfirmation(response.confirmation, intent.currencyCode);
    if (
      response.confirmation != null &&
      (confirmation?.amount !== intent.command.amount ||
        confirmation.totalDebit !== intent.command.expectedTotalDebit)
    )
      throw new Error("La confirmation ne correspond pas au total autorisé.");
    const closed = await SecureStore.deleteItemAsync(storageKey).then(
      () => true,
      () => false,
    );
    return { result: response, closed };
  } finally {
    active.delete(storageKey);
  }
}
