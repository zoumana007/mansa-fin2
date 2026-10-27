import type { ClientSession } from "../api/client-session";
import { downloadBudgetCsv } from "../api/budget-export";

export interface BudgetExportDevice {
  available(): Promise<boolean>;
  create(
    bytes: Uint8Array<ArrayBuffer>,
    fileName: string,
  ): Promise<{ uri: string; dispose(): Promise<void> }>;
  share(uri: string): Promise<void>;
}
/** A temporary private copy exists only until the native share sheet closes. */
export async function shareBudgetCsv(
  session: ClientSession,
  budgetId: string,
  device: BudgetExportDevice,
  isCurrent: () => boolean,
  fetcher?: typeof fetch,
) {
  if (!isCurrent()) return;
  if (!(await device.available())) throw new Error("Le partage de fichiers n’est pas disponible.");
  if (!isCurrent()) return;
  const result = await downloadBudgetCsv(session, budgetId, fetcher);
  if (!isCurrent()) return;
  const file = await device.create(result.bytes, result.fileName);
  try {
    if (isCurrent()) await device.share(file.uri);
  } finally {
    await file.dispose();
  }
}
export async function downloadAndShareBudgetCsv(
  session: ClientSession,
  budgetId: string,
  isCurrent: () => boolean,
) {
  const { budgetExportDevice } = await import("./budget-export-device");
  return shareBudgetCsv(session, budgetId, budgetExportDevice, isCurrent);
}
