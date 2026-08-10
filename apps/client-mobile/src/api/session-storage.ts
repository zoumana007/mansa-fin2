import * as SecureStore from "expo-secure-store";
import { randomUUID } from "expo-crypto";
import type { PersistedClientSession } from "./client-session";
import { parseStoredSession } from "./session-record";

const SESSION_KEY = "mansa.client.session.v1";
const DEVICE_KEY = "mansa.client.device.v1";

export async function loadSession(): Promise<PersistedClientSession | null> {
  return parseStoredSession(await SecureStore.getItemAsync(SESSION_KEY));
}

export async function saveSession(session: PersistedClientSession): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY);
}

export async function getOrCreateDeviceIdentifier(): Promise<string> {
  const existing = await SecureStore.getItemAsync(DEVICE_KEY);
  if (existing !== null) return existing;
  const identifier = `mansa-client-${randomUUID()}`;
  await SecureStore.setItemAsync(DEVICE_KEY, identifier);
  return identifier;
}
