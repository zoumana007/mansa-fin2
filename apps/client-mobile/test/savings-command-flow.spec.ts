import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
  createSavingsCommandFlow,
  type SavingsCommand,
} from "../src/services/savings-command-flow";
const walletId = "11111111-1111-4111-8111-111111111111";
const vaultId = "22222222-2222-4222-8222-222222222222";
const key = "33333333-3333-4333-8333-333333333333";
const id = "44444444-4444-4444-8444-444444444444";
const session = {
  apiBaseUrl: "https://api.test",
  payerWalletId: walletId,
  accessToken: "never-store-token",
};
const commands: SavingsCommand[] = [
  {
    kind: "create",
    currencyCode: "XOF",
    body: {
      sourceWalletId: walletId,
      title: "Études",
      category: "education",
      initialContribution: "9007199254740993",
      targetAmount: "9223372036854775807",
      targetDate: "2030-01-01T00:00:00.000Z",
    },
  },
  {
    kind: "rule",
    currencyCode: "XOF",
    vaultId,
    body: {
      sourceWalletId: walletId,
      amount: "9007199254740993",
      frequency: "CUSTOM_DAYS",
      intervalDays: "3",
      firstExecutionAt: "2030-01-01T00:00:00.000Z",
    },
  },
  { kind: "request", currencyCode: "XOF", vaultId, body: { walletId, amount: "9007199254740993" } },
];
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
for (const command of commands) {
  void test(`${command.kind}: durable intent survives lost response and restart with identical body and key`, async () => {
    const m = memory();
    let first: unknown;
    const flow = createSavingsCommandFlow(
      session,
      m.store,
      () => key,
      (value, sentKey) => {
        assert.ok(m.get());
        first = [value, sentKey];
        return Promise.reject(Error("lost after server commit"));
      },
    );
    await assert.rejects(flow.submit(command));
    assert.ok(!m.get()?.includes(session.accessToken));
    await assert.rejects(flow.submit(command), /Vérifiez/);
    await assert.rejects(flow.acknowledge(id), /pas confirmée/);
    let sends = 0;
    const restarted = createSavingsCommandFlow(
      session,
      m.store,
      () => {
        throw Error("new key forbidden");
      },
      (value, sentKey) => {
        assert.deepEqual([value, sentKey], first);
        sends++;
        return Promise.resolve({ id, status: "PENDING", arbitraryPrivateData: "not stored" });
      },
    );
    assert.equal((await restarted.restore())?.confirmedId, null);
    assert.equal(sends, 0);
    assert.equal((await restarted.reconcile())?.confirmedId, id);
    assert.equal((await restarted.reconcile())?.confirmedId, id);
    assert.equal(sends, 1);
    assert.ok(!m.get()?.includes("arbitraryPrivateData"));
    await restarted.acknowledge(id);
    assert.equal(await restarted.restore(), null);
  });
}
void test("production dispatcher uses existing authenticated API routes and the saved key for all three commands", async () => {
  const original = globalThis.fetch;
  try {
    for (const input of commands) {
      let calls = 0;
      globalThis.fetch = (url, init) => {
        calls++;
        const suffix =
          input.kind === "create"
            ? "/v1/savings"
            : input.kind === "rule"
              ? `/v1/savings/${vaultId}/rules`
              : `/v1/savings/${vaultId}/withdrawal-requests`;
        assert.equal(url, `${session.apiBaseUrl}${suffix}`);
        assert.ok(init);
        assert.equal(init.method, "POST");
        assert.equal(
          new Headers(init.headers).get("authorization"),
          `Bearer ${session.accessToken}`,
        );
        assert.equal(typeof init.body, "string");
        assert.deepEqual(JSON.parse(init.body as string), {
          ...input.body,
          idempotencyKey: `savings-${key}`,
        });
        return Promise.resolve(
          new Response(
            JSON.stringify(
              input.kind === "rule"
                ? {
                    id,
                    amount: input.body.amount,
                    frequency: input.body.frequency,
                    intervalDays: 3,
                    nextExecutionAt: input.body.firstExecutionAt,
                    status: "ACTIVE",
                  }
                : { id },
            ),
            { status: 201 },
          ),
        );
      };
      const m = memory();
      const flow = createSavingsCommandFlow(session, m.store, () => key);
      assert.equal((await flow.submit(input)).confirmedId, id);
      await flow.reconcile();
      assert.equal(calls, 1);
    }
  } finally {
    globalThis.fetch = original;
  }
});
void test("failed initial persistence prevents sending; failed confirmation persistence preserves original intent", async () => {
  const input = commands[0];
  assert.ok(input);
  const m = memory();
  let sends = 0;
  const first = createSavingsCommandFlow(
    session,
    { ...m.store, write: () => Promise.reject(Error("disk")) },
    () => key,
    () => {
      sends++;
      return Promise.resolve({ id });
    },
  );
  await assert.rejects(first.submit(input));
  assert.equal(sends, 0);
  let writes = 0;
  const second = createSavingsCommandFlow(
    session,
    {
      ...m.store,
      write: (value) => (++writes === 2 ? Promise.reject(Error("disk")) : m.store.write(value)),
    },
    () => key,
    () => Promise.resolve({ id }),
  );
  await assert.rejects(second.submit(input));
  assert.equal((await second.restore())?.confirmedId, null);
  const third = createSavingsCommandFlow(
    session,
    m.store,
    () => key,
    (_, sentKey) => {
      assert.equal(sentKey, `savings-${key}`);
      return Promise.resolve({ id });
    },
  );
  assert.equal((await third.reconcile())?.confirmedId, id);
});
void test("corrupt, cross-account, cross-origin and invalid monetary records remain untouched and cannot send", async () => {
  const input = commands[2];
  assert.ok(input);
  const valid = {
    version: 1,
    apiBaseUrl: session.apiBaseUrl,
    command: input,
    idempotencyKey: `savings-${key}`,
    confirmedId: null,
  };
  for (const bad of [
    "{",
    JSON.stringify({ ...valid, apiBaseUrl: "https://other.test" }),
    JSON.stringify({ ...valid, command: { ...input, body: { walletId: vaultId, amount: "1" } } }),
    JSON.stringify({ ...valid, confirmedId: "bad" }),
    JSON.stringify({ ...valid, command: { ...input, body: { walletId, amount: "1.5" } } }),
  ]) {
    const m = memory();
    m.inject(bad);
    const flow = createSavingsCommandFlow(
      session,
      m.store,
      () => key,
      () => {
        throw Error("must not send");
      },
    );
    await assert.rejects(flow.restore(), /invalide/);
    await assert.rejects(flow.submit(input));
    await assert.rejects(flow.reconcile());
    assert.equal(m.get(), bad);
  }
});
void test("invalid schedules, overflows and unknown commands are rejected before persistence or network", async () => {
  const m = memory();
  const input = commands[1];
  assert.ok(input);
  for (const bad of [
    { ...input, kind: "unknown" },
    { ...input, body: { ...input.body, amount: "9223372036854775808" } },
    { ...input, body: { ...input.body, intervalDays: "0" } },
    { ...input, body: { ...input.body, firstExecutionAt: "not a date" } },
  ]) {
    const flow = createSavingsCommandFlow(
      session,
      m.store,
      () => key,
      () => {
        throw Error("must not send");
      },
    );
    await assert.rejects(flow.submit(bad as SavingsCommand), /invalide/);
    assert.equal(m.get(), null);
  }
});
void test("multiple mounted flows share a lock and malformed success cannot clear an intent", async () => {
  const m = memory();
  const input = commands[0];
  assert.ok(input);
  const lock = { busy: false };
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  const first = createSavingsCommandFlow(
    session,
    m.store,
    () => key,
    async () => {
      await waiting;
      return {};
    },
    lock,
  );
  const second = createSavingsCommandFlow(session, m.store, () => key, undefined, lock);
  const running = first.submit(input);
  await assert.rejects(second.submit(input), /déjà/);
  release();
  await assert.rejects(running, /invalide/);
  assert.equal((await first.restore())?.confirmedId, null);
});
void test("native storage and screen expose explicit recovery without automatic resend or plaintext tokens", async () => {
  const native = await readFile(
    new URL("../src/services/savings-command.ts", import.meta.url),
    "utf8",
  );
  const screen = await readFile(
    new URL("../src/screens/SavingsVaultsScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(
    native.includes("SHA256, scope") &&
      native.includes("session.payerWalletId") &&
      native.includes("SecureStore.setItemAsync"),
  );
  assert.ok(!native.includes("session.accessToken"));
  assert.ok(screen.includes("void restoreCommand()") && screen.includes("flow.reconcile()"));
  for (const kind of ["create", "rule", "request"]) assert.ok(screen.includes(`kind: "${kind}"`));
  assert.ok(screen.includes("!commandReady || pendingCommand !== null"));
});
