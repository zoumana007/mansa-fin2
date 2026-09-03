/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("support migration creates scoped tickets, messages and immutable audit", async () => {
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20260903050000_add_support_ticket_foundation/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  for (const table of ["support_tickets", "support_messages", "support_audit"])
    assert.match(migration, new RegExp(`CREATE TABLE "${table}"`));
  assert.match(migration, /support_tickets_requester_user_id_fkey/);
  assert.match(migration, /support_audit_immutable/);
});

test("self-service support scopes reads and concurrent replies to the requester", async () => {
  const service = await readFile(
    new URL("../src/support/support.service.ts", import.meta.url),
    "utf8",
  );
  assert.match(service, /where: \{ id: ticketId, requesterUserId: userId \}/);
  assert.match(service, /requesterUserId: userId,\s*version: input\.expectedVersion/);
  assert.match(service, /status: \{ not: "CLOSED" \}/);
  assert.match(service, /ownerUserId: userId, type: "MAIN"/);
  assert.match(service, /countryCode: wallet\.countryCode/);
  assert.match(service, /environment: wallet\.environment/);
  assert.doesNotMatch(service, /ledgerEntry|ledgerTransaction|wallet\.update/);
});

test("support scope is server-derived rather than accepted from the client", async () => {
  const dto = await readFile(new URL("../src/support/dto/support.dto.ts", import.meta.url), "utf8");
  assert.doesNotMatch(dto, /countryCode!:/);
  assert.doesNotMatch(dto, /environment!:/);
});
