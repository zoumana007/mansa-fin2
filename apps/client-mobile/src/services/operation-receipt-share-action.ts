import type { ClientSession } from "../api/client-session";

type Download = (
  session: ClientSession,
  kind: "PAYMENT" | "TRANSFER",
  receiptId: string,
  isActive: () => boolean,
) => Promise<string>;
type LoadDownload = () => Promise<Download>;
export type ReceiptShareResult = "opened" | "busy" | "inactive" | "failed";

const loadDownload: LoadDownload = async () =>
  (await import("./operation-receipt-pdf")).downloadAndShareOperationReceiptPdf;

/** Per-view action: no shared credential state, and native code loads only on a tap. */
export function createOperationReceiptShareAction(load: LoadDownload = loadDownload) {
  let busy = false;
  return {
    isBusy: () => busy,
    async run(
      input: { session: ClientSession | null; kind: "PAYMENT" | "TRANSFER"; receiptId: string },
      isActive: () => boolean,
    ): Promise<ReceiptShareResult> {
      if (busy) return "busy";
      if (!isActive()) return "inactive";
      if (input.session === null) return "failed";
      const request = Object.freeze({
        session: Object.freeze({ ...input.session }),
        kind: input.kind,
        receiptId: input.receiptId,
      });
      busy = true;
      try {
        const download = await load();
        if (!isActive()) return "inactive";
        await download(request.session, request.kind, request.receiptId, isActive);
        return isActive() ? "opened" : "inactive";
      } catch {
        // Native failures can contain private URLs or headers. Never forward them to UI/logs.
        return isActive() ? "failed" : "inactive";
      } finally {
        busy = false;
      }
    },
  };
}
