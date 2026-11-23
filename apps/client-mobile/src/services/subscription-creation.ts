import type { ClientSession } from "../api/client-session";
import { createClientSubscription } from "../api/client-subscriptions";

type CreationInput = Omit<Parameters<typeof createClientSubscription>[1], "requestKey">;
type CreatedSubscription = Awaited<ReturnType<typeof createClientSubscription>>;

interface CreationKeyStore {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  digest(value: string): Promise<string>;
  newKey(): string;
}

const pending = new Map<string, Promise<CreatedSubscription>>();

export async function createSubscriptionWithRecovery(
  session: ClientSession,
  input: CreationInput,
  store: CreationKeyStore,
  fetcher?: typeof fetch,
  isCurrent: () => boolean = () => true,
) {
  const scope = JSON.stringify([
    session.apiBaseUrl.replace(/\/$/, ""),
    session.payerWalletId,
    input,
  ]);
  const storageKey = `mansa.subscription.creation.v1.${await store.digest(scope)}`;
  const inFlight = pending.get(storageKey);
  if (inFlight !== undefined) return inFlight;

  const run = async () => {
    const saved = await store.read(storageKey);
    const requestKey = saved ?? store.newKey();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestKey))
      throw new Error("Impossible de vérifier la création enregistrée sur cet appareil.");
    if (saved === null) await store.write(storageKey, requestKey);
    if (!isCurrent()) throw new Error("La session a changé avant l’envoi.");
    const created = await createClientSubscription(session, { ...input, requestKey }, fetcher);
    // A retained key can safely replay this result if device cleanup fails.
    await store.remove(storageKey).catch(() => undefined);
    return created;
  };
  const queued = Promise.resolve().then(run);
  pending.set(storageKey, queued);
  try {
    return await queued;
  } finally {
    pending.delete(storageKey);
  }
}

export async function createPrivateSubscription(
  session: ClientSession,
  input: CreationInput,
  isCurrent: () => boolean,
) {
  const [store, crypto] = await Promise.all([import("expo-secure-store"), import("expo-crypto")]);
  const options = { keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
  return createSubscriptionWithRecovery(
    session,
    input,
    {
      read: (key) => store.getItemAsync(key, options),
      write: (key, value) => store.setItemAsync(key, value, options),
      remove: (key) => store.deleteItemAsync(key, options),
      digest: (value) => crypto.digestStringAsync(crypto.CryptoDigestAlgorithm.SHA256, value),
      newKey: crypto.randomUUID,
    },
    undefined,
    isCurrent,
  );
}
