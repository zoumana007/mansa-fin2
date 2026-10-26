import type {
  ClientSavingsRule,
  ClientSavingsVault,
  ClientSavingsVaultParticipant,
  ClientSavingsWithdrawal,
} from "./savings";
const invalid = () =>
  new Error("La réponse du coffre est invalide. Actualisez-le avant toute nouvelle action.");
const record = (value: unknown): Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
};
function text(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 500 ||
    Array.from(value).some((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || code === 127;
    })
  )
    throw invalid();
  return value;
}
function date(value: unknown): string {
  const result = text(value);
  const parsed = new Date(result);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== result) throw invalid();
  return result;
}
function money(value: unknown): string {
  const result = text(value);
  if (!/^(0|[1-9]\d{0,77})$/.test(result)) throw invalid();
  return result;
}
function choice<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) throw invalid();
  return value as T;
}
function list<T>(
  value: unknown,
  parse: (item: Record<string, unknown>) => T & { id: string },
): (T & { id: string })[] {
  if (!Array.isArray(value)) throw invalid();
  const result = value.map((item: unknown) => parse(record(item)));
  if (new Set(result.map((item) => item.id)).size !== result.length) throw invalid();
  return result;
}
export function parseSavingsVaults(value: unknown): ClientSavingsVault[] {
  return list<ClientSavingsVault>(value, (raw) => {
    const wallet = record(raw.wallet);
    const currencyCode = text(wallet.currencyCode),
      countryCode = text(wallet.countryCode);
    if (!/^[A-Z]{3}$/.test(currencyCode) || !/^[A-Z]{2}$/.test(countryCode)) throw invalid();
    return {
      id: text(raw.id),
      walletId: text(raw.walletId),
      title: text(raw.title),
      category: text(raw.category),
      imageUrl: raw.imageUrl === null ? null : text(raw.imageUrl),
      targetAmount: raw.targetAmount === null ? null : money(raw.targetAmount),
      targetDate: raw.targetDate === null ? null : date(raw.targetDate),
      balance: money(raw.balance),
      status: choice(raw.status, ["ACTIVE", "PAUSED", "ARCHIVED"]),
      visibility: choice(raw.visibility ?? "PRIVATE", ["PRIVATE", "SHARED"]),
      withdrawalPolicy: choice(raw.withdrawalPolicy ?? "FREE", ["FREE", "OWNER_APPROVAL"]),
      ...(raw.accessRole === undefined
        ? {}
        : { accessRole: choice(raw.accessRole, ["OWNER", "CONTRIBUTOR", "VIEWER"]) }),
      wallet: {
        id: text(wallet.id),
        currencyCode,
        countryCode,
        environment: text(wallet.environment),
      },
    };
  });
}
export function parseSavingsRules(value: unknown): ClientSavingsRule[] {
  return list<ClientSavingsRule>(value, (raw) => {
    const frequency = choice(raw.frequency, ["WEEKLY", "MONTHLY", "CUSTOM_DAYS"]);
    if (
      frequency === "CUSTOM_DAYS"
        ? typeof raw.intervalDays !== "number" ||
          !Number.isSafeInteger(raw.intervalDays) ||
          raw.intervalDays < 1
        : raw.intervalDays !== null
    )
      throw invalid();
    return {
      id: text(raw.id),
      amount: money(raw.amount),
      frequency,
      intervalDays: raw.intervalDays as number | null,
      nextExecutionAt: date(raw.nextExecutionAt),
      status: choice(raw.status, ["ACTIVE", "PAUSED", "COMPLETED"]),
    };
  });
}
export function parseSavingsParticipants(value: unknown): ClientSavingsVaultParticipant[] {
  return list<ClientSavingsVaultParticipant>(value, (raw) => ({
    id: text(raw.id),
    userId: text(raw.userId),
    role: choice(raw.role, ["CONTRIBUTOR", "VIEWER"]),
    status: choice(raw.status, ["ACTIVE", "REMOVED"]),
    createdAt: date(raw.createdAt),
  }));
}

export function confirmedSavingsMovement(value: unknown): unknown {
  const raw = record(value);
  text(raw.id);
  if (raw.status !== "POSTED") throw invalid();
  return value;
}

export function confirmedSavingsEntity(value: unknown, expectedId?: string, status?: string): void {
  const raw = record(value);
  const id = text(raw.id);
  if (
    (expectedId !== undefined && id !== expectedId) ||
    (status !== undefined && raw.status !== status)
  )
    throw invalid();
}

export function parseSavingsWithdrawals(value: unknown): ClientSavingsWithdrawal[] {
  return list<ClientSavingsWithdrawal>(value, (raw) => {
    const status = choice(raw.status, ["PENDING", "APPROVED", "REJECTED", "EXECUTED", "CANCELLED"]);
    const decidedAt = raw.decidedAt === null ? null : date(raw.decidedAt);
    const executedAt = raw.executedAt === null ? null : date(raw.executedAt);
    if (
      (status === "EXECUTED" && (decidedAt === null || executedAt === null)) ||
      (status === "REJECTED" && (decidedAt === null || executedAt !== null)) ||
      (status === "PENDING" && (decidedAt !== null || executedAt !== null))
    )
      throw invalid();
    if (BigInt(money(raw.amount)) <= 0n) throw invalid();
    return {
      id: text(raw.id),
      requesterUserId: text(raw.requesterUserId),
      amount: money(raw.amount),
      status,
      decisionReason: raw.decisionReason === null ? null : text(raw.decisionReason),
      createdAt: date(raw.createdAt),
      decidedAt,
      executedAt,
    };
  });
}
