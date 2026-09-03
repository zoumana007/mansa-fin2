import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const serviceUrl = new URL("../src/merchant/merchant-order.service.ts", import.meta.url);
const dtoUrl = new URL("../src/merchant/dto/order.dto.ts", import.meta.url);

void test("completed merchant orders follow a controlled return lifecycle", async () => {
  const source = await readFile(serviceUrl, "utf8");
  for (const transition of [
    'COMPLETED: ["RETURN_REQUESTED", "CLOSED"]',
    'RETURN_REQUESTED: ["PARTIALLY_RETURNED", "RETURNED"]',
    'PARTIALLY_RETURNED: ["RETURNED", "CLOSED"]',
    'RETURNED: ["CLOSED"]',
  ])
    assert.ok(source.includes(transition));
  assert.match(source, /RETURN_REQUESTED: "RETURNING"/);
  assert.match(source, /PARTIALLY_RETURNED: "RETURNING"/);
  assert.match(source, /RETURNED: "RETURNED"/);
});

void test("return workflow remains separate from financial refund authority", async () => {
  const source = await readFile(serviceUrl, "utf8");
  const dto = await readFile(dtoUrl, "utf8");
  for (const status of ["RETURN_REQUESTED", "PARTIALLY_RETURNED", "RETURNED", "CLOSED"])
    assert.match(dto, new RegExp(`"${status}"`));
  assert.doesNotMatch(source, /paymentStatus:\s*"(?:PARTIALLY_REFUNDED|REFUNDED)"/);
  assert.doesNotMatch(source, /(?:database|prisma)\.(?:payment|ledgerEntry)/);
});
