export const DOCUMENT_REQUEST_TIMEOUT_MS = 30_000;

export class DocumentRequestTimeoutError extends Error {
  constructor() {
    super(
      "Le serveur met trop de temps à répondre. Réessayez avec la même demande si sa confirmation est incertaine.",
    );
    this.name = "DocumentRequestTimeoutError";
  }
}

/** Bounds headers AND body reading, even if a native transport ignores abort. */
export async function withDocumentRequestDeadline<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs = DOCUMENT_REQUEST_TIMEOUT_MS,
): Promise<T> {
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > DOCUMENT_REQUEST_TIMEOUT_MS
  ) {
    throw new Error("Délai documentaire invalide.");
  }
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new DocumentRequestTimeoutError());
      controller.abort();
    }, timeoutMs);
  });
  try {
    return await Promise.race([
      Promise.resolve().then(() => operation(controller.signal)),
      deadline,
    ]);
  } finally {
    clearTimeout(timer);
  }
}
