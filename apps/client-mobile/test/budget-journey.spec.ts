import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createBudgetJourney } from "../src/utils/budget-journey";
import { getClientBudgetWallet } from "../src/api/budgets";
import { DocumentRequestTimeoutError } from "../src/api/document-request-deadline";
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
void test("two synchronous mutation attempts cannot both execute, even before React rerenders", async () => {
  const journey = createBudgetJourney(),
    wait = deferred<undefined>();
  let sends = 0;
  const first = journey.run(async () => {
    sends++;
    await wait.promise;
  });
  assert.equal(journey.isBusy(), true);
  await assert.rejects(
    journey.run(() => {
      sends++;
      return Promise.resolve();
    }),
    /déjà/,
  );
  wait.resolve(undefined);
  await first;
  assert.equal(journey.isBusy(), false);
  assert.equal(sends, 1);
  await journey.run(() => Promise.resolve());
});
void test("new reads supersede old results and a mutation invalidates pre-mutation lists", async () => {
  const journey = createBudgetJourney();
  const first = journey.beginRead(),
    second = journey.beginRead();
  assert.equal(first(), false);
  assert.equal(second(), true);
  await journey.run(() => {
    assert.equal(second(), false);
    return Promise.resolve();
  });
  const refreshed = journey.beginRead();
  assert.equal(refreshed(), true);
});
void test("unmount/account invalidation prevents both stale success and stale errors from committing", async () => {
  for (const fail of [false, true]) {
    const journey = createBudgetJourney(),
      wait = deferred<undefined>();
    let writes = 0;
    const oldRead = journey.beginRead();
    const mutation = journey.run(async (current) => {
      try {
        await wait.promise;
        if (fail) throw Error("late failure");
        if (current()) writes++;
      } catch {
        if (current()) writes++;
      }
    });
    journey.invalidate();
    assert.equal(oldRead(), false);
    wait.resolve(undefined);
    await mutation;
    assert.equal(writes, 0);
    assert.equal(journey.isBusy(), false);
    const next = journey.beginRead();
    assert.equal(next(), true);
  }
});
void test("account change before wallet resolution prevents a mutation from being transmitted", async () => {
  const journey = createBudgetJourney(),
    wallet = deferred<undefined>();
  let sent = 0;
  const mutation = journey.run(async (current) => {
    await wallet.promise;
    if (!current()) return;
    sent++;
  });
  journey.invalidate();
  wallet.resolve(undefined);
  await mutation;
  assert.equal(sent, 0);
});
void test("mutation failures release the synchronous gate; independent account views do not share it", async () => {
  const a = createBudgetJourney(),
    b = createBudgetJourney();
  await assert.rejects(
    a.run(() => Promise.reject(Error("network"))),
    /network/,
  );
  assert.equal(a.isBusy(), false);
  await a.run(async () => {
    assert.equal(b.isBusy(), false);
    await b.run(() => Promise.resolve());
  });
});
const session = { apiBaseUrl: "https://api.test", payerWalletId: "wallet", accessToken: "secret" };
const context = {
  id: "wallet",
  currencyCode: "XOF",
  countryCode: "ML",
  status: "ACTIVE",
  environment: "SANDBOX",
  publicReference: "wal_test",
};
void test("budget wallet prerequisite validates scope and context, projects fields and uses private transport", async () => {
  assert.deepEqual(
    await getClientBudgetWallet(session, (url, init) => {
      assert.equal(url, "https://api.test/v1/wallets/me/wallet");
      assert.ok(init);
      assert.equal(init.redirect, "error");
      assert.equal(init.cache, "no-store");
      assert.ok(init.signal);
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer secret");
      return Promise.resolve(
        new Response(
          JSON.stringify({ ...context, ownerUserId: "private", internalSecret: "private" }),
        ),
      );
    }),
    context,
  );
  for (const changed of [
    { id: "other" },
    { currencyCode: "xof" },
    { status: "PAUSED" },
    { countryCode: "" },
    { environment: null },
    { publicReference: undefined },
  ])
    await assert.rejects(
      getClientBudgetWallet(session, () =>
        Promise.resolve(new Response(JSON.stringify({ ...context, ...changed }))),
      ),
      /pas confirmé/,
    );
});
void test("wallet prerequisite cannot hold the budget gate forever when headers or JSON stall", async () => {
  for (const stalledBody of [false, true]) {
    const journey = createBudgetJourney();
    let signal: AbortSignal | null | undefined;
    await assert.rejects(
      journey.run(() =>
        getClientBudgetWallet(
          session,
          (_url, init) => {
            signal = init?.signal;
            if (!stalledBody) return new Promise<Response>(() => undefined);
            const response = new Response("{}");
            response.json = () => new Promise<never>(() => undefined);
            return Promise.resolve(response);
          },
          5,
        ),
      ),
      DocumentRequestTimeoutError,
    );
    assert.equal(journey.isBusy(), false);
    assert.equal(signal?.aborted, true);
  }
});
void test("budget screen keys account state, guards async continuations and disables all mutation controls", async () => {
  const source = await readFile(
    new URL("../src/screens/BudgetsScreen.tsx", import.meta.url),
    "utf8",
  );
  for (const required of [
    "JSON.stringify([props.session.apiBaseUrl, props.session.payerWalletId])",
    "journey.beginRead()",
    "journey.invalidate()",
    "journey.run(",
    "if (!current()) return",
    "getClientBudgetWallet(session)",
    "editable={!submitting}",
    "disabled={submitting}",
    "disabled={submitting || updatingId === budget.id}",
    "Number.isNaN(new Date(end).getTime())",
    "Actualiser les budgets",
    "Aucun budget pour le moment.",
  ])
    assert.ok(source.includes(required), required);
  assert.ok(!source.includes("getWalletContext(session)"));
});
