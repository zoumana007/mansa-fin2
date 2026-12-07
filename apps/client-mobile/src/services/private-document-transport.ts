import { withDocumentRequestDeadline } from "../api/document-request-deadline";
import { PRIVATE_DOCUMENT_MAX_BYTES } from "./private-pdf-download";

type DocumentResponse = Pick<Response, "status" | "headers" | "url" | "redirected" | "body">;
type DocumentFetch = (url: string, init: RequestInit) => Promise<DocumentResponse>;
interface DocumentSink {
  write(bytes: Uint8Array): void;
  close(): void;
}

export async function streamPrivateDocument(
  input: { url: string; uri: string; authorization: string; format: "pdf" | "csv" },
  fetcher: DocumentFetch,
  open: (uri: string) => DocumentSink,
  canShare: () => boolean = () => true,
  timeoutMs?: number,
) {
  return withDocumentRequestDeadline(async (signal) => {
    const ensureActive = () => {
      if (signal.aborted || !canShare()) throw new Error("Le document n’est plus sélectionné.");
    };
    ensureActive();
    const response = await fetcher(input.url, {
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      signal,
      // Expo's native adapter does not forward the Fetch cache option on every SDK.
      headers: { authorization: input.authorization, "cache-control": "no-store, no-cache" },
    });
    const length = response.headers.get("content-length");
    const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    const encoding = response.headers.get("content-encoding")?.trim().toLowerCase();
    const lengthMatchesDecoded = encoding === undefined || encoding === "identity";
    if (
      response.status !== 200 ||
      response.redirected ||
      response.url === "" ||
      new URL(response.url).href !== new URL(input.url).href ||
      contentType !== (input.format === "pdf" ? "application/pdf" : "text/csv") ||
      (length !== null &&
        (!/^[1-9]\d*$/u.test(length) ||
          !Number.isSafeInteger(Number(length)) ||
          Number(length) > PRIVATE_DOCUMENT_MAX_BYTES))
    ) {
      void response.body?.cancel().catch(() => undefined);
      throw new Error("Le téléchargement documentaire n’a pas pu être vérifié.");
    }
    if (response.body === null) throw new Error("Le document reçu est vide.");
    const reader = response.body.getReader();
    let sink: DocumentSink | undefined;
    let size = 0;
    const close = () => {
      const current = sink;
      sink = undefined;
      current?.close();
    };
    const abort = () => {
      try {
        close();
      } catch {
        /* The enclosing download removes its partial directory. */
      }
      void reader.cancel().catch(() => undefined);
    };
    signal.addEventListener("abort", abort, { once: true });
    try {
      ensureActive();
      for (;;) {
        const chunk = await reader.read();
        ensureActive();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (
          size > PRIVATE_DOCUMENT_MAX_BYTES ||
          (lengthMatchesDecoded && length !== null && size > Number(length))
        )
          throw new Error("Le document dépasse la taille autorisée.");
        sink ??= open(input.uri);
        sink.write(chunk.value);
      }
      if (size <= 5 || (lengthMatchesDecoded && length !== null && size !== Number(length)))
        throw new Error("Le document reçu est incomplet.");
      return {
        status: response.status,
        headers: Object.fromEntries(response.headers.entries()),
        uri: input.uri,
      };
    } finally {
      signal.removeEventListener("abort", abort);
      try {
        close();
      } finally {
        void reader.cancel().catch(() => undefined);
      }
    }
  }, timeoutMs);
}
