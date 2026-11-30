import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import {
  base64_variants,
  crypto_box_easy,
  crypto_box_keypair,
  crypto_box_open_easy,
  from_base64,
  randombytes_buf,
  to_base64,
} from "react-native-libsodium";
import {
  registerConversationDeviceKey,
  type ConversationDeviceKey,
} from "../api/payment-conversations";
import type { ClientSession } from "../api/client-session";

const DEVICE_KEY_STORAGE_KEY = "mansa.payment-conversations.x25519.v1";
const NONCE_BYTES = 24;

export interface ConversationDeviceKeyMaterial {
  keyId: string;
  publicKey: string;
  privateKey: string;
}

export interface EncryptConversationEnvelopeInput {
  recipientKeyId: string;
  recipientPublicKey: string;
  plaintext: string;
}

export interface EncryptedConversationEnvelope {
  recipientKeyId: string;
  algorithm: "X25519_XSALSA20_POLY1305_V1";
  nonce: string;
  ciphertext: string;
}

function decode(value: string) {
  return from_base64(value, base64_variants.URLSAFE_NO_PADDING);
}

function encode(value: Uint8Array) {
  return to_base64(value, base64_variants.URLSAFE_NO_PADDING);
}

function parseStoredKey(value: string | null): ConversationDeviceKeyMaterial | null {
  if (value === null) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("keyId" in parsed) ||
      !("publicKey" in parsed) ||
      !("privateKey" in parsed) ||
      typeof parsed.keyId !== "string" ||
      typeof parsed.publicKey !== "string" ||
      typeof parsed.privateKey !== "string"
    )
      return null;
    if (decode(parsed.publicKey).length !== 32 || decode(parsed.privateKey).length !== 32)
      return null;
    return {
      keyId: parsed.keyId,
      publicKey: parsed.publicKey,
      privateKey: parsed.privateKey,
    };
  } catch {
    return null;
  }
}

/** Private key material is stored only in the platform's secure key store. */
export async function loadOrCreateConversationDeviceKey(): Promise<ConversationDeviceKeyMaterial> {
  const existing = parseStoredKey(await SecureStore.getItemAsync(DEVICE_KEY_STORAGE_KEY));
  if (existing !== null) return existing;

  const keyPair = crypto_box_keypair();
  const material: ConversationDeviceKeyMaterial = {
    keyId: Crypto.randomUUID(),
    publicKey: encode(keyPair.publicKey),
    privateKey: encode(keyPair.privateKey),
  };
  await SecureStore.setItemAsync(DEVICE_KEY_STORAGE_KEY, JSON.stringify(material));
  return material;
}

/**
 * Called only when the conversation feature is opened in a native build. It
 * publishes public material only; the private key never leaves SecureStore.
 */
export async function ensureConversationCryptoReady(
  session: ClientSession,
): Promise<{ material: ConversationDeviceKeyMaterial; registeredKey: ConversationDeviceKey }> {
  const material = await loadOrCreateConversationDeviceKey();
  const registeredKey = await registerConversationDeviceKey(session, {
    keyId: material.keyId,
    publicKey: material.publicKey,
  });
  return { material, registeredKey };
}

/**
 * `crypto_box` is authenticated public-key encryption. A separate envelope is
 * produced for every recipient device, so the API never receives plaintext.
 */
export function encryptConversationEnvelope(
  sender: ConversationDeviceKeyMaterial,
  input: EncryptConversationEnvelopeInput,
): EncryptedConversationEnvelope {
  const nonce = randombytes_buf(NONCE_BYTES);
  const ciphertext = crypto_box_easy(
    input.plaintext,
    nonce,
    decode(input.recipientPublicKey),
    decode(sender.privateKey),
  );
  return {
    recipientKeyId: input.recipientKeyId,
    algorithm: "X25519_XSALSA20_POLY1305_V1",
    nonce: encode(nonce),
    ciphertext: encode(ciphertext),
  };
}

export function decryptConversationEnvelope(
  recipient: ConversationDeviceKeyMaterial,
  senderPublicKey: string,
  envelope: Pick<EncryptedConversationEnvelope, "nonce" | "ciphertext">,
) {
  return crypto_box_open_easy(
    decode(envelope.ciphertext),
    decode(envelope.nonce),
    decode(senderPublicKey),
    decode(recipient.privateKey),
    "text",
  );
}
