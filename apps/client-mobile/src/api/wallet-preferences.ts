import * as SecureStore from "expo-secure-store";
import { createBalanceVisibilityPreference } from "../utils/balance-visibility";

const balanceVisibilityKey = "mansa.client.wallet.balance-visible.v1";
const visibility = createBalanceVisibilityPreference({
  read: () => SecureStore.getItemAsync(balanceVisibilityKey),
  write: (value) => SecureStore.setItemAsync(balanceVisibilityKey, value),
});

export const loadBalanceVisibility = () => visibility.load();
export const saveBalanceVisibility = (visible: boolean) => visibility.save(visible);
