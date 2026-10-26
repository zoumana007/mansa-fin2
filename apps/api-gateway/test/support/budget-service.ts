import assert from "node:assert/strict";
import { BudgetService as ProductionBudgetService } from "../../src/budget/budget.service.js";

/** Unit doubles only. Production and PostgreSQL integration use the real service. */
export class BudgetService extends ProductionBudgetService {
  constructor(...args: ConstructorParameters<typeof ProductionBudgetService>) {
    const [database] = args;
    Object.assign(database, {
      $transaction: async (
        read: (snapshot: typeof database) => Promise<unknown>,
        options: unknown,
      ) => {
        assert.deepEqual(
          options,
          (options as { isolationLevel?: string }).isolationLevel === "RepeatableRead"
            ? {
                isolationLevel: "RepeatableRead",
                maxWait: 5_000,
                timeout: 15_000,
              }
            : { maxWait: 5_000, timeout: 15_000 },
        );
        return read(database);
      },
      $executeRaw: (statement: TemplateStringsArray) => {
        assert.equal(statement.join(""), "SET TRANSACTION READ ONLY");
        return Promise.resolve(0);
      },
      $queryRaw: () => Promise.resolve([{ ready: true }]),
      accessAudit: { create: () => Promise.resolve({}) },
    });
    super(...args);
  }
}
