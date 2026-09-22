import type { ClientSession } from "./client-session";
export interface ClientTransactionNote {
  id: string;
  transactionId: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}
async function request<T>(
  session: ClientSession,
  path: string,
  method: "GET" | "PUT",
  body?: unknown,
  fetcher: typeof fetch = fetch,
): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload: unknown = await response.json();
  if (!response.ok) throw new Error("La note de transaction est indisponible.");
  return payload as T;
}
export function listClientTransactionNotes(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientTransactionNote[]>(
    session,
    "/v1/transaction-notes",
    "GET",
    undefined,
    fetcher,
  );
}
export function setClientTransactionNote(
  session: ClientSession,
  transactionId: string,
  body: string,
  fetcher?: typeof fetch,
) {
  return request<ClientTransactionNote>(
    session,
    `/v1/transaction-notes/${encodeURIComponent(transactionId)}`,
    "PUT",
    { body },
    fetcher,
  );
}
