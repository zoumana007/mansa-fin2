import type { ClientSession } from "./client-session";
import { withDocumentRequestDeadline } from "./document-request-deadline";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";

export function annotationRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Réponse de transaction invalide.");
  return value as Record<string, unknown>;
}

export function annotationText(value: string, limit: number): string {
  const text = value.normalize("NFC").trim();
  if (text.length === 0 || text.length > limit)
    throw new Error("La saisie de cette annotation est invalide.");
  return text;
}

export function annotationSegment(value: string): string {
  if (!value || value === "." || value === "..")
    throw new Error("Référence d’annotation invalide.");
  return encodeURIComponent(value);
}

export function requestTransactionAnnotation(
  session: ClientSession,
  path: string,
  method: "GET" | "PUT" | "POST" | "DELETE",
  body: unknown,
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  const url = `${walletStatementApiBaseUrl(session)}${path}`;
  const authorization = `Bearer ${session.accessToken}`;
  return withDocumentRequestDeadline(async (signal) => {
    const response = await fetcher(url, {
      method,
      signal,
      redirect: "error",
      cache: "no-store",
      headers: {
        authorization,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new Error("Les annotations de transaction sont indisponibles.");
    return (await response.json()) as unknown;
  });
}
