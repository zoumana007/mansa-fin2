import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";

import type { ClientSession } from "../api/client-session";
import {
  getPaymentConversationDeviceKeys,
  submitPaymentConversationEnvelopes,
  type ConversationRecipientDeviceKey,
} from "../api/payment-conversations";
import {
  assessConversationKeyTrust,
  trustConversationKeys,
  type ConversationDeviceFingerprint,
} from "./payment-conversation-key-trust";
import {
  encryptConversationEnvelope,
  ensureConversationCryptoReady,
} from "./payment-conversation-crypto";

const secureStore = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
};

export class ConversationKeyConfirmationRequired extends Error {
  constructor(readonly keys: ConversationDeviceFingerprint[]) {
    super("Une nouvelle clé de conversation doit être confirmée.");
  }
}

function remoteFingerprints(
  keys: ConversationRecipientDeviceKey[],
  ownKeyId: string,
): ConversationDeviceFingerprint[] {
  return keys
    .filter((key) => key.keyId !== ownKeyId && !key.isCurrentUser)
    .map(({ keyId, userId, fingerprint }) => ({ keyId, userId, fingerprint }));
}

export async function confirmConversationKeys(
  session: ClientSession,
  conversationReference: string,
) {
  const { material } = await ensureConversationCryptoReady(session);
  const keys = await getPaymentConversationDeviceKeys(session, conversationReference);
  await trustConversationKeys(
    secureStore,
    conversationReference,
    remoteFingerprints(keys, material.keyId),
  );
}

/**
 * Encrypts before transport. A key change intentionally stops delivery until
 * the user confirms it through `confirmConversationKeys`.
 */
export async function sendEncryptedConversationMessage(
  session: ClientSession,
  conversationReference: string,
  plaintext: string,
) {
  const { material } = await ensureConversationCryptoReady(session);
  const recipientKeys = await getPaymentConversationDeviceKeys(session, conversationReference);
  const remoteKeys = remoteFingerprints(recipientKeys, material.keyId);
  const trust = await assessConversationKeyTrust(secureStore, conversationReference, remoteKeys);
  if (trust !== "TRUSTED") throw new ConversationKeyConfirmationRequired(remoteKeys);

  return submitPaymentConversationEnvelopes(session, conversationReference, {
    clientMessageId: Crypto.randomUUID(),
    envelopes: recipientKeys.map((recipient) =>
      encryptConversationEnvelope(material, {
        recipientKeyId: recipient.keyId,
        recipientPublicKey: recipient.publicKey,
        plaintext,
      }),
    ),
  });
}
