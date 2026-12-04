import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { ClientSession } from "../api/client-session";
import { createExpenseShare, reconcileExpenseShare, TransferApiError } from "../api/transfers";
import { createCommandJournal } from "./request-creation-journal";
import { isExpenseGuestName } from "../api/expense-share-plan";

type Scope = Pick<ClientSession, "apiBaseUrl" | "payerWalletId">;
export type ExpenseShareCreation = Parameters<typeof createExpenseShare>[1] & {
  clientRequestKey: string;
};

function decode(raw: string | null): ExpenseShareCreation | null {
  if (raw === null) return null;
  const record = JSON.parse(raw) as { version?: unknown; command?: ExpenseShareCreation } | null;
  const command = record?.command;
  if (
    record?.version !== 1 ||
    command === undefined ||
    !/^esh_[a-f0-9]{32}$/.test(command.clientRequestKey) ||
    command.sourceTransactionId !== undefined ||
    !/^[1-9]\d{0,38}$/.test(command.totalAmount) ||
    !/^[A-Z]{3}$/.test(command.currencyCode) ||
    !/^[A-Z]{2}$/.test(command.countryCode) ||
    typeof command.environment !== "string" ||
    !Array.isArray(command.participants) ||
    command.participants.length === 0
  )
    throw new Error("Le partage enregistré ne peut pas être restauré.");
  const participants: unknown[] = command.participants;
  for (const part of participants) {
    if (
      typeof part !== "object" ||
      part === null ||
      !("participantRef" in part) ||
      typeof part.participantRef !== "string" ||
      !("amount" in part) ||
      typeof part.amount !== "string" ||
      !/^[1-9]\d{0,38}$/.test(part.amount) ||
      ("externalGuest" in part &&
        (typeof part.externalGuest !== "boolean" ||
          (part.externalGuest && !isExpenseGuestName(part.participantRef))))
    )
      throw new Error("Une part enregistrée ne peut pas être restaurée.");
  }
  return command;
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
  return `mansa.client.expense-share.v1.${hash}`;
}

export function newExpenseShareRequestKey() {
  return `esh_${Crypto.randomUUID().replaceAll("-", "")}`;
}

export async function loadExpenseShareCreation(scope: Scope) {
  return journal.load(await key(scope));
}

export async function submitExpenseShareCreation(
  session: ClientSession,
  command: ExpenseShareCreation,
) {
  return journal.run(
    await key(session),
    command,
    (original) => createExpenseShare(session, original),
    (error) =>
      error instanceof TransferApiError && [400, 401, 403, 404, 422].includes(error.status),
  );
}

export async function closeExpenseShareCreation(scope: Scope, command: ExpenseShareCreation) {
  await journal.close(await key(scope), command);
}

export async function verifyExpenseShareCreation(session: ClientSession) {
  return journal.reconcile(await key(session), (original) =>
    reconcileExpenseShare(session, original),
  );
}
