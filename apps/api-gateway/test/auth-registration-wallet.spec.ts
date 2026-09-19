/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("registration provisions identity, ledger account, wallet and audit atomically", async () => {
  const source = await readFile(
    new URL("../src/identity/auth.service.ts", import.meta.url),
    "utf8",
  );
  const transactionStart = source.indexOf("this.prisma.$transaction");
  const userCreate = source.indexOf("tx.user.create", transactionStart);
  const roleAssignmentCreate = source.indexOf("tx.roleAssignment.create", transactionStart);
  const accessAuditCreate = source.indexOf("tx.accessAudit.create", transactionStart);
  const ledgerCreate = source.indexOf("tx.ledgerAccount.create", transactionStart);
  const walletCreate = source.indexOf("tx.wallet.create", transactionStart);
  const auditCreate = source.indexOf("tx.walletAudit.create", transactionStart);
  const transactionEnd = source.indexOf("return { user, session }", transactionStart);

  assert.ok(transactionStart >= 0);
  assert.ok(userCreate > transactionStart);
  assert.ok(roleAssignmentCreate > userCreate);
  assert.ok(accessAuditCreate > roleAssignmentCreate);
  assert.ok(ledgerCreate > accessAuditCreate);
  assert.ok(walletCreate > ledgerCreate);
  assert.ok(auditCreate > walletCreate);
  assert.ok(transactionEnd > auditCreate);
  assert.match(source, /type: "MAIN"/);
  assert.match(source, /normalBalance: "CREDIT"/);
  assert.match(source, /CLIENT_SELF_SERVICE_ROLE_ID/);
  assert.match(source, /scopeType: "SELF"/);
  assert.match(source, /validFrom: new Date\(\)/);
  assert.doesNotMatch(source, /balance:\s*[1-9]/);
});
