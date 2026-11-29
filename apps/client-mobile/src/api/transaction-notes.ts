import type { ClientSession } from "./client-session";
import {
  annotationRecord,
  annotationSegment,
  annotationText,
  requestTransactionAnnotation,
} from "./transaction-annotation-request";

export interface ClientTransactionNote {
  id: string;
  transactionId: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

function parseNote(value: unknown): ClientTransactionNote {
  const row = annotationRecord(value);
  if (
    typeof row.id !== "string" ||
    !row.id ||
    typeof row.transactionId !== "string" ||
    !row.transactionId ||
    typeof row.body !== "string" ||
    !row.body ||
    typeof row.createdAt !== "string" ||
    !Number.isFinite(Date.parse(row.createdAt)) ||
    typeof row.updatedAt !== "string" ||
    !Number.isFinite(Date.parse(row.updatedAt))
  )
    throw new Error("Réponse d’annotation invalide.");
  return {
    id: row.id,
    transactionId: row.transactionId,
    body: row.body,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listClientTransactionNotes(session: ClientSession, fetcher?: typeof fetch) {
  const rows = await requestTransactionAnnotation(
    session,
    "/v1/transaction-notes",
    "GET",
    undefined,
    fetcher,
  );
  if (!Array.isArray(rows)) throw new Error("Liste d’annotations invalide.");
  return rows.map(parseNote);
}

export async function setClientTransactionNote(
  session: ClientSession,
  transactionId: string,
  body: string,
  fetcher?: typeof fetch,
) {
  const normalized = annotationText(body, 1000);
  const row = parseNote(
    await requestTransactionAnnotation(
      session,
      `/v1/transaction-notes/${annotationSegment(transactionId)}`,
      "PUT",
      { body: normalized },
      fetcher,
    ),
  );
  if (row.transactionId !== transactionId || row.body !== normalized)
    throw new Error("L’annotation enregistrée ne correspond pas à la demande.");
  return row;
}
