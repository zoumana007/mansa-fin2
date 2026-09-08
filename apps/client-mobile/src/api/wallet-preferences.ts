import * as SecureStore from "expo-secure-store";

const balanceVisibilityKey = "mansa.client.wallet.balance-visible.v1";

export async function loadBalanceVisibility(): Promise<boolean> {
  return (await SecureStore.getItemAsync(balanceVisibilityKey)) !== "hidden";
}

export async function saveBalanceVisibility(visible: boolean): Promise<void> {
  await SecureStore.setItemAsync(balanceVisibilityKey, visible ? "visible" : "hidden");
}
