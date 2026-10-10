import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { TontineService } from "../src/tontine/tontine.service.js";
void test("dispute review scopes both references and projects no identity or storage secrets", async () => {
  let query: unknown;
  const record = { publicReference: "dispute", status: "OPEN" };
  const service = new TontineService(
    {
      tontineDispute: {
        findFirst: (input: unknown) => {
          query = input;
          return Promise.resolve(record);
        },
      },
    } as never,
    {} as never,
    {} as never,
  );
  assert.deepEqual(await service.disputeForReview("group", "dispute"), record);
  assert.deepEqual(query, {
    where: { publicReference: "dispute", tontine: { publicReference: "group" } },
    select: {
      publicReference: true,
      type: true,
      status: true,
      subjectReference: true,
      reason: true,
      openedAt: true,
      resolvedAt: true,
    },
  });
});
void test("unknown review detail fails closed and route requires MFA and dispute permission", async () => {
  const service = new TontineService(
    { tontineDispute: { findFirst: () => Promise.resolve(null) } } as never,
    {} as never,
    {} as never,
  );
  await assert.rejects(service.disputeForReview("group", "missing"), /unavailable/);
  const source = readFileSync(
    new URL("../src/tontine/tontine.controller.ts", import.meta.url),
    "utf8",
  );
  const route = source.slice(
    source.indexOf('@Get(":publicReference/disputes/:disputeReference/review")'),
    source.indexOf("disputeForReview(@Param"),
  );
  assert.match(route, /RequireMfa/);
  assert.match(route, /RequirePermissions\(TONTINE_PERMISSIONS.disputeResolve\)/);
  assert.match(route, /private, no-store/);
});
