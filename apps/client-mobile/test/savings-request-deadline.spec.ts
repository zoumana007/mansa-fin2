import assert from "node:assert/strict";
import test from "node:test";
import {
  listClientSavingsVaults,
  createClientSavingsVault,
  createClientSavingsRule,
  requestClientSavingsVaultWithdrawal,
  fundClientSavingsVault,
  withdrawClientSavingsVault,
} from "../src/api/savings";
import { DocumentRequestTimeoutError } from "../src/api/document-request-deadline";
import {
  createSavingsCommandFlow,
  type SavingsCommand,
} from "../src/services/savings-command-flow";
import { createSavingsMovementFlow } from "../src/services/savings-movement-flow";
const walletId = "11111111-1111-4111-8111-111111111111";
const vaultId = "22222222-2222-4222-8222-222222222222";
const key = "33333333-3333-4333-8333-333333333333";
const id = "44444444-4444-4444-8444-444444444444";
const session = {
  apiBaseUrl: "https://api.test",
  payerWalletId: walletId,
  accessToken: "private-token",
};
const movement = { walletId, amount: "9007199254740993", idempotencyKey: `savings-${key}` };
const create = {
  sourceWalletId: walletId,
  title: "Études",
  category: "education",
  initialContribution: movement.amount,
  idempotencyKey: movement.idempotencyKey,
};
const rule = {
  sourceWalletId: walletId,
  amount: movement.amount,
  frequency: "WEEKLY" as const,
  firstExecutionAt: "2030-01-01T00:00:00.000Z",
  idempotencyKey: movement.idempotencyKey,
};
const never = () => new Promise<never>(() => undefined);
const endpoints = [
  { name: "list", run: (fetcher: typeof fetch) => listClientSavingsVaults(session, fetcher, 5) },
  {
    name: "create",
    run: (fetcher: typeof fetch) => createClientSavingsVault(session, create, fetcher, 5),
  },
  {
    name: "rule",
    run: (fetcher: typeof fetch) => createClientSavingsRule(session, vaultId, rule, fetcher, 5),
  },
  {
    name: "request",
    run: (fetcher: typeof fetch) =>
      requestClientSavingsVaultWithdrawal(session, vaultId, movement, fetcher, 5),
  },
  {
    name: "fund",
    run: (fetcher: typeof fetch) => fundClientSavingsVault(session, vaultId, movement, fetcher, 5),
  },
  {
    name: "withdraw",
    run: (fetcher: typeof fetch) =>
      withdrawClientSavingsVault(session, vaultId, movement, fetcher, 5),
  },
];
for (const endpoint of endpoints) {
  void test(`${endpoint.name}: stalled headers and stalled JSON both release with uncertainty and an aborted signal`, async () => {
    for (const bodyStalls of [false, true]) {
      let calls = 0;
      let signal: AbortSignal | null | undefined;
      const fetcher: typeof fetch = (_url, init) => {
        calls++;
        assert.ok(init);
        signal = init.signal;
        assert.equal(init.cache, "no-store");
        assert.equal(init.redirect, "error");
        assert.equal(
          new Headers(init.headers).get("authorization"),
          `Bearer ${session.accessToken}`,
        );
        if (!bodyStalls) return never();
        const response = new Response("{}");
        response.json = never;
        return Promise.resolve(response);
      };
      await assert.rejects(endpoint.run(fetcher), DocumentRequestTimeoutError);
      assert.equal(calls, 1);
      assert.equal(signal?.aborted, true);
    }
  });
}
function memory() {
  let raw: string | null = null;
  return {
    get: () => raw,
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
const commands: SavingsCommand[] = [
  {
    kind: "create",
    currencyCode: "XOF",
    body: {
      sourceWalletId: walletId,
      title: "Études",
      category: "education",
      initialContribution: movement.amount,
    },
  },
  {
    kind: "rule",
    currencyCode: "XOF",
    vaultId,
    body: {
      sourceWalletId: walletId,
      amount: movement.amount,
      frequency: "WEEKLY",
      firstExecutionAt: rule.firstExecutionAt,
    },
  },
  { kind: "request", currencyCode: "XOF", vaultId, body: { walletId, amount: movement.amount } },
];
for (const input of commands) {
  void test(`${input.kind}: timeout preserves intent, late response cannot confirm, explicit replay retains exact body`, async () => {
    const m = memory();
    let release!: (response: Response) => void;
    const bodies: unknown[] = [];
    const fetcher: typeof fetch = (_url, init) => {
      bodies.push(init?.body);
      if (bodies.length === 1)
        return new Promise<Response>((resolve) => {
          release = resolve;
        });
      return Promise.resolve(response());
    };
    const response = () =>
      new Response(
        JSON.stringify(
          input.kind === "rule"
            ? {
                id,
                amount: movement.amount,
                frequency: "WEEKLY",
                intervalDays: null,
                nextExecutionAt: rule.firstExecutionAt,
                status: "ACTIVE",
              }
            : { id },
        ),
        { status: 201 },
      );
    const send = (command: SavingsCommand, idempotencyKey: string) => {
      if (command.kind === "create")
        return createClientSavingsVault(session, { ...command.body, idempotencyKey }, fetcher, 5);
      if (command.kind === "rule")
        return createClientSavingsRule(
          session,
          command.vaultId,
          { ...command.body, idempotencyKey },
          fetcher,
          5,
        );
      return requestClientSavingsVaultWithdrawal(
        session,
        command.vaultId,
        { ...command.body, idempotencyKey },
        fetcher,
        5,
      );
    };
    const first = createSavingsCommandFlow(session, m.store, () => key, send);
    await assert.rejects(first.submit(input), DocumentRequestTimeoutError);
    const before = m.get();
    assert.ok(before);
    release(response());
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(m.get(), before);
    const restarted = createSavingsCommandFlow(
      session,
      m.store,
      () => {
        throw Error("no new key");
      },
      send,
    );
    assert.equal((await restarted.restore())?.confirmedId, null);
    assert.equal(bodies.length, 1);
    assert.equal((await restarted.reconcile())?.confirmedId, id);
    assert.equal(bodies[0], bodies[1]);
    await restarted.acknowledge(id);
    assert.equal(await restarted.restore(), null);
  });
}
for (const direction of ["fund", "withdraw"] as const) {
  void test(`${direction}: persistent financial recovery survives body timeout without inventing a posted result`, async () => {
    const m = memory();
    const bodies: unknown[] = [];
    const fetcher: typeof fetch = (_url, init) => {
      bodies.push(init?.body);
      const response = new Response(JSON.stringify({ id, status: "POSTED" }));
      if (bodies.length === 1) response.json = never;
      return Promise.resolve(response);
    };
    const flow = createSavingsMovementFlow(
      session,
      m.store,
      () => key,
      (intent) =>
        (direction === "fund" ? fundClientSavingsVault : withdrawClientSavingsVault)(
          session,
          intent.vaultId,
          {
            walletId: intent.walletId,
            amount: intent.amount,
            idempotencyKey: intent.idempotencyKey,
          },
          fetcher,
          5,
        ),
    );
    await assert.rejects(
      flow.submit({ vaultId, walletId, amount: movement.amount, currencyCode: "XOF", direction }),
      DocumentRequestTimeoutError,
    );
    assert.equal((await flow.restore())?.confirmed, null);
    assert.equal((await flow.reconcile())?.confirmed?.id, id);
    assert.equal(bodies[0], bodies[1]);
    await flow.acknowledge(id);
    assert.equal(await flow.restore(), null);
  });
}
void test("invalid deadlines never transmit and HTTP/JSON errors remain localized rather than leaking backend bodies", async () => {
  let calls = 0;
  for (const invalid of [0, -1, 30_001, Number.NaN])
    await assert.rejects(
      listClientSavingsVaults(
        session,
        () => {
          calls++;
          return never();
        },
        invalid,
      ),
    );
  assert.equal(calls, 0);
  for (const status of [400, 401, 403, 404, 409, 422, 500]) {
    await assert.rejects(
      listClientSavingsVaults(
        session,
        () => Promise.resolve(new Response("backend-secret", { status })),
        100,
      ),
      (error: unknown) =>
        error instanceof Error &&
        !(error instanceof DocumentRequestTimeoutError) &&
        !error.message.includes("backend-secret"),
    );
  }
  await assert.rejects(
    listClientSavingsVaults(session, () => Promise.resolve(new Response("not-json")), 100),
    /Réponse illisible/,
  );
});
