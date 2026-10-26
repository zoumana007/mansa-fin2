import type { ClientSession } from "../api/client-session";
import {
  createClientSavingsVault,
  createClientSavingsRule,
  requestClientSavingsVaultWithdrawal,
} from "../api/savings";
import { walletStatementApiBaseUrl } from "../api/wallet-statement-pdf";

type CreateBody = Omit<Parameters<typeof createClientSavingsVault>[1], "idempotencyKey">;
type RuleBody = Omit<Parameters<typeof createClientSavingsRule>[2], "idempotencyKey">;
type WithdrawalBody = Omit<
  Parameters<typeof requestClientSavingsVaultWithdrawal>[2],
  "idempotencyKey"
>;
export type SavingsCommand = { currencyCode: string } & (
  | { kind: "create"; body: CreateBody }
  | { kind: "rule"; vaultId: string; body: RuleBody }
  | { kind: "request"; vaultId: string; body: WithdrawalBody }
);
export interface SavingsCommandRecord {
  version: 1;
  apiBaseUrl: string;
  command: SavingsCommand;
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
  Error("La demande enregistrée est invalide. Contactez l’assistance avant de la remplacer.");
function object(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
}
function id(value: unknown): string {
  if (typeof value !== "string" || !uuid.test(value)) throw invalid();
  return value;
}
function text(value: unknown, maxLength = 200): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > maxLength ||
    Array.from(value).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    throw invalid();
  return value;
}
function amount(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[1-9]\d{0,18}$/.test(value) ||
    BigInt(value) > 9223372036854775807n
  )
    throw invalid();
  return value;
}
function date(value: unknown): string {
  const result = text(value);
  if (!Number.isFinite(Date.parse(result)) || new Date(result).toISOString() !== result)
    throw invalid();
  return result;
}
/** Only allowlisted fields are retained; tokens and arbitrary response bodies never enter storage. */
function command(value: unknown, walletId: string): SavingsCommand {
  const v = object(value),
    b = object(v.body);
  if (typeof v.currencyCode !== "string" || !/^[A-Z]{3}$/.test(v.currencyCode)) throw invalid();
  const currencyCode = v.currencyCode;
  if (v.kind === "request") {
    if (b.walletId !== walletId) throw invalid();
    return {
      kind: "request",
      currencyCode,
      vaultId: id(v.vaultId),
      body: { walletId: id(walletId), amount: amount(b.amount) },
    };
  }
  if (b.sourceWalletId !== walletId) throw invalid();
  if (v.kind === "create")
    return {
      kind: "create",
      currencyCode,
      body: {
        sourceWalletId: id(walletId),
        title: text(b.title, 150),
        category: text(b.category, 80),
        ...(b.targetAmount === undefined ? {} : { targetAmount: amount(b.targetAmount) }),
        ...(b.initialContribution === undefined
          ? {}
          : { initialContribution: amount(b.initialContribution) }),
        ...(b.targetDate === undefined ? {} : { targetDate: date(b.targetDate) }),
      },
    };
  if (v.kind !== "rule" || !["WEEKLY", "MONTHLY", "CUSTOM_DAYS"].includes(String(b.frequency)))
    throw invalid();
  const frequency = b.frequency as RuleBody["frequency"];
  if (
    frequency === "CUSTOM_DAYS" &&
    (typeof b.intervalDays !== "string" ||
      !/^[1-9]\d*$/.test(b.intervalDays) ||
      !Number.isSafeInteger(Number(b.intervalDays)))
  )
    throw invalid();
  if (frequency !== "CUSTOM_DAYS" && b.intervalDays !== undefined) throw invalid();
  return {
    kind: "rule",
    currencyCode,
    vaultId: id(v.vaultId),
    body: {
      sourceWalletId: id(walletId),
      amount: amount(b.amount),
      frequency,
      firstExecutionAt: date(b.firstExecutionAt),
      ...(frequency === "CUSTOM_DAYS" ? { intervalDays: b.intervalDays as string } : {}),
    },
  };
}

/** Restore is read-only. Only explicit reconciliation may resend the identical persisted command. */
export function createSavingsCommandFlow(
  session: ClientSession,
  store: Store,
  newKey: () => string,
  send: (value: SavingsCommand, key: string) => Promise<unknown> = (value, key) => {
    if (value.kind === "create")
      return createClientSavingsVault(session, { ...value.body, idempotencyKey: key });
    if (value.kind === "rule")
      return createClientSavingsRule(session, value.vaultId, {
        ...value.body,
        idempotencyKey: key,
      });
    return requestClientSavingsVaultWithdrawal(session, value.vaultId, {
      ...value.body,
      idempotencyKey: key,
    });
  },
  lock = { busy: false },
) {
  const base = walletStatementApiBaseUrl(session);
  const read = async (): Promise<SavingsCommandRecord | null> => {
    const raw = await store.read();
    if (raw === null) return null;
    try {
      if (raw.length > 1800) throw invalid();
      const v = object(JSON.parse(raw));
      if (
        v.version !== 1 ||
        v.apiBaseUrl !== base ||
        typeof v.idempotencyKey !== "string" ||
        !v.idempotencyKey.startsWith("savings-")
      )
        throw invalid();
      id(v.idempotencyKey.slice(8));
      return {
        version: 1,
        apiBaseUrl: base,
        command: command(v.command, session.payerWalletId),
        idempotencyKey: v.idempotencyKey,
        confirmedId: v.confirmedId === null ? null : id(v.confirmedId),
      };
    } catch {
      throw invalid();
    }
  };
  const exclusive = async <T>(task: () => Promise<T>): Promise<T> => {
    if (lock.busy) throw Error("Une demande d’épargne est déjà en cours.");
    lock.busy = true;
    try {
      return await task();
    } finally {
      lock.busy = false;
    }
  };
  const confirm = async (record: SavingsCommandRecord): Promise<SavingsCommandRecord> => {
    if (record.confirmedId !== null) return record;
    const result = object(
      await send(command(record.command, session.payerWalletId), record.idempotencyKey),
    );
    const saved = { ...record, confirmedId: id(result.id) };
    await store.write(JSON.stringify(saved));
    return saved;
  };
  return {
    restore: () => exclusive(read),
    submit: (input: SavingsCommand) =>
      exclusive(async () => {
        if ((await read()) !== null)
          throw Error("Vérifiez la demande enregistrée avant d’en créer une autre.");
        const key = id(newKey());
        const record: SavingsCommandRecord = {
          version: 1,
          apiBaseUrl: base,
          command: command(input, session.payerWalletId),
          idempotencyKey: `savings-${key}`,
          confirmedId: null,
        };
        const raw = JSON.stringify(record);
        if (raw.length > 1800) throw invalid();
        await store.write(raw);
        return confirm(record);
      }),
    reconcile: () =>
      exclusive(async () => {
        const saved = await read();
        return saved === null ? null : confirm(saved);
      }),
    acknowledge: (confirmedId: string) =>
      exclusive(async () => {
        const saved = await read();
        if (saved?.confirmedId !== confirmedId)
          throw Error("La demande n’est pas confirmée. Elle reste enregistrée.");
        await store.remove();
      }),
  };
}
