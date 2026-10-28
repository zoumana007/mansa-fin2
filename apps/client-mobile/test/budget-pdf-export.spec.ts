import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { budgetPdfFileName, budgetPdfUrl, downloadBudgetPdf } from "../src/api/budget-export.js";
import { shareBudgetPdf, type BudgetExportDevice } from "../src/services/budget-export.js";

const id = "33333333-3333-4333-8333-333333333333";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet",
  accessToken: "private",
};
const bytes = new TextEncoder().encode("%PDF-1.7\nBudget fictif\n%%EOF\n");
const response = (body = bytes, headers: Record<string, string> = {}, status = 200) =>
  new Response(body, {
    status,
    headers: {
      "content-type": "application/pdf",
      "content-length": String(body.byteLength),
      "content-disposition": `attachment; filename="${budgetPdfFileName(id)}"`,
      ...headers,
    },
  });

void test("budget PDF uses the same private bounded transport but requires PDF identity and complete signature", async () => {
  const result = await downloadBudgetPdf(session, id, (url, init) => {
    assert.equal(url, budgetPdfUrl(session, id));
    assert.equal(init?.cache, "no-store");
    assert.equal(init.redirect, "error");
    assert.deepEqual(init.headers, { authorization: "Bearer private" });
    return Promise.resolve(response());
  });
  assert.deepEqual(result.bytes, bytes);
  assert.equal(result.fileName, `mansa-budget-${id}.pdf`);
  for (const file of [
    response(bytes, {}, 206),
    response(bytes, { "content-type": "text/csv" }),
    response(bytes, { "content-disposition": 'attachment; filename="other.pdf"' }),
    response(bytes, { "content-length": "999" }),
    response(new TextEncoder().encode("%PDF-1.7\nincomplete")),
    response(new TextEncoder().encode("private server error")),
  ])
    await assert.rejects(downloadBudgetPdf(session, id, () => Promise.resolve(file)));
  await assert.rejects(downloadBudgetPdf(session, "../private", () => Promise.resolve(response())));
  await assert.rejects(
    downloadBudgetPdf(
      session,
      id,
      () =>
        new Promise(() => {
          /* stalled headers */
        }),
      5,
    ),
  );
});

void test("PDF native sharing passes the correct format and always disposes its temporary private file", async () => {
  for (const scenario of ["success", "failure", "cancelled"]) {
    let current = true;
    const calls = { share: 0, dispose: 0 };
    const device: BudgetExportDevice = {
      available: () => Promise.resolve(true),
      create: (body, fileName) => {
        assert.deepEqual(body, bytes);
        assert.equal(fileName, budgetPdfFileName(id));
        if (scenario === "cancelled") current = false;
        return Promise.resolve({
          uri: "file://private/budget.pdf",
          dispose: () => {
            calls.dispose++;
            return Promise.resolve();
          },
        });
      },
      share: (_uri, format) => {
        assert.equal(format, "pdf");
        calls.share++;
        return scenario === "failure"
          ? Promise.reject(new Error("sharing failed"))
          : Promise.resolve();
      },
    };
    const task = shareBudgetPdf(
      session,
      id,
      device,
      () => current,
      () => Promise.resolve(response()),
    );
    if (scenario === "failure") await assert.rejects(task);
    else await task;
    assert.equal(calls.dispose, 1);
    assert.equal(calls.share, scenario === "cancelled" ? 0 : 1);
  }
});

void test("PDF and CSV use the same double-press guard, with distinct native MIME and UTI", async () => {
  const component = await readFile(
    new URL("../src/components/BudgetExport.tsx", import.meta.url),
    "utf8",
  );
  const device = await readFile(
    new URL("../src/services/budget-export-device.ts", import.meta.url),
    "utf8",
  );
  assert.ok(component.includes('download("pdf")'));
  assert.ok(component.includes("Exporter en PDF"));
  assert.ok(component.includes("if (busy.current) return"));
  assert.ok(device.includes('"application/pdf" : "text/csv"'));
  assert.ok(device.includes('"com.adobe.pdf"'));
});
