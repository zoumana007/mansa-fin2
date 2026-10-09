import assert from "node:assert/strict";
import test from "node:test";
import { TontineService, type CreateTontineDraftInput } from "../src/tontine/tontine.service.js";
const input: CreateTontineDraftInput = {
  name: "Solidarité",
  type: "ROTATING_STANDARD",
  countryCode: "ML",
  currencyCode: "XOF",
  contributionAmount: "10000",
  frequency: "MONTHLY",
  memberTargetCount: 10,
  minMemberCount: 2,
  maxMemberCount: 12,
  startDate: "2030-01-01T09:00:00Z",
  contributionDueTime: "09:00",
  gracePeriodMinutes: 60,
  rotationMethod: "FIXED_ORDER",
  termsVersion: "group-rules-v1",
  environment: "sandbox",
  idempotencyKey: "stable-creation-key",
};
function fixture(race = false) {
  const records = new Map<
    string,
    {
      publicReference: string;
      creatorUserId: string;
      status: string;
      createdAt: Date;
      auditEntries: { details: unknown }[];
    }
  >();
  let writes = 0,
    reads = 0;
  const database = {
    tontine: {
      findFirst: (query: { where: { publicReference: string; creatorUserId: string } }) => {
        reads += 1;
        const record = records.get(query.where.publicReference);
        return Promise.resolve(
          race && reads <= 2
            ? null
            : record?.creatorUserId === query.where.creatorUserId
              ? record
              : null,
        );
      },
      create: (query: {
        data: {
          publicReference: string;
          creatorUserId: string;
          auditEntries: { create: { details: unknown } };
        };
      }) => {
        if (records.has(query.data.publicReference))
          return Promise.reject(Object.assign(new Error("Duplicate reference"), { code: "P2002" }));
        writes += 1;
        const record = {
          publicReference: query.data.publicReference,
          creatorUserId: query.data.creatorUserId,
          status: "DRAFT",
          createdAt: new Date(),
          auditEntries: [{ details: query.data.auditEntries.create.details }],
        };
        records.set(record.publicReference, record);
        return Promise.resolve({
          publicReference: record.publicReference,
          status: record.status,
          createdAt: record.createdAt,
        });
      },
    },
  };
  const prisma = {
    $transaction: (operation: (client: typeof database) => Promise<unknown>) => operation(database),
  };
  return {
    service: new TontineService(prisma as never, {} as never, {} as never),
    records,
    writes: () => writes,
  };
}
void test("same creator and rules replay one persisted draft and one creation audit", async () => {
  const { service, writes, records } = fixture();
  const first = await service.createDraft(input, "creator");
  const second = await service.createDraft({ ...input, name: " Solidarité " }, "creator");
  assert.deepEqual(second, first);
  assert.equal(writes(), 1);
  assert.equal(records.size, 1);
  assert.equal(
    JSON.stringify([...records.values()]).includes(input.idempotencyKey ?? "missing-key"),
    false,
  );
});
void test("a reused key cannot silently change rules or access another creator's draft", async () => {
  const { service, writes } = fixture();
  const first = await service.createDraft(input, "creator");
  await assert.rejects(
    service.createDraft({ ...input, contributionAmount: "20000" }, "creator"),
    /different rules/,
  );
  const other = await service.createDraft(input, "another-creator");
  assert.notEqual(other.publicReference, first.publicReference);
  assert.equal(writes(), 2);
});
void test("concurrent unique-reference conflict is reconciled without duplicate creation", async () => {
  const { service, writes } = fixture(true);
  const results = await Promise.all([
    service.createDraft(input, "creator"),
    service.createDraft(input, "creator"),
  ]);
  assert.deepEqual(results[0], results[1]);
  assert.equal(writes(), 1);
});
void test("a lost creation response remains replayable after its start date", async (context) => {
  const { service, writes } = fixture();
  const first = await service.createDraft(input, "creator");
  context.mock.timers.enable({ apis: ["Date"], now: new Date("2031-01-01T00:00:00Z") });
  try {
    assert.deepEqual(await service.createDraft(input, "creator"), first);
    assert.equal(writes(), 1);
  } finally {
    context.mock.timers.reset();
  }
});
void test("invalid creation keys fail before any write", async () => {
  const { service, writes } = fixture();
  for (const key of ["short", "spaces not allowed", "x".repeat(151)])
    await assert.rejects(
      service.createDraft({ ...input, idempotencyKey: key }, "creator"),
      /creation key is invalid/,
    );
  assert.equal(writes(), 0);
});

void test("blank names, invalid member counts and PostgreSQL amount overflow fail before persistence", async () => {
  const { service, writes } = fixture();
  for (const change of [
    { name: "  " },
    { contributionAmount: "0" },
    { contributionAmount: "-1" },
    { contributionAmount: "9223372036854775808" },
    { minMemberCount: 1 },
    { memberTargetCount: 2.5 },
    { maxMemberCount: 10_001 },
  ])
    await assert.rejects(service.createDraft({ ...input, ...change }, "creator"));
  assert.equal(writes(), 0);
});
