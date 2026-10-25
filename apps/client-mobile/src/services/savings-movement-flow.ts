import type { ClientSession } from "../api/client-session";
import { fundClientSavingsVault, withdrawClientSavingsVault } from "../api/savings";
import { confirmedSavingsMovement } from "../api/savings-contract";
import { walletStatementApiBaseUrl } from "../api/wallet-statement-pdf";

export interface SavingsMovementIntent {
  vaultId: string;
  walletId: string;
  amount: string;
  currencyCode: string;
  direction: "fund" | "withdraw";
}
export interface SavingsMovementRecord {
  version: 1;
  apiBaseUrl: string;
  intent: SavingsMovementIntent & { idempotencyKey: string };
  confirmed: { id: string; status: "POSTED" } | null;
}
interface Store {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  remove(): Promise<void>;
}
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("record");
  return value as Record<string, unknown>;
};
function parseIntent(
  value: unknown,
  walletId: string,
): SavingsMovementIntent & { idempotencyKey: string } {
  const v = object(value);
  if (
    typeof v.vaultId !== "string" ||
    !uuid.test(v.vaultId) ||
    v.walletId !== walletId ||
    !uuid.test(walletId) ||
    typeof v.amount !== "string" ||
    !/^[1-9]\d{0,18}$/.test(v.amount) ||
    BigInt(v.amount) > 9223372036854775807n ||
    typeof v.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(v.currencyCode) ||
    (v.direction !== "fund" && v.direction !== "withdraw") ||
    typeof v.idempotencyKey !== "string" ||
    !/^savings-[a-f0-9-]{36}$/i.test(v.idempotencyKey) ||
    !uuid.test(v.idempotencyKey.slice(8))
  )
    throw Error("intent");
  return {
    vaultId: v.vaultId,
    walletId,
    amount: v.amount,
    currencyCode: v.currencyCode,
    direction: v.direction,
    idempotencyKey: v.idempotencyKey,
  };
}
function confirmation(value: unknown): { id: string; status: "POSTED" } {
  confirmedSavingsMovement(value);
  const v = object(value);
  if (typeof v.id !== "string" || !uuid.test(v.id)) throw Error("confirmation");
  return { id: v.id, status: "POSTED" };
}

/** One pending financial intent per account/origin. Restore never sends money. */
export function createSavingsMovementFlow(
  session: ClientSession,
  store: Store,
  newKey: () => string,
  send: (intent: SavingsMovementRecord["intent"]) => Promise<unknown> = (intent) =>
    (intent.direction === "fund" ? fundClientSavingsVault : withdrawClientSavingsVault)(
      session,
      intent.vaultId,
      { walletId: intent.walletId, amount: intent.amount, idempotencyKey: intent.idempotencyKey },
    ),
  lock = { busy: false },
) {
  const base = walletStatementApiBaseUrl(session);
  const read = async (): Promise<SavingsMovementRecord | null> => {
    const raw = await store.read();
    if (raw === null) return null;
    try {
      if (raw.length > 4096) throw Error("size");
      const v = object(JSON.parse(raw));
      if (v.version !== 1 || v.apiBaseUrl !== base) throw Error("scope");
      return {
        version: 1,
        apiBaseUrl: base,
        intent: parseIntent(v.intent, session.payerWalletId),
        confirmed: v.confirmed === null ? null : confirmation(v.confirmed),
      };
    } catch {
      throw Error(
        "Le mouvement enregistré est invalide. Ne créez pas de doublon ; contactez l’assistance.",
      );
    }
  };
  const exclusive = async <T>(task: () => Promise<T>): Promise<T> => {
    if (lock.busy) throw Error("Un mouvement d’épargne est déjà en cours.");
    lock.busy = true;
    try {
      return await task();
    } finally {
      lock.busy = false;
    }
  };
  const confirm = async (record: SavingsMovementRecord): Promise<SavingsMovementRecord> => {
    if (record.confirmed !== null) return record;
    const result = confirmation(await send({ ...record.intent }));
    const saved = { ...record, confirmed: result };
    await store.write(JSON.stringify(saved));
    return saved;
  };
  return {
    restore: () => exclusive(read),
    submit: (intent: SavingsMovementIntent) =>
      exclusive(async () => {
        if ((await read()) !== null)
          throw Error("Vérifiez le mouvement enregistré avant d’en créer un autre.");
        const record: SavingsMovementRecord = {
          version: 1,
          apiBaseUrl: base,
          intent: parseIntent(
            { ...intent, idempotencyKey: `savings-${newKey()}` },
            session.payerWalletId,
          ),
          confirmed: null,
        };
        await store.write(JSON.stringify(record));
        return confirm(record);
      }),
    reconcile: () =>
      exclusive(async () => {
        const record = await read();
        return record === null ? null : confirm(record);
      }),
    acknowledge: (id: string) =>
      exclusive(async () => {
        const record = await read();
        if (record?.confirmed?.id !== id)
          throw Error("Le mouvement n’est pas confirmé. Il reste enregistré.");
        await store.remove();
      }),
  };
}
