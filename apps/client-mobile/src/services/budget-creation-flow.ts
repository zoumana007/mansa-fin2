import type { ClientSession } from "../api/client-session";
import {
  createClientBudget,
  normalizeClientBudgetInput,
  type CreateClientBudgetInput,
} from "../api/budgets";
import { walletStatementApiBaseUrl } from "../api/wallet-statement-pdf";
export interface BudgetCreationRecord {
  version: 1;
  apiBaseUrl: string;
  body: ReturnType<typeof normalizeClientBudgetInput>;
  idempotencyKey: string;
  confirmedId: string | null;
}
interface Store {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  remove(): Promise<void>;
}
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const invalid = () =>
  Error("La création enregistrée est invalide. Contactez l’assistance avant de la remplacer.");
const object = (value: unknown): Record<string, unknown> => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
};
/** Native restore is read-only; only explicit reconciliation sends the same persisted key. */
export function createBudgetCreationFlow(
  session: ClientSession,
  store: Store,
  newKey: () => string,
  send: (input: CreateClientBudgetInput) => Promise<unknown> = (input) =>
    createClientBudget(session, input),
  lock = { busy: false },
) {
  const base = walletStatementApiBaseUrl(session);
  const body = (value: unknown) => {
    const normalized = normalizeClientBudgetInput(
      object(value) as unknown as CreateClientBudgetInput,
    );
    if (normalized.walletId !== session.payerWalletId) throw invalid();
    return normalized;
  };
  const read = async (): Promise<BudgetCreationRecord | null> => {
    const raw = await store.read();
    if (raw === null) return null;
    try {
      if (raw.length > 1800) throw invalid();
      const v = object(JSON.parse(raw));
      if (
        v.version !== 1 ||
        v.apiBaseUrl !== base ||
        typeof v.idempotencyKey !== "string" ||
        !v.idempotencyKey.startsWith("budget-") ||
        !uuid.test(v.idempotencyKey.slice(7)) ||
        (v.confirmedId !== null && (typeof v.confirmedId !== "string" || !uuid.test(v.confirmedId)))
      )
        throw invalid();
      return {
        version: 1,
        apiBaseUrl: base,
        body: body(v.body),
        idempotencyKey: v.idempotencyKey,
        confirmedId: v.confirmedId,
      };
    } catch {
      throw invalid();
    }
  };
  const exclusive = async <T>(task: () => Promise<T>) => {
    if (lock.busy) throw Error("Une création de budget est déjà en cours.");
    lock.busy = true;
    try {
      return await task();
    } finally {
      lock.busy = false;
    }
  };
  const confirm = async (saved: BudgetCreationRecord): Promise<BudgetCreationRecord> => {
    if (saved.confirmedId !== null) return saved;
    const response = object(await send({ ...saved.body, idempotencyKey: saved.idempotencyKey }));
    if (typeof response.id !== "string" || !uuid.test(response.id)) throw invalid();
    const confirmed = { ...saved, confirmedId: response.id };
    await store.write(JSON.stringify(confirmed));
    return confirmed;
  };
  return {
    restore: () => exclusive(read),
    submit: (input: CreateClientBudgetInput) =>
      exclusive(async () => {
        if ((await read()) !== null)
          throw Error("Vérifiez la création enregistrée avant d’en envoyer une autre.");
        const key = newKey();
        if (!uuid.test(key)) throw invalid();
        const saved: BudgetCreationRecord = {
          version: 1,
          apiBaseUrl: base,
          body: body(input),
          idempotencyKey: `budget-${key}`,
          confirmedId: null,
        };
        const raw = JSON.stringify(saved);
        if (raw.length > 1800) throw invalid();
        await store.write(raw);
        return confirm(saved);
      }),
    reconcile: () =>
      exclusive(async () => {
        const saved = await read();
        return saved === null ? null : confirm(saved);
      }),
    acknowledge: (id: string) =>
      exclusive(async () => {
        const saved = await read();
        if (saved?.confirmedId !== id)
          throw Error("Le budget n’est pas confirmé. La demande reste enregistrée.");
        await store.remove();
      }),
  };
}
