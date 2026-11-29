import type { ClientSession } from "./client-session";
import {
  annotationRecord,
  annotationSegment,
  annotationText,
  requestTransactionAnnotation,
} from "./transaction-annotation-request";

export interface ClientTransactionTag {
  id: string;
  transactionId: string;
  tag: string;
  createdAt: string;
}

function parseTag(value: unknown): ClientTransactionTag {
  const row = annotationRecord(value);
  if (
    typeof row.id !== "string" ||
    !row.id ||
    typeof row.transactionId !== "string" ||
    !row.transactionId ||
    typeof row.tag !== "string" ||
    !row.tag ||
    typeof row.createdAt !== "string" ||
    !Number.isFinite(Date.parse(row.createdAt))
  )
    throw new Error("Réponse d’annotation invalide.");
  return {
    id: row.id,
    transactionId: row.transactionId,
    tag: row.tag,
    createdAt: row.createdAt,
  };
}

export async function listClientTransactionTags(session: ClientSession, fetcher?: typeof fetch) {
  const rows = await requestTransactionAnnotation(
    session,
    "/v1/transaction-tags",
    "GET",
    undefined,
    fetcher,
  );
  if (!Array.isArray(rows)) throw new Error("Liste d’annotations invalide.");
  return rows.map(parseTag);
}

export async function addClientTransactionTag(
  session: ClientSession,
  transactionId: string,
  tag: string,
  fetcher?: typeof fetch,
) {
  const normalized = annotationText(tag, 80);
  if (normalized === "." || normalized === "..")
    throw new Error("Ce tag ne peut pas être utilisé.");
  const row = parseTag(
    await requestTransactionAnnotation(
      session,
      `/v1/transaction-tags/${annotationSegment(transactionId)}`,
      "POST",
      { tag: normalized },
      fetcher,
    ),
  );
  if (row.transactionId !== transactionId || row.tag !== normalized)
    throw new Error("L’annotation enregistrée ne correspond pas à la demande.");
  return row;
}

export async function removeClientTransactionTag(
  session: ClientSession,
  transactionId: string,
  tag: string,
  fetcher?: typeof fetch,
) {
  const normalized = annotationText(tag, 80);
  const result = annotationRecord(
    await requestTransactionAnnotation(
      session,
      `/v1/transaction-tags/${annotationSegment(transactionId)}/${annotationSegment(normalized)}`,
      "DELETE",
      undefined,
      fetcher,
    ),
  );
  if (result.count !== 0 && result.count !== 1)
    throw new Error("Suppression du tag non confirmée.");
  return { count: result.count };
}
