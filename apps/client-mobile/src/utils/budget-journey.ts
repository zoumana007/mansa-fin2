import { createDocumentRequestGate } from "./document-request-gate";

/** UI sequencing only: neither server authorization nor durable idempotence. */
export function createBudgetJourney() {
  const requests = createDocumentRequestGate();
  let busy = false;
  return {
    beginRead: () => requests.begin("list"),
    beginRecovery: () => requests.begin("recovery"),
    invalidate: () => {
      requests.invalidate();
    },
    isBusy: () => busy,
    async run<T>(task: (current: () => boolean) => Promise<T>): Promise<T> {
      if (busy) throw new Error("Une action sur les budgets est déjà en cours.");
      busy = true;
      requests.invalidate("list");
      const current = requests.begin("mutation");
      try {
        return await task(current);
      } finally {
        busy = false;
      }
    },
  };
}
