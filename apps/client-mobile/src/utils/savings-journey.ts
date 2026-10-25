import type { ClientSavingsRule } from "../api/savings";

export function savingsFutureDate(value: string, now = Date.now()): string | undefined {
  if (!value.trim()) return undefined;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= now)
    throw new Error("Choisissez une date future valide.");
  return date.toISOString();
}

export function savingsRuleSchedule(
  frequency: ClientSavingsRule["frequency"],
  firstDate: string,
  interval: string,
  now = Date.now(),
) {
  const firstExecutionAt = savingsFutureDate(firstDate, now);
  if (firstExecutionAt === undefined) throw new Error("Choisissez la première date de versement.");
  if (!["WEEKLY", "MONTHLY", "CUSTOM_DAYS"].includes(frequency))
    throw new Error("Choisissez une fréquence disponible.");
  if (frequency === "CUSTOM_DAYS") {
    if (!/^[1-9]\d*$/.test(interval) || !Number.isSafeInteger(Number(interval)))
      throw new Error("Indiquez un nombre entier de jours supérieur à zéro.");
    return { frequency, firstExecutionAt, intervalDays: interval };
  }
  return { frequency, firstExecutionAt };
}

/** Per mounted account view. No automatic retry, persistence or background execution. */
export function createSavingsJourney(keyFactory: () => string) {
  let running = false;
  const intents = new Map<string, string>();
  const fingerprint = (operation: string, body: unknown) => JSON.stringify([operation, body]);
  return {
    key(operation: string, body: unknown) {
      const hash = fingerprint(operation, body);
      let key = intents.get(hash);
      if (key === undefined) {
        key = `savings-${keyFactory()}`;
        intents.set(hash, key);
      }
      return key;
    },
    confirmed(operation: string, body: unknown) {
      intents.delete(fingerprint(operation, body));
    },
    async run<T>(task: () => Promise<T>): Promise<T> {
      if (running) throw new Error("Une action est déjà en cours.");
      running = true;
      try {
        return await task();
      } finally {
        running = false;
      }
    },
    isBusy: () => running,
  };
}
