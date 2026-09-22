import type { ClientSession } from "./client-session";
export interface ClientTransactionTag {
  id: string;
  transactionId: string;
  tag: string;
  createdAt: string;
}
async function request<T>(
  session: ClientSession,
  path: string,
  method: "GET" | "POST" | "DELETE",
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
  if (!response.ok) throw new Error("Les tags de transaction sont indisponibles.");
  return payload as T;
}
export function listClientTransactionTags(session: ClientSession, fetcher?: typeof fetch) {
  return request<ClientTransactionTag[]>(
    session,
    "/v1/transaction-tags",
    "GET",
    undefined,
    fetcher,
  );
}
export function addClientTransactionTag(
  session: ClientSession,
  transactionId: string,
  tag: string,
  fetcher?: typeof fetch,
) {
  return request<ClientTransactionTag>(
    session,
    `/v1/transaction-tags/${encodeURIComponent(transactionId)}`,
    "POST",
    { tag },
    fetcher,
  );
}
export function removeClientTransactionTag(
  session: ClientSession,
  transactionId: string,
  tag: string,
  fetcher?: typeof fetch,
) {
  return request<{ count: number }>(
    session,
    `/v1/transaction-tags/${encodeURIComponent(transactionId)}/${encodeURIComponent(tag)}`,
    "DELETE",
    undefined,
    fetcher,
  );
}
