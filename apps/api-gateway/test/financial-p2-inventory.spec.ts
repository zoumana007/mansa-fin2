import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const routes = [
  ["transfer/transfer.controller.ts", "v1/transfers", "mansa"],
  ["payment/payment.controller.ts", "v1/payments", "internal"],
  ["payment/payment.controller.ts", "v1/payments", "qr"],
  ["transfer/transfer.controller.ts", "v1/transfers", "payment-requests/:publicReference/accept"],
  ["tontine/tontine.controller.ts", "v1/tontines", "contributions/:contributionReference/initiate"],
  ["tontine/tontine.controller.ts", "v1/tontines", "contributions/:contributionReference/settle"],
  ["savings/savings.controller.ts", "v1/savings", ":vaultId/fund"],
  ["savings/savings.controller.ts", "v1/savings", ":vaultId/withdraw"],
  ["agent/agent.controller.ts", "v1", "agent/deposits"],
  ["agent/agent.controller.ts", "v1", "agent/withdrawals"],
  [
    "transfer/transfer.controller.ts",
    "v1/transfers",
    "expense-shares/:publicReference/send/:participantId",
  ],
] as const;

void test("P2 inventory identifies all eleven requested operations using existing controllers", async () => {
  const inventory = await readFile(
    new URL("../../../docs/security/financial-p2-inventory.md", import.meta.url),
    "utf8",
  );
  for (const [file, prefix, suffix] of routes) {
    const source = await readFile(new URL(`../src/${file}`, import.meta.url), "utf8");
    assert.ok(source.includes(`@Controller("${prefix}")`), file);
    assert.ok(source.includes(`@Post("${suffix}")`), file);
    assert.ok(inventory.includes(`POST /${prefix}/${suffix}`), suffix);
  }
});

void test("Prisma schema introduces no floating point scalar fields", async () => {
  const schema = await readFile(
    new URL("../../../database/prisma/schema.prisma", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(schema, /^\s*\w+\s+Float(?:\?|\[\])?(?=\s|$)/m);
});
