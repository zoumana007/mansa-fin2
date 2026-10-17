import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

void test("every central Ledger balance aggregation requests both whole amounts and fractional atoms", async () => {
  const files = [
    "agent/agent.service.ts",
    "ledger/ledger.service.ts",
    "payment/payment.service.ts",
    "savings/savings.service.ts",
    "transfer/transfer.service.ts",
    "wallet/wallet.service.ts",
    "tontine/tontine.service.ts",
    "tontine/tontine-payout.service.ts",
    "tontine/tontine-round-replan.service.ts",
  ];
  let calls = 0;
  for (const file of files) {
    const source = ts.createSourceFile(
      file,
      await readFile(new URL(`../src/${file}`, import.meta.url), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const visit = (node: ts.Node): void => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        ["groupBy", "aggregate"].includes(node.expression.name.text) &&
        ts.isPropertyAccessExpression(node.expression.expression) &&
        node.expression.expression.name.text === "ledgerEntry"
      ) {
        calls++;
        const input = node.arguments[0];
        assert.ok(
          input && ts.isObjectLiteralExpression(input),
          `Missing aggregation input: ${file}`,
        );
        const sum = input.properties.find(
          (property) =>
            ts.isPropertyAssignment(property) && property.name.getText(source) === "_sum",
        );
        assert.ok(sum && ts.isPropertyAssignment(sum), `Missing balance sum: ${file}`);
        const initializer = sum.initializer;
        if (ts.isIdentifier(initializer)) assert.equal(initializer.text, "ledgerBalanceSum", file);
        else {
          assert.ok(ts.isObjectLiteralExpression(initializer), file);
          for (const field of ["amount", "fractionalAtoms"]) {
            let found = false;
            ts.forEachChild(initializer, (candidate: ts.Node) => {
              if (ts.isPropertyAssignment(candidate) && candidate.name.getText(source) === field) {
                found = true;
                assert.equal(candidate.initializer.kind, ts.SyntaxKind.TrueKeyword, file);
              }
            });
            assert.ok(found, `Missing ${field}: ${file}`);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.ok(calls >= 16, "The financial consumer inventory must not silently shrink");
});
