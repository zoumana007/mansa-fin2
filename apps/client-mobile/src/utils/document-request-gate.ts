/** Prevent stale reads from committing UI state; does not cancel or authorize HTTP. */
export function createDocumentRequestGate() {
  let epoch = 0;
  const versions = new Map<string, number>();
  return {
    begin(channel: string) {
      const scope = epoch;
      const version = (versions.get(channel) ?? 0) + 1;
      versions.set(channel, version);
      return () => epoch === scope && versions.get(channel) === version;
    },
    invalidate(channel?: string) {
      if (channel === undefined) {
        epoch++;
        versions.clear();
      } else versions.set(channel, (versions.get(channel) ?? 0) + 1);
    },
  };
}
