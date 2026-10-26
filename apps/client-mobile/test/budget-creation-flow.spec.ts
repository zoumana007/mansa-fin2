import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createBudgetCreationFlow } from "../src/services/budget-creation-flow";
import { createClientBudget } from "../src/api/budgets";
const walletId = "11111111-1111-4111-8111-111111111111",
  key = "22222222-2222-4222-8222-222222222222",
  id = "33333333-3333-4333-8333-333333333333";
const session = {
  apiBaseUrl: "https://api.test",
  payerWalletId: walletId,
  accessToken: "never-persist-token",
};
const input = {
  walletId,
  title: "Transport",
  scope: "PERIOD" as const,
  currencyCode: "XOF",
  limitAmount: "9007199254740993",
  periodStart: "2027-01-01T00:00:00.000Z",
  periodEnd: "2027-02-01T00:00:00.000Z",
};
function memory() {
  let raw: string | null = null;
  return {
    get: () => raw,
    inject: (value: string) => {
      raw = value;
    },
    store: {
      read: () => Promise.resolve(raw),
      write: (value: string) => {
        raw = value;
        return Promise.resolve();
      },
      remove: () => {
        raw = null;
        return Promise.resolve();
      },
    },
  };
}
void test("budget creation persists before sending and restarts without automatic transmission or a new key", async () => {
  const m = memory();
  let first: unknown;
  const flow = createBudgetCreationFlow(
    session,
    m.store,
    () => key,
    (body) => {
      assert.ok(m.get());
      first = body;
      return Promise.reject(Error("lost response"));
    },
  );
  await assert.rejects(flow.submit(input));
  assert.ok(!m.get()?.includes(session.accessToken));
  let sends = 0;
  const restarted = createBudgetCreationFlow(
    session,
    m.store,
    () => {
      throw Error("no new key");
    },
    (body) => {
      sends++;
      assert.deepEqual(body, first);
      return Promise.resolve({ id });
    },
  );
  assert.equal((await restarted.restore())?.confirmedId, null);
  assert.equal(sends, 0);
  await assert.rejects(restarted.submit({ ...input, limitAmount: "1" }));
  await assert.rejects(restarted.acknowledge(id));
  assert.equal((await restarted.reconcile())?.confirmedId, id);
  await restarted.reconcile();
  assert.equal(sends, 1);
  await restarted.acknowledge(id);
  assert.equal(await restarted.restore(), null);
});
void test("storage failures prevent sending or preserve the original request when confirmation cannot be saved", async () => {
  const m = memory();
  let sends = 0;
  const first = createBudgetCreationFlow(
    session,
    { ...m.store, write: () => Promise.reject(Error("storage")) },
    () => key,
    () => {
      sends++;
      return Promise.resolve({ id });
    },
  );
  await assert.rejects(first.submit(input));
  assert.equal(sends, 0);
  let writes = 0;
  const second = createBudgetCreationFlow(
    session,
    {
      ...m.store,
      write: (value) => (++writes === 2 ? Promise.reject(Error("storage")) : m.store.write(value)),
    },
    () => key,
    () => Promise.resolve({ id }),
  );
  await assert.rejects(second.submit(input));
  assert.equal((await second.restore())?.confirmedId, null);
  assert.ok(m.get()?.includes(`budget-${key}`));
});
void test("corrupt, foreign-account and foreign-origin records fail closed and remain unchanged", async () => {
  const m = memory();
  const valid = {
    version: 1,
    apiBaseUrl: session.apiBaseUrl,
    body: input,
    idempotencyKey: `budget-${key}`,
    confirmedId: null,
  };
  for (const bad of [
    "{",
    JSON.stringify({ ...valid, apiBaseUrl: "https://other.test" }),
    JSON.stringify({ ...valid, body: { ...input, walletId: id } }),
    JSON.stringify({ ...valid, body: { ...input, limitAmount: "1.5" } }),
    JSON.stringify({ ...valid, confirmedId: "invalid" }),
  ]) {
    m.inject(bad);
    const flow = createBudgetCreationFlow(session, m.store, () => key);
    await assert.rejects(flow.restore());
    await assert.rejects(flow.submit(input));
    await assert.rejects(flow.reconcile());
    assert.equal(m.get(), bad);
  }
});
void test("shared native lock serializes independent mounted flows and malformed confirmations do not clear a request", async () => {
  const m = memory(),
    lock = { busy: false };
  let release!: () => void;
  const wait = new Promise<void>((done) => {
    release = done;
  });
  const a = createBudgetCreationFlow(
    session,
    m.store,
    () => key,
    async () => {
      await wait;
      return {};
    },
    lock,
  );
  const b = createBudgetCreationFlow(session, m.store, () => key, undefined, lock);
  const running = a.submit(input);
  await assert.rejects(b.submit(input), /déjà/);
  release();
  await assert.rejects(running);
  assert.equal((await a.restore())?.confirmedId, null);
});
void test("production adapter sends exact key/body and can recover an archived budget without reactivating it", async () => {
  const m = memory();
  let raw: unknown;
  const flow = createBudgetCreationFlow(
    session,
    m.store,
    () => key,
    (body) =>
      createClientBudget(session, body, (_url, init) => {
        assert.ok(init);
        assert.equal(typeof init.body, "string");
        raw = JSON.parse(init.body as string);
        return Promise.resolve(
          new Response(JSON.stringify({ ...input, id, scopeValue: null, status: "ARCHIVED" })),
        );
      }),
  );
  assert.equal((await flow.submit(input)).confirmedId, id);
  assert.deepEqual(raw, { ...input, idempotencyKey: `budget-${key}` });
  await assert.rejects(
    createClientBudget(session, input, () =>
      Promise.resolve(
        new Response(JSON.stringify({ ...input, id, scopeValue: null, status: "ARCHIVED" })),
      ),
    ),
    /pas confirmée/,
  );
});
void test("API timeout releases the flow but retains its intent; restore never retries a timed-out request", async () => {
  const m = memory();
  let calls = 0;
  const flow = createBudgetCreationFlow(
    session,
    m.store,
    () => key,
    (body) =>
      createClientBudget(
        session,
        body,
        () => {
          calls++;
          return new Promise<Response>(() => undefined);
        },
        5,
      ),
  );
  await assert.rejects(flow.submit(input));
  assert.equal((await flow.restore())?.confirmedId, null);
  assert.equal(calls, 1);
});
void test("native store is origin/account scoped and the screen requires explicit recovery before another creation", async () => {
  const native = await readFile(
    new URL("../src/services/budget-creation.ts", import.meta.url),
    "utf8",
  );
  const screen = await readFile(
    new URL("../src/screens/BudgetsScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(
    native.includes("SHA256, scope") &&
      native.includes("session.payerWalletId") &&
      native.includes("SecureStore.setItemAsync"),
  );
  assert.ok(!native.includes("session.accessToken"));
  for (const text of [
    "void restoreCreation()",
    "flow.submit(input)",
    "flow.reconcile()",
    "flow.acknowledge(",
    "!creationReady || pendingCreation !== null",
    "Reprendre la création enregistrée",
  ])
    assert.ok(screen.includes(text));
});
