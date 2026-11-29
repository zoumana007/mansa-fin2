import { parsePendingMansaTransfer, type PendingMansaTransfer } from "./pending-transfer-record";

interface PendingStorage {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

const legacyKey = "mansa.client.pending-transfer.v1";

export function createPendingTransferStore(storage: PendingStorage) {
  let queue: Promise<unknown> = Promise.resolve();
  function serialize<T>(operation: () => Promise<T>) {
    const current = queue.then(operation);
    queue = current.catch(() => undefined);
    return current;
  }
  async function read(key: string) {
    const raw = await storage.getItemAsync(key);
    if (raw === null) return null;
    const command = parsePendingMansaTransfer(raw);
    if (command === null) throw new Error("La confirmation enregistrée ne peut pas être relue.");
    return command;
  }
  return {
    load(key: string, walletId: string) {
      return serialize(async () => {
        const command = await read(key);
        if (command !== null) {
          if (command.senderWalletId !== walletId) throw new Error("Portefeuille incohérent.");
          return { command, legacy: false };
        }
        const old = await read(legacyKey);
        return old?.senderWalletId === walletId ? { command: old, legacy: true } : null;
      });
    },
    save(key: string, walletId: string, command: PendingMansaTransfer) {
      return serialize(async () => {
        const serialized = JSON.stringify(command);
        if (parsePendingMansaTransfer(serialized) === null)
          throw new Error("La confirmation n’est pas valide.");
        const existing = await read(key);
        const old = await read(legacyKey);
        if (
          command.senderWalletId !== walletId ||
          existing !== null ||
          old?.senderWalletId === walletId
        )
          throw new Error("Vérifiez le virement précédent avant d’en confirmer un autre.");
        await storage.setItemAsync(key, serialized);
      });
    },
    clear(key: string, command: PendingMansaTransfer, legacy: boolean) {
      return serialize(async () => {
        const target = legacy ? legacyKey : key;
        const canonical = parsePendingMansaTransfer(JSON.stringify(command));
        if (canonical !== null && JSON.stringify(await read(target)) === JSON.stringify(canonical))
          await storage.deleteItemAsync(target);
      });
    },
  };
}
