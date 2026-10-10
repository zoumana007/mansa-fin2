import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("static compliance queue precedes the overlapping member route", () => {
  const source = readFileSync(
    new URL("../src/tontine/tontine.controller.ts", import.meta.url),
    "utf8",
  );
  assert.ok(
    source.indexOf('@Get("review/member-incidents")') <
      source.indexOf('@Get(":publicReference/member-incidents")'),
  );
  const route = source.slice(
    source.indexOf('@Get("review/member-incidents")'),
    source.indexOf("reviewIncidentQueue("),
  );
  assert.match(route, /RequireMfa/);
  assert.match(route, /RequirePermissions\(TONTINE_PERMISSIONS.complianceReview\)/);
  assert.match(route, /private, no-store/);
});

void test("incident queue is bounded, environment scoped and excludes private evidence", async () => {
  let query: unknown;
  const records = Array.from({ length: 51 }, (_, index) => ({
    publicReference: `tni_${String(index).padStart(32, "0")}`,
  }));
  const service = new TontineService(
    {
      tontineMemberIncident: {
        findMany: (input: unknown) => {
          query = input;
          return Promise.resolve(records);
        },
      },
    } as never,
    {} as never,
    {} as never,
  );
  const result = await service.listMemberIncidentsForReview({
    environment: "development",
    countryCode: "ML",
  });
  assert.equal(result.items.length, 50);
  assert.equal(result.nextCursor, records[49]?.publicReference);
  const serialized = JSON.stringify(query);
  assert.match(serialized, /development/);
  assert.match(serialized, /UNDER_REVIEW/);
  assert.match(serialized, /"take":51/);
  assert.doesNotMatch(serialized, /storageKey|policySnapshot|reason|userId/);
});
void test("incident queue rejects malformed filters and out-of-scope cursors", async () => {
  const service = new TontineService(
    { tontineMemberIncident: { findFirst: () => Promise.resolve(null) } } as never,
    {} as never,
    {} as never,
  );
  await assert.rejects(service.listMemberIncidentsForReview({ environment: "" }), /filter/);
  await assert.rejects(
    service.listMemberIncidentsForReview({ environment: "development", countryCode: "ml" }),
    /filter/,
  );
  await assert.rejects(
    service.listMemberIncidentsForReview({
      environment: "development",
      cursor: `tni_${"a".repeat(32)}`,
    }),
    /cursor/,
  );
});
void test("review detail fails closed for an unknown scoped incident", async () => {
  const service = new TontineService(
    { tontineMemberIncident: { findFirst: () => Promise.resolve(null) } } as never,
    {} as never,
    {} as never,
  );
  await assert.rejects(service.memberIncidentForReview("group", "incident"), /unavailable/);
});
