import type { ClientSession } from "../api/client-session";
import { archiveWalletStatement } from "../api/wallet-statement-archive";
import {
  abandonWalletStatement,
  type StatementAbandonment,
} from "../api/wallet-statement-abandonment";
import { walletStatementApiBaseUrl } from "../api/wallet-statement-pdf";
import {
  prepareWalletStatementRequest,
  prepareWalletStatementPeriod,
  requestWalletStatement,
  type RequestedWalletStatement,
  type WalletStatementRequest,
  type WalletStatementPeriod,
} from "../api/wallet-statements";
import { parseAccountStatementCalendar } from "../api/wallet-statement-periods";

export interface StatementIntentStore {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  remove(): Promise<void>;
}
type Period = WalletStatementPeriod;
interface RecordV1 {
  version: 1;
  apiBaseUrl: string;
  intent: WalletStatementRequest;
  confirmed: RequestedWalletStatement | null;
}
const documentIdPattern =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("record");
  return value as Record<string, unknown>;
}

/** One instance per wallet: callers explicitly retry; no background financial action. */
export function createWalletStatementRequestFlow(
  session: ClientSession,
  store: StatementIntentStore,
  newKey: () => string,
  send: typeof requestWalletStatement = requestWalletStatement,
  lock = { busy: false },
  archive: typeof archiveWalletStatement = archiveWalletStatement,
  abandon: typeof abandonWalletStatement = abandonWalletStatement,
) {
  const base = walletStatementApiBaseUrl(session);
  const read = async (): Promise<RecordV1 | null> => {
    const raw = await store.read();
    if (raw === null) return null;
    try {
      const value = object(JSON.parse(raw));
      const savedIntent = object(value.intent);
      if (
        value.version !== 1 ||
        value.apiBaseUrl !== base ||
        savedIntent.walletId !== session.payerWalletId
      )
        throw new Error("scope");
      if (
        typeof savedIntent.periodStart !== "string" ||
        typeof savedIntent.periodEnd !== "string" ||
        typeof savedIntent.requestKey !== "string"
      )
        throw new Error("intent");
      const intent = prepareWalletStatementRequest({
        walletId: session.payerWalletId,
        periodStart: savedIntent.periodStart,
        periodEnd: savedIntent.periodEnd,
        requestKey: savedIntent.requestKey,
        ...(savedIntent.calendar === undefined
          ? {}
          : { calendar: parseAccountStatementCalendar(savedIntent.calendar) }),
      });
      let confirmed: RequestedWalletStatement | null = null;
      if (value.confirmed !== null) {
        const saved = object(value.confirmed);
        if (
          saved.documentId !== undefined &&
          (typeof saved.documentId !== "string" || !documentIdPattern.test(saved.documentId))
        )
          throw new Error("document identity");
        if (
          typeof saved.publicReference !== "string" ||
          !/^fnd_[a-f0-9]{40}$/.test(saved.publicReference) ||
          typeof saved.sourceSnapshotHash !== "string" ||
          !/^[a-f0-9]{64}$/.test(saved.sourceSnapshotHash) ||
          saved.status !== "GENERATING" ||
          saved.officiallyIssued !== false ||
          typeof saved.artifactArchived !== "boolean"
        ) {
          throw new Error("confirmation");
        }
        confirmed = {
          ...(typeof saved.documentId === "string" ? { documentId: saved.documentId } : {}),
          publicReference: saved.publicReference,
          sourceSnapshotHash: saved.sourceSnapshotHash,
          status: "GENERATING",
          officiallyIssued: false,
          artifactArchived: saved.artifactArchived,
        };
      }
      return { version: 1, apiBaseUrl: base, intent, confirmed };
    } catch {
      throw new Error(
        "La demande enregistrée est invalide. Ne créez pas de doublon ; contactez l’assistance.",
      );
    }
  };
  const confirm = async (record: RecordV1): Promise<RequestedWalletStatement> => {
    if (record.confirmed !== null) return { ...record.confirmed };
    const result = await send(session, record.intent);
    await store.write(JSON.stringify({ ...record, confirmed: result }));
    return { ...result };
  };
  return {
    async restore() {
      if (lock.busy) throw new Error("Une demande de relevé est déjà en cours.");
      lock.busy = true;
      try {
        const record = await read();
        return record === null
          ? null
          : {
              period: prepareWalletStatementPeriod(record.intent),
              confirmed: record.confirmed === null ? null : { ...record.confirmed },
            };
      } finally {
        lock.busy = false;
      }
    },
    /** Explicit replay only: never invent a key, resolve a new period or discard a conflict. */
    async reconcile(): Promise<RequestedWalletStatement | null> {
      if (lock.busy) throw new Error("Une demande de relevé est déjà en cours.");
      lock.busy = true;
      try {
        const record = await read();
        return record === null ? null : await confirm(record);
      } finally {
        lock.busy = false;
      }
    },
    /** Explicit terminal request only; a failure never clears the durable key. */
    async abandon(): Promise<StatementAbandonment | null> {
      if (lock.busy) throw new Error("Une demande de relevé est déjà en cours.");
      lock.busy = true;
      try {
        const record = await read();
        if (record === null) return null;
        if (record.confirmed !== null)
          return { outcome: "CREATED", statement: { ...record.confirmed } };
        const result = await abandon(session, record.intent);
        if (result.outcome === "CREATED") {
          await store.write(JSON.stringify({ ...record, confirmed: result.statement }));
          return { outcome: "CREATED", statement: { ...result.statement } };
        }
        // The server has committed a terminal tombstone: this key can never create a document.
        await store.remove();
        return { outcome: "ABANDONED" };
      } finally {
        lock.busy = false;
      }
    },
    async submit(period: Period): Promise<RequestedWalletStatement> {
      if (lock.busy) throw new Error("Une demande de relevé est déjà en cours.");
      lock.busy = true;
      try {
        const requested = prepareWalletStatementPeriod(period);
        let record = await read();
        if (
          record !== null &&
          JSON.stringify(prepareWalletStatementPeriod(record.intent)) !== JSON.stringify(requested)
        ) {
          throw new Error("Terminez la demande précédente avant de changer de période.");
        }
        if (record === null) {
          record = {
            version: 1,
            apiBaseUrl: base,
            intent: prepareWalletStatementRequest({
              ...requested,
              walletId: session.payerWalletId,
              requestKey: newKey(),
            }),
            confirmed: null,
          };
          // Never POST until the recoverable key is durably stored.
          await store.write(JSON.stringify(record));
        }
        return await confirm(record);
      } finally {
        lock.busy = false;
      }
    },
    /** Explicit only: restore and submit never start archival in the background. */
    async archive(reference: string): Promise<RequestedWalletStatement> {
      if (lock.busy) throw new Error("Une demande de relevé est déjà en cours.");
      lock.busy = true;
      try {
        const record = await read();
        if (record === null || record.confirmed?.publicReference !== reference) {
          throw new Error("Confirmez le relevé avant de demander son archivage.");
        }
        const returned = object(await archive(session, { ...record.confirmed }));
        if (
          typeof returned.documentId !== "string" ||
          !documentIdPattern.test(returned.documentId) ||
          returned.publicReference !== reference ||
          returned.sourceSnapshotHash !== record.confirmed.sourceSnapshotHash ||
          (record.confirmed.documentId !== undefined &&
            returned.documentId !== record.confirmed.documentId) ||
          returned.status !== "GENERATING" ||
          returned.officiallyIssued !== false ||
          returned.artifactArchived !== true
        ) {
          throw new Error("L’archive retournée ne correspond pas au relevé confirmé.");
        }
        const confirmed: RequestedWalletStatement = {
          documentId: returned.documentId,
          publicReference: record.confirmed.publicReference,
          sourceSnapshotHash: record.confirmed.sourceSnapshotHash,
          status: "GENERATING",
          officiallyIssued: false,
          artifactArchived: true,
        };
        await store.write(JSON.stringify({ ...record, confirmed }));
        return { ...confirmed };
      } finally {
        lock.busy = false;
      }
    },
    /** Explicit acknowledgement only: an uncertain pending request cannot be discarded. */
    async acknowledge(reference: string): Promise<void> {
      if (lock.busy) throw new Error("Une demande de relevé est déjà en cours.");
      lock.busy = true;
      try {
        const record = await read();
        if (record === null || record.confirmed?.publicReference !== reference) {
          throw new Error("Confirmez le relevé reçu avant de commencer une nouvelle demande.");
        }
        await store.remove();
      } finally {
        lock.busy = false;
      }
    },
  };
}
