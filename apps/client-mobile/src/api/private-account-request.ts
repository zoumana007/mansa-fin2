import type { ClientSession } from "./client-session";
import { withDocumentRequestDeadline } from "./document-request-deadline";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";

export async function requestPrivateAccount<T>(
  session: ClientSession,
  path: string,
  input: { method: "GET" | "POST" | "PUT"; body?: unknown; error: string },
  fetcher: typeof fetch,
): Promise<T> {
  const url = `${walletStatementApiBaseUrl(session)}${path}`;
  const authorization = `Bearer ${session.accessToken}`;
  const body = input.body === undefined ? undefined : JSON.stringify(input.body);
  const { method, error } = input;
  const result = await withDocumentRequestDeadline(async (signal) => {
    const response = await fetcher(url, {
      method,
      signal,
      redirect: "error",
      cache: "no-store",
      headers: {
        authorization,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body }),
    });
    if (!response.ok) return { status: response.status, ok: false } as const;
    return { ok: true, value: (await response.json()) as T } as const;
  }).catch(() => {
    throw new Error(error);
  });
  if (result.ok) return result.value;
  if (result.status === 403)
    throw new Error(
      "Action non autorisée. Vérifiez votre session et l’authentification renforcée.",
    );
  throw new Error(error);
}
