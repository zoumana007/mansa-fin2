export function createBalanceVisibilityPreference(device: {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
}) {
  let latestIntent: boolean | undefined;
  let pendingWrite = Promise.resolve();
  const intent = () => latestIntent;

  return {
    async load(): Promise<boolean> {
      const current = intent();
      if (current !== undefined) return current;
      try {
        const value = await device.read();
        return intent() ?? (value === null || value === "visible");
      } catch {
        return intent() ?? false;
      }
    },
    save(visible: boolean): Promise<void> {
      latestIntent = visible;
      const write = pendingWrite.then(() => device.write(visible ? "visible" : "hidden"));
      pendingWrite = write.catch(() => undefined);
      return write;
    },
  };
}
