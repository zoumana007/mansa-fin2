import { randomUUID } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { PersistedAgentSession } from "./agent-session";
import { parseStoredAgentSession } from "./session-record";

const SESSION_KEY = "mansa.agent.session.v1";
const DEVICE_KEY = "mansa.agent.device.v1";

export async function loadAgentSession(): Promise<PersistedAgentSession | null> {
  return parseStoredAgentSession(await SecureStore.getItemAsync(SESSION_KEY));
}

export async function saveAgentSession(session: PersistedAgentSession): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function clearAgentSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY);
}

export async function getOrCreateAgentDeviceIdentifier(): Promise<string> {
  const existing = await SecureStore.getItemAsync(DEVICE_KEY);
  if (existing !== null) return existing;
  const identifier = `mansa-agent-${randomUUID()}`;
  await SecureStore.setItemAsync(DEVICE_KEY, identifier);
  return identifier;
}
