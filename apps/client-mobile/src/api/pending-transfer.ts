import * as SecureStore from "expo-secure-store";
import { parsePendingMansaTransfer } from "./pending-transfer-record";
import type { PendingMansaTransfer } from "./pending-transfer-record";

export type { PendingMansaTransfer } from "./pending-transfer-record";

const PENDING_TRANSFER_KEY = "mansa.client.pending-transfer.v1";

export async function loadPendingMansaTransfer(): Promise<PendingMansaTransfer | null> {
  return parsePendingMansaTransfer(await SecureStore.getItemAsync(PENDING_TRANSFER_KEY));
}

export async function savePendingMansaTransfer(input: PendingMansaTransfer): Promise<void> {
  await SecureStore.setItemAsync(PENDING_TRANSFER_KEY, JSON.stringify(input));
}

export async function clearPendingMansaTransfer(): Promise<void> {
  await SecureStore.deleteItemAsync(PENDING_TRANSFER_KEY);
}
