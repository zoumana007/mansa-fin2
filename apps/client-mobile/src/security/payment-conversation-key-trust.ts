export interface ConversationDeviceFingerprint {
  keyId: string;
  userId: string;
  fingerprint: string;
}

export interface ConversationKeyTrustStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export type ConversationKeyTrustStatus = "TRUSTED" | "FIRST_USE" | "KEY_CHANGED";

interface StoredFingerprint {
  keyId: string;
  userId: string;
  fingerprint: string;
}

function storageKey(conversationReference: string) {
  return `mansa.payment-conversations.trust.${conversationReference}`;
}

function isStoredFingerprint(value: unknown): value is StoredFingerprint {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.keyId === "string" &&
    typeof candidate.userId === "string" &&
    typeof candidate.fingerprint === "string"
  );
}

function parse(value: string | null): StoredFingerprint[] {
  if (value === null) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isStoredFingerprint);
  } catch {
    return [];
  }
}

export async function assessConversationKeyTrust(
  store: ConversationKeyTrustStore,
  conversationReference: string,
  remoteKeys: ConversationDeviceFingerprint[],
): Promise<ConversationKeyTrustStatus> {
  const stored = parse(await store.getItem(storageKey(conversationReference)));
  if (stored.length === 0) return "FIRST_USE";
  const knownByKeyId = new Map(stored.map((item) => [item.keyId, item]));
  return remoteKeys.some((key) => {
    const known = knownByKeyId.get(key.keyId);
    return known?.userId !== key.userId || known.fingerprint !== key.fingerprint;
  })
    ? "KEY_CHANGED"
    : "TRUSTED";
}

/** Call only after the user has acknowledged a first use or a key change. */
export async function trustConversationKeys(
  store: ConversationKeyTrustStore,
  conversationReference: string,
  remoteKeys: ConversationDeviceFingerprint[],
) {
  await store.setItem(storageKey(conversationReference), JSON.stringify(remoteKeys));
}
