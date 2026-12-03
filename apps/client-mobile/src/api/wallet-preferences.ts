import * as SecureStore from "expo-secure-store";

const balanceVisibilityKey = "mansa.client.wallet.balance-visible.v1";
let pendingWrite = Promise.resolve();

export async function loadBalanceVisibility(): Promise<boolean> {
  await pendingWrite;
  return (await SecureStore.getItemAsync(balanceVisibilityKey)) !== "hidden";
}

export function saveBalanceVisibility(visible: boolean): Promise<void> {
  const write = pendingWrite.then(() =>
    SecureStore.setItemAsync(balanceVisibilityKey, visible ? "visible" : "hidden"),
  );
  pendingWrite = write.catch(() => undefined);
  return write;
}
