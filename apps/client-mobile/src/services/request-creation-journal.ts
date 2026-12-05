import type { createClientPaymentRequest } from "../api/transfers";

export type RequestCreation = Parameters<typeof createClientPaymentRequest>[1];

interface Storage {
  read: (key: string) => Promise<string | null>;
  write: (key: string, value: string) => Promise<void>;
  remove: (key: string) => Promise<void>;
}

function decode(raw: string | null): RequestCreation | null {
  if (raw === null) return null;
  const entry = JSON.parse(raw) as { version?: unknown; command?: Partial<RequestCreation> } | null;
  const command = entry?.command;
  if (
    entry?.version !== 1 ||
    !command ||
    typeof command.idempotencyKey !== "string" ||
    command.idempotencyKey.length < 8 ||
    (command.expiresAt !== undefined &&
      (typeof command.expiresAt !== "string" || !Number.isFinite(Date.parse(command.expiresAt)))) ||
    typeof command.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(command.currencyCode) ||
    typeof command.countryCode !== "string" ||
    !/^[A-Z]{2}$/.test(command.countryCode) ||
    typeof command.environment !== "string" ||
    (command.recipientHandle !== undefined &&
      (typeof command.recipientHandle !== "string" ||
        !/^[a-z0-9_.-]{3,30}$/.test(command.recipientHandle))) ||
    (command.amount !== undefined &&
      (typeof command.amount !== "string" || !/^[1-9]\d*$/.test(command.amount))) ||
    (command.reason !== undefined &&
      (typeof command.reason !== "string" || command.reason.length > 280))
  )
    throw new Error("La demande enregistrée ne peut pas être restaurée.");
  return command as RequestCreation;
}

export function createRequestCreationJournal(storage: Storage) {
  return createCommandJournal(storage, decode);
}

export function createCommandJournal<Command>(
  storage: Storage,
  decodeCommand: (raw: string | null) => Command | null,
) {
  const active = new Set<string>();
  const load = async (key: string) => decodeCommand(await storage.read(key));
  const settle = async <T>(key: string, result: T) => {
    const closed = await storage.remove(key).then(
      () => true,
      () => false,
    );
    return { result, closed };
  };
  return {
    load,
    async close(key: string, command: Command) {
      if (active.has(key)) throw new Error("La demande est déjà en cours de vérification.");
      active.add(key);
      try {
        const previous = await load(key);
        if (previous === null) return;
        if (JSON.stringify(previous) !== JSON.stringify(command))
          throw new Error("Le suivi local ne correspond pas à la demande confirmée.");
        await storage.remove(key);
      } finally {
        active.delete(key);
      }
    },
    async reconcile<T>(key: string, lookup: (original: Command) => Promise<T | null>) {
      if (active.has(key)) throw new Error("La demande est déjà en cours de vérification.");
      active.add(key);
      try {
        const original = await load(key);
        if (original === null) return null;
        const result = await lookup(original);
        return result === null ? null : await settle(key, result);
      } finally {
        active.delete(key);
      }
    },
    async run<T>(
      key: string,
      command: Command,
      send: (original: Command, resumed: boolean) => Promise<T>,
      definitiveRejection: (error: unknown) => boolean,
    ): Promise<{ result: T; closed: boolean }> {
      if (active.has(key)) throw new Error("La demande est déjà en cours de vérification.");
      active.add(key);
      try {
        const previous = await load(key);
        const record = JSON.stringify({ version: 1, command });
        decodeCommand(record);
        if (previous !== null && JSON.stringify(previous) !== JSON.stringify(command))
          throw new Error("La demande d’origine doit d’abord être vérifiée.");
        if (previous === null) await storage.write(key, record);
        let result: T;
        try {
          result = await send(previous ?? command, previous !== null);
        } catch (error) {
          if (previous === null && definitiveRejection(error)) await storage.remove(key);
          throw error;
        }
        return await settle(key, result);
      } finally {
        active.delete(key);
      }
    },
  };
}
