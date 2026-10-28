import type { ClientSession } from "./client-session";
import { walletStatementApiBaseUrl } from "./wallet-statement-pdf";
import { withDocumentRequestDeadline } from "./document-request-deadline";

export function budgetCsvFileName(budgetId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(budgetId))
    throw new Error("Référence du budget invalide.");
  return `mansa-budget-${budgetId}.csv`;
}
export function budgetCsvUrl(session: ClientSession, budgetId: string) {
  budgetCsvFileName(budgetId);
  return `${walletStatementApiBaseUrl(session)}/v1/budgets/${budgetId}/csv`;
}
export function budgetPdfFileName(budgetId: string) {
  return budgetCsvFileName(budgetId).replace(/\.csv$/, ".pdf");
}
export function budgetPdfUrl(session: ClientSession, budgetId: string) {
  budgetPdfFileName(budgetId);
  return `${walletStatementApiBaseUrl(session)}/v1/budgets/${budgetId}/pdf`;
}
export const BUDGET_CSV_MAX_BYTES = 8 * 1024 * 1024;
export async function downloadBudgetCsv(
  session: ClientSession,
  budgetId: string,
  fetcher: typeof fetch = fetch,
  timeoutMs?: number,
) {
  return downloadBudgetDocument(session, budgetId, "csv", fetcher, timeoutMs);
}
export async function downloadBudgetPdf(
  session: ClientSession,
  budgetId: string,
  fetcher: typeof fetch = fetch,
  timeoutMs?: number,
) {
  return downloadBudgetDocument(session, budgetId, "pdf", fetcher, timeoutMs);
}
async function downloadBudgetDocument(
  session: ClientSession,
  budgetId: string,
  format: "csv" | "pdf",
  fetcher: typeof fetch,
  timeoutMs?: number,
) {
  const url = format === "pdf" ? budgetPdfUrl(session, budgetId) : budgetCsvUrl(session, budgetId);
  const fileName = format === "pdf" ? budgetPdfFileName(budgetId) : budgetCsvFileName(budgetId);
  return withDocumentRequestDeadline(async (signal) => {
    const response = await fetcher(url, {
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      signal,
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
    const length = response.headers.get("content-length") ?? "";
    if (
      response.status !== 200 ||
      response.redirected ||
      (response.url !== "" && response.url !== url) ||
      response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
        (format === "pdf" ? "application/pdf" : "text/csv") ||
      response.headers.get("content-disposition") !== `attachment; filename="${fileName}"` ||
      !/^[1-9]\d*$/.test(length) ||
      !Number.isSafeInteger(Number(length)) ||
      Number(length) > BUDGET_CSV_MAX_BYTES
    )
      throw new Error(
        "L’export privé du budget n’est pas disponible. Vérifiez vos droits et votre authentification renforcée.",
      );
    const bytes = new Uint8Array(await response.arrayBuffer());
    const prefix = format === "pdf" ? "%PDF-" : "schema_version,";
    const encoding = response.headers.get("content-encoding")?.trim().toLowerCase();
    // Encoded wire length differs from the decoded native response body.
    const compressed = encoding !== undefined && encoding !== "identity";
    if (
      (!compressed && bytes.byteLength !== Number(length)) ||
      bytes.byteLength > BUDGET_CSV_MAX_BYTES ||
      !Array.from(prefix).every((letter, i) => bytes[i] === letter.charCodeAt(0)) ||
      (format === "pdf" &&
        !Array.from(bytes.slice(-16))
          .map((value) => String.fromCharCode(value))
          .join("")
          .trimEnd()
          .endsWith("%%EOF"))
    )
      throw new Error("L’export reçu est incomplet ou ne correspond pas au format demandé.");
    return { bytes, fileName };
  }, timeoutMs);
}
