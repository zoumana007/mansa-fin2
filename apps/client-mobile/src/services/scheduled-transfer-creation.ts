import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { ClientSession } from "../api/client-session";
import { withDocumentRequestDeadline } from "../api/document-request-deadline";
import { createScheduledTransfer } from "../api/transfers";
import { createCommandJournal } from "./request-creation-journal";

export type ScheduledCreation = Parameters<typeof createScheduledTransfer>[1];
type Scope = Pick<ClientSession, "apiBaseUrl" | "payerWalletId">;

function decode(raw: string | null): ScheduledCreation | null {
  if (raw === null) return null;
  const entry = JSON.parse(raw) as {
    version?: unknown;
    command?: Partial<ScheduledCreation>;
  } | null;
  const command = entry?.command;
  if (
    entry?.version !== 1 ||
    !command ||
    typeof command.senderWalletId !== "string" ||
    typeof command.idempotencyKey !== "string" ||
    command.idempotencyKey.length < 8 ||
    typeof command.firstExecutionAt !== "string" ||
    !Number.isFinite(Date.parse(command.firstExecutionAt)) ||
    typeof command.amount !== "string" ||
    !/^[1-9]\d*$/.test(command.amount) ||
    typeof command.recipientHandle !== "string" ||
    !/^[a-z0-9_.-]{3,30}$/.test(command.recipientHandle) ||
    typeof command.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(command.currencyCode) ||
    typeof command.countryCode !== "string" ||
    !/^[A-Z]{2}$/.test(command.countryCode) ||
    typeof command.environment !== "string" ||
    command.frequency === undefined ||
    !["ONCE", "WEEKLY", "MONTHLY", "CUSTOM_DAYS"].includes(command.frequency)
  ) {
    throw new Error("La programmation enregistrée ne peut pas être restaurée.");
  }
  return command as ScheduledCreation;
}

const journal = createCommandJournal(
  {
    read: SecureStore.getItemAsync,
    write: SecureStore.setItemAsync,
    remove: SecureStore.deleteItemAsync,
  },
  decode,
);

async function key(scope: Scope) {
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    JSON.stringify([scope.apiBaseUrl.replace(/\/$/, ""), scope.payerWalletId]),
  );
  return `mansa.client.schedule-creation.v1.${hash}`;
}

export async function loadScheduledCreation(scope: Scope) {
  return journal.load(await key(scope));
}
export async function closeScheduledCreation(scope: Scope, command: ScheduledCreation) {
  await journal.close(await key(scope), command);
}

export async function submitScheduledCreation(session: ClientSession, command: ScheduledCreation) {
  if (command.senderWalletId !== session.payerWalletId)
    throw new Error("La programmation ne correspond pas au portefeuille actif.");
  let status: number | undefined;
  return journal.run(
    await key(session),
    command,
    async (original) => {
      const result = await withDocumentRequestDeadline((signal) =>
        createScheduledTransfer(session, original, async (input, init) => {
          const response = await fetch(input, {
            ...init,
            signal,
            redirect: "error",
            cache: "no-store",
          });
          status = response.status;
          return response;
        }),
      );
      if (
        !/^str_[a-f0-9]{32}$/.test(result.publicReference) ||
        result.recipientHandle !== original.recipientHandle ||
        result.currencyCode !== original.currencyCode ||
        result.amount !== original.amount ||
        result.frequency !== original.frequency
      )
        throw new Error("La réponse ne correspond pas à la programmation d’origine.");
      return result;
    },
    () => status !== undefined && [400, 401, 403, 404, 422].includes(status),
  );
}
