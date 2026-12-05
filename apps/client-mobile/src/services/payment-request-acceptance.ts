import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import type { ClientSession } from "../api/client-session";
import {
  parsePaymentRequestIntent,
  type PaymentRequestIntent,
} from "../api/payment-request-intent";
import {
  acceptClientPaymentRequest,
  readTerminalPaymentRequest,
  reconcileRequestAcceptance,
  type ClientPaymentRequest,
} from "../api/transfers";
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
    const clearJournal = () =>
      SecureStore.deleteItemAsync(storageKey).then(
        () => true,
        () => false,
      );
    const finishAccepted = async (result: ClientPaymentRequest, recovered: boolean) => {
      if (
        result.status !== "ACCEPTED" ||
        result.publicReference !== intent.reference ||
        result.currencyCode !== intent.currencyCode ||
        (result.amount !== null && result.amount !== intent.command.amount)
      )
        throw new Error("Le résultat du paiement ne correspond pas à la demande.");
      const confirmation = parseRequestConfirmation(result.confirmation, intent.currencyCode);
      if (
        (recovered || result.confirmation != null) &&
        (confirmation?.amount !== intent.command.amount ||
          confirmation.totalDebit !== intent.command.expectedTotalDebit)
      )
        throw new Error("La confirmation ne correspond pas au total autorisé.");
      return { outcome: "accepted" as const, result, closed: await clearJournal() };
    };
    const recover = async () => {
      const accepted = await reconcileRequestAcceptance(
        session,
        intent.reference,
        intent.command,
      ).catch(() => null);
      if (accepted !== null) return finishAccepted(accepted, true);
      const result = await readTerminalPaymentRequest(session, intent.reference).catch(() => null);
      if (result === null) return null;
      return { outcome: "terminal" as const, result, closed: await clearJournal() };
    };
    if (previous !== null) {
      const known = await recover();
      if (known !== null) return known;
    }
    if (previous === null) await SecureStore.setItemAsync(storageKey, serialized);
    let response: Awaited<ReturnType<typeof acceptClientPaymentRequest>>;
    try {
      response = await acceptClientPaymentRequest(session, intent.reference, intent.command);
    } catch (error) {
      const known = await recover();
      if (known !== null) return known;
      throw error;
    }
    return await finishAccepted(response, false);
  } finally {
    active.delete(storageKey);
  }
}
