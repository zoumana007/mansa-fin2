import { AuthApiError } from "../api/auth";
import type { PersistedClientSession } from "../api/client-session";

interface SessionDevice {
  load(): Promise<PersistedClientSession | null>;
  save(session: PersistedClientSession): Promise<void>;
  clear(): Promise<void>;
  renew(session: PersistedClientSession): Promise<PersistedClientSession>;
  revoke(session: PersistedClientSession): Promise<void>;
}

export function createSessionLifecycle(
  device: SessionDevice,
  publish: (session: PersistedClientSession | null) => void,
) {
  let generation = 0;
  let active: PersistedClientSession | null = null;
  let refresh: Promise<void> | null = null;
  let storage: Promise<unknown> = Promise.resolve();

  function serialize<T>(task: () => Promise<T>) {
    const next = storage.then(task);
    storage = next.catch(() => undefined);
    return next;
  }

  function revoke(session: PersistedClientSession) {
    void device.revoke(session).catch(() => undefined);
  }

  return {
    async restore(baseUrl: string) {
      const version = generation;
      const stored = await serialize(() => device.load());
      if (version !== generation || stored?.apiBaseUrl !== baseUrl.replace(/\/$/, "")) return;
      active = stored;
      publish(stored);
    },
    async install(session: PersistedClientSession) {
      const version = ++generation;
      refresh = null;
      try {
        await serialize(async () => {
          if (version !== generation) return;
          await device.save(session);
          if (version !== generation) return;
          active = session;
          publish(session);
        });
      } catch (error) {
        revoke(session);
        throw error;
      }
      if (version !== generation) revoke(session);
    },
    renew(expected: PersistedClientSession) {
      if (active !== expected) return Promise.resolve();
      if (refresh !== null) return refresh;
      const version = generation;
      const task = (async () => {
        let next: PersistedClientSession;
        try {
          next = await device.renew(expected);
        } catch (error) {
          if (version !== generation) return;
          if (error instanceof AuthApiError && error.status === 401) {
            await serialize(async () => {
              if (version !== generation) return;
              active = null;
              publish(null);
              await device.clear();
            });
            return;
          }
          throw error;
        }
        await serialize(async () => {
          if (version !== generation) {
            revoke(next);
            return;
          }
          // A rotated refresh token supersedes the previous token even when local storage is unavailable.
          active = next;
          if (version === generation) publish(next);
          await device.save(next);
        });
      })().finally(() => {
        if (refresh === task) refresh = null;
      });
      refresh = task;
      return task;
    },
    async signOut() {
      ++generation;
      const previous = active;
      active = null;
      refresh = null;
      publish(null);
      if (previous !== null) revoke(previous);
      await serialize(() => device.clear());
    },
    invalidate() {
      ++generation;
      active = null;
      refresh = null;
    },
  };
}
