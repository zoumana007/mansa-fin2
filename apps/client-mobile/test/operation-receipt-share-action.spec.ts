import assert from "node:assert/strict";
import test from "node:test";
import { createOperationReceiptShareAction } from "../src/services/operation-receipt-share-action";
import type { downloadAndShareOperationReceiptPdf } from "../src/services/operation-receipt-pdf";

const request = () => ({
  session: { apiBaseUrl: "https://api.test", accessToken: "private", payerWalletId: "wallet" },
  kind: "PAYMENT" as const,
  receiptId: "receipt",
});
const active = () => true;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

void test("two immediate taps load and open one download, with retry after completion", async () => {
  const gate = deferred<string>();
  let loads = 0,
    downloads = 0;
  const action = createOperationReceiptShareAction(() => {
    loads++;
    return Promise.resolve(() => {
      downloads++;
      return gate.promise;
    });
  });
  const first = action.run(request(), active);
  assert.equal(action.isBusy(), true);
  assert.equal(await action.run(request(), active), "busy");
  assert.equal(loads, 1);
  assert.equal(downloads, 1);
  gate.resolve("file:///private/receipt.pdf");
  assert.equal(await first, "opened");
  assert.equal(action.isBusy(), false);
  assert.equal(await action.run(request(), active), "opened");
  assert.equal(downloads, 2);
});

void test("inactive or unauthenticated views never load native modules", async () => {
  let calls = 0;
  const action = createOperationReceiptShareAction(() => {
    calls++;
    return Promise.reject(Error("must not load"));
  });
  assert.equal(await action.run(request(), () => false), "inactive");
  assert.equal(await action.run({ ...request(), session: null }, active), "failed");
  assert.equal(calls, 0);
  assert.equal(action.isBusy(), false);
});

void test("closing during module loading prevents a download and unlocks the action", async () => {
  const gate = deferred<typeof downloadAndShareOperationReceiptPdf>();
  let live = true,
    calls = 0;
  const action = createOperationReceiptShareAction(() => gate.promise);
  const pending = action.run(request(), () => live);
  live = false;
  gate.resolve(() => {
    calls++;
    return Promise.resolve("file:///private/receipt.pdf");
  });
  assert.equal(await pending, "inactive");
  assert.equal(calls, 0);
  assert.equal(action.isBusy(), false);
});

void test("closing during a native download revokes authorization to show sharing", async () => {
  const gate = deferred<string>();
  let live = true;
  const action = createOperationReceiptShareAction(() =>
    Promise.resolve(async (_session, _kind, _id, canShare) => {
      const uri = await gate.promise;
      assert.equal(canShare(), false);
      return uri;
    }),
  );
  const pending = action.run(request(), () => live);
  await Promise.resolve();
  live = false;
  gate.resolve("file:///private/receipt.pdf");
  assert.equal(await pending, "inactive");
  assert.equal(action.isBusy(), false);
});

void test("module and native failures are sanitized, release the lock and allow retry", async () => {
  for (const stage of ["load", "download"]) {
    let fail = true;
    const action = createOperationReceiptShareAction(() => {
      if (fail && stage === "load") return Promise.reject(Error("Authorization: Bearer private"));
      return Promise.resolve(() => {
        if (fail) return Promise.reject(Error("https://api.test/private?token=secret"));
        return Promise.resolve("file:///private/receipt.pdf");
      });
    });
    assert.equal(await action.run(request(), active), "failed");
    assert.equal(action.isBusy(), false);
    fail = false;
    assert.equal(await action.run(request(), active), "opened");
  }
});

void test("request values are frozen before async loading; separate views share no lock", async () => {
  const gate = deferred<undefined>();
  const input = request();
  const action = createOperationReceiptShareAction(async () => {
    await gate.promise;
    return (session, kind, id) => {
      assert.equal(session.accessToken, "private");
      assert.equal(session.apiBaseUrl, "https://api.test");
      assert.equal(id, "receipt");
      assert.equal(kind, "PAYMENT");
      assert.equal(Object.isFrozen(session), true);
      return Promise.resolve("file:///private/receipt.pdf");
    };
  });
  const pending = action.run(input, active);
  input.session.accessToken = "changed";
  input.session.apiBaseUrl = "https://evil.test";
  input.receiptId = "changed";
  const other = createOperationReceiptShareAction(() =>
    Promise.resolve(() => Promise.resolve("file:///other.pdf")),
  );
  assert.equal(await other.run(request(), active), "opened");
  gate.resolve(undefined);
  assert.equal(await pending, "opened");
});
