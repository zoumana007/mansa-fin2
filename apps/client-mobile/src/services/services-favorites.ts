import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { serviceShortcuts } from "../screens/services-design";

const knownLabels = new Set<string>(serviceShortcuts.map(([label]) => label));

export async function servicesFavoritesKey(scope: string) {
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, scope);
  return `mansa.services.favorites.v1.${hash}`;
}

export async function loadServicesFavorites(key: string): Promise<readonly string[]> {
  const raw = await SecureStore.getItemAsync(key);
  if (!raw) return [];
  const values: unknown = JSON.parse(raw);
  return Array.isArray(values)
    ? [
        ...new Set(
          values.filter(
            (value): value is string => typeof value === "string" && knownLabels.has(value),
          ),
        ),
      ]
    : [];
}

export function saveServicesFavorites(key: string, values: readonly string[]) {
  return SecureStore.setItemAsync(
    key,
    JSON.stringify(values.filter((value) => knownLabels.has(value))),
  );
}
