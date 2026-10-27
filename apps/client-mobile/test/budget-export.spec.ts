import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { budgetCsvFileName, budgetCsvUrl, downloadBudgetCsv } from "../src/api/budget-export.js";
import { shareBudgetCsv, type BudgetExportDevice } from "../src/services/budget-export.js";

const id = "33333333-3333-4333-8333-333333333333";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "private",
  payerWalletId: "wallet",
};
const bytes = new TextEncoder().encode(
  "schema_version,document_kind\r\n1,PRIVATE_BUDGET_TRACKING_NOT_BANK_STATEMENT\r\n",
);
function response(changes: Record<string, string> = {}, status = 200, content = bytes) {
  return new Response(content, {
    status,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-length": String(content.byteLength),
      "content-disposition": `attachment; filename="${budgetCsvFileName(id)}"`,
      ...changes,
    },
  });
}

void test("budget CSV transport uses the authenticated private route and verifies the downloaded file", async () => {
  const result = await downloadBudgetCsv(session, id, (url, init) => {
    assert.equal(url, budgetCsvUrl(session, id));
    assert.equal(init?.cache, "no-store");
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    assert.deepEqual(init.headers, { authorization: "Bearer private" });
    assert.ok(init.signal);
    return Promise.resolve(response());
  });
  assert.deepEqual(result.bytes, bytes);
  assert.equal(result.fileName, `mansa-budget-${id}.csv`);
  const compressed = await downloadBudgetCsv(session, id, () =>
    Promise.resolve(response({ "content-encoding": "gzip", "content-length": "30" })),
  );
  assert.deepEqual(compressed.bytes, bytes);
});

void test("invalid destinations and IDs fail before credentials are transmitted", async () => {
  let calls = 0;
  const fetcher: typeof fetch = () => {
    calls++;
    return Promise.resolve(response());
  };
  for (const bad of ["../foreign", "bad", `${id}?token=secret`])
    await assert.rejects(downloadBudgetCsv(session, bad, fetcher));
  for (const apiBaseUrl of [
    "http://api.mansa.test",
    "https://user:secret@api.mansa.test",
    "file:///private",
  ])
    await assert.rejects(downloadBudgetCsv({ ...session, apiBaseUrl }, id, fetcher));
  assert.equal(calls, 0);
});

void test("budget CSV rejects partial, foreign, oversized and redirected files without disclosing backend errors", async () => {
  for (const file of [
    response({}, 403),
    response({}, 206),
    response({ "content-type": "application/json" }),
    response({ "content-length": "0" }),
    response({ "content-length": "9000000" }),
    response({ "content-length": String(bytes.length + 1) }),
    response({ "content-disposition": 'attachment; filename="foreign.csv"' }),
    response({}, 200, new TextEncoder().encode("private backend error")),
  ])
    await assert.rejects(
      downloadBudgetCsv(session, id, () => Promise.resolve(file)),
      (error: Error) => !error.message.includes("private backend error"),
    );
  const redirected = response();
  Object.defineProperty(redirected, "redirected", { value: true });
  await assert.rejects(downloadBudgetCsv(session, id, () => Promise.resolve(redirected)));
  await assert.rejects(
    downloadBudgetCsv(
      session,
      id,
      () =>
        new Promise(() => {
          /* stalled transport */
        }),
      5,
    ),
  );
  const bodyStall = response();
  Object.defineProperty(bodyStall, "arrayBuffer", {
    value: () =>
      new Promise(() => {
        /* stalled body */
      }),
  });
  await assert.rejects(downloadBudgetCsv(session, id, () => Promise.resolve(bodyStall), 5));
});

void test("sharing removes temporary CSV copies after success, cancellation and share failure", async () => {
  for (const scenario of [
    "success",
    "share-failure",
    "cancel-before-download",
    "cancel-after-download",
    "cancel-after-create",
  ]) {
    let current = scenario !== "cancel-before-download";
    const calls = { download: 0, create: 0, share: 0, dispose: 0 };
    const device: BudgetExportDevice = {
      available: () => Promise.resolve(true),
      create: (data, fileName) => {
        calls.create++;
        assert.deepEqual(data, bytes);
        assert.equal(fileName, budgetCsvFileName(id));
        if (scenario === "cancel-after-create") current = false;
        return Promise.resolve({
          uri: "file://private/budget.csv",
          dispose: () => {
            calls.dispose++;
            return Promise.resolve();
          },
        });
      },
      share: () => {
        calls.share++;
        return scenario === "share-failure"
          ? Promise.reject(new Error("share failed"))
          : Promise.resolve();
      },
    };
    const task = shareBudgetCsv(
      session,
      id,
      device,
      () => current,
      () => {
        calls.download++;
        if (scenario === "cancel-after-download") current = false;
        return Promise.resolve(response());
      },
    );
    if (scenario === "share-failure") await assert.rejects(task);
    else await task;
    assert.equal(calls.dispose, calls.create, scenario);
    if (scenario.startsWith("cancel")) assert.equal(calls.share, 0);
    if (scenario === "cancel-before-download") assert.equal(calls.download, 0);
  }
});

void test("CSV export is explicitly user initiated with a synchronous double-press guard", async () => {
  const component = await readFile(
    new URL("../src/components/BudgetExport.tsx", import.meta.url),
    "utf8",
  );
  const expenses = await readFile(
    new URL("../src/components/BudgetExpenses.tsx", import.meta.url),
    "utf8",
  );
  for (const expected of [
    "if (busy.current) return",
    "gate.invalidate()",
    "downloadAndShareBudgetCsv(session, budgetId, current)",
    "Exporter en CSV",
    "Ce suivi n’est pas un relevé bancaire",
  ])
    assert.ok(component.includes(expected), expected);
  assert.ok(expenses.includes("<BudgetExport key={budget.id}"));
});
