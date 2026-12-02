import type { ClientSession } from "./client-session";
import { withDocumentRequestDeadline } from "./document-request-deadline";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";

export async function requestNotification<T>(
  session: ClientSession,
  path: string,
  fetcher: typeof fetch,
  method: "GET" | "POST" | "PATCH" = "GET",
  body?: unknown,
): Promise<T> {
  const url = `${walletStatementApiBaseUrl(session)}${path}`;
  const authorization = `Bearer ${session.accessToken}`;
  const payload = body === undefined ? undefined : JSON.stringify(body);
  try {
    return await withDocumentRequestDeadline(async (signal) => {
      const response = await fetcher(url, {
        method,
        signal,
        redirect: "error",
        cache: "no-store",
        headers: {
          authorization,
          ...(payload === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(payload === undefined ? {} : { body: payload }),
      });
      if (!response.ok) throw new Error();
      return (await response.json()) as T;
    });
  } catch {
    throw new Error("Les notifications sont indisponibles. Réessayez.");
  }
}
