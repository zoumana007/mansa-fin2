import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { PDFDocument } from "pdf-lib";
import { budgetPdfAmount, BUDGET_PDF_TEMPLATE, renderBudgetPdf } from "../src/budget/budget-pdf.js";
import { renderBudgetCsv, type BudgetExportSnapshot } from "../src/budget/budget-csv.js";

export function budgetPdfFixture(count = 4): BudgetExportSnapshot {
  const items = Array.from({ length: count }, (_, i) => ({
    transactionId: `44444444-4444-4444-8444-${String(i).padStart(12, "0")}`,
    effectiveAt: `2027-01-${String(10 + (i % 20)).padStart(2, "0")}T12:34:56.789Z`,
    description:
      i % 2 === 0
        ? "Courses à l’épicerie - dépense affectée au budget"
        : "Transport et déplacements",
    atoms: "225005000",
  }));
  return {
    budgetId: "33333333-3333-4333-8333-333333333333",
    title: "Vie quotidienne - exemple fictif",
    currencyCode: "XOF",
    scope: "CATEGORY",
    periodStart: "2027-01-01T00:00:00.000Z",
    periodEnd: "2027-01-31T23:59:59.999Z",
    calculatedAt: "2027-02-01T09:15:00.000Z",
    limitAmount: "150000",
    spentAtoms: items.reduce((sum, item) => sum + BigInt(item.atoms), 0n).toString(),
    items,
  };
}

void test("budget PDF is private, deterministic, branded and paginated without changing CSV bytes", async () => {
  for (const count of [0, 4, 45]) {
    const snapshot = budgetPdfFixture(count),
      csv = renderBudgetCsv(snapshot);
    const bytes = await renderBudgetPdf(snapshot);
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    assert.equal(pdf.getProducer(), `Mansa ${BUDGET_PDF_TEMPLATE}`);
    assert.ok(pdf.getSubject()?.includes("pas un relevé bancaire"));
    assert.ok(pdf.getPageCount() >= (count === 45 ? 4 : 2));
    assert.equal(pdf.getPage(0).getWidth(), 595.28);
    assert.deepEqual(await renderBudgetPdf(structuredClone(snapshot)), bytes);
    assert.deepEqual(renderBudgetCsv(snapshot), csv);
  }
});

void test("PDF amounts remain exact in major currency units, including fractions and extreme values", () => {
  assert.equal(budgetPdfAmount("1005000", "XOF"), "100,5");
  assert.equal(budgetPdfAmount("1005000", "EUR"), "1,005");
  assert.equal(budgetPdfAmount("-1", "EUR"), "-0,000001");
  assert.equal(budgetPdfAmount("90071992547409930001", "XOF"), "9 007 199 254 740 993,0001");
});

void test("PDF refuses inconsistent totals or unsupported text instead of losing evidence", async () => {
  const snapshot = budgetPdfFixture();
  await assert.rejects(renderBudgetPdf({ ...snapshot, spentAtoms: "1" }), /reconcile/);
  for (const title of ["Budget 🧾", "Budget\u202E trompeur"])
    await assert.rejects(renderBudgetPdf({ ...snapshot, title }), /police/);
  const long = budgetPdfFixture(4);
  long.title = "Grand budget à long intitulé ".repeat(4).slice(0, 120);
  long.limitAmount = "9223372036854775807";
  long.items = long.items.map((item) => ({
    ...item,
    description: "Dépense détaillée\n".repeat(25),
    atoms: "900719925474099300010000",
  }));
  long.spentAtoms = long.items.reduce((sum, item) => sum + BigInt(item.atoms), 0n).toString();
  const bytes = await renderBudgetPdf(long);
  assert.ok((await PDFDocument.load(bytes)).getPageCount() > 1);
  if (process.env.BUDGET_PDF_SAMPLE_EDGE_PATH)
    await writeFile(process.env.BUDGET_PDF_SAMPLE_EDGE_PATH, bytes);
});

// Opt-in generated review artifact; never writes during normal CI/tests.
if (process.env.BUDGET_PDF_SAMPLE_PATH) {
  const path = process.env.BUDGET_PDF_SAMPLE_PATH;
  const bytes = await renderBudgetPdf(budgetPdfFixture());
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes, { flag: "wx" });
}
