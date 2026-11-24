import assert from "node:assert/strict";
import test from "node:test";
import { createRequestCreationJournal } from "../src/services/request-creation-journal";

const command = {
  amount: "5000",
  recipientHandle: "mamadou",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "sandbox",
  expiresAt: "2030-05-01T00:00:00.000Z",
  idempotencyKey: "original-key",
};

function storage() {
  const records = new Map<string, string>();
  return {
    read: (key: string) => Promise.resolve(records.get(key) ?? null),
    write: (key: string, value: string) => Promise.resolve(void records.set(key, value)),
    remove: (key: string) => Promise.resolve(void records.delete(key)),
  };
}

void test("read-only reconciliation retains unknown requests and clears only a known result", async () => {
  const journal = createRequestCreationJournal(storage());
  await assert.rejects(
    journal.run(
      "scope",
      command,
      () => Promise.reject(new Error("lost")),
      () => false,
    ),
  );
  assert.equal(await journal.reconcile("scope", () => Promise.resolve(null)), null);
  assert.deepEqual(await journal.load("scope"), command);
  assert.equal(
    await journal.reconcile("scope", (original) => {
      assert.deepEqual(original, command);
      return Promise.resolve("existing-reference");
    }),
    "existing-reference",
  );
  assert.equal(await journal.load("scope"), null);
});

void test("persists the exact command before sending and recovers it after restart", async () => {
  const disk = storage();
  const first = createRequestCreationJournal(disk);
  await assert.rejects(
    first.run(
      "scope-a",
      command,
      async () => {
        assert.deepEqual(await first.load("scope-a"), command);
        throw new Error("response lost");
      },
      () => false,
    ),
    /response lost/,
  );
  const restarted = createRequestCreationJournal(disk);
  const restored = await restarted.load("scope-a");
  assert.deepEqual(restored, command);
  assert.ok(restored);
  assert.equal(await restarted.load("scope-b"), null);
  await assert.rejects(
    restarted.run(
      "scope-a",
      { ...command, amount: "6000" },
      () => assert.fail(),
      () => false,
    ),
    /d’origine/,
  );
  assert.equal(
    await restarted.run(
      "scope-a",
      restored,
      (original, resumed) => {
        assert.deepEqual(original, command);
        assert.equal(resumed, true);
        return Promise.resolve("existing-reference");
      },
      () => false,
    ),
    "existing-reference",
  );
  assert.equal(await restarted.load("scope-a"), null);
});

void test("blocks concurrent sends and refuses a corrupted record without overwriting it", async () => {
  const disk = storage();
  const journal = createRequestCreationJournal(disk);
  const first = journal.run(
    "scope",
    command,
    () => Promise.resolve("reference"),
    () => false,
  );
  await assert.rejects(
    journal.run(
      "scope",
      command,
      () => assert.fail(),
      () => false,
    ),
    /déjà/,
  );
  assert.equal(await first, "reference");
  await disk.write("scope", '{"version":1,"command":{}}');
  await assert.rejects(
    journal.run(
      "scope",
      command,
      () => assert.fail(),
      () => false,
    ),
    /restaurée/,
  );
  assert.equal(await disk.read("scope"), '{"version":1,"command":{}}');
});

void test("does not send if persistence fails; removes only an initially rejected command", async () => {
  const disk = storage();
  const broken = createRequestCreationJournal({
    ...disk,
    write: () => Promise.reject(new Error("storage unavailable")),
  });
  await assert.rejects(
    broken.run(
      "scope",
      command,
      () => assert.fail(),
      () => false,
    ),
    /storage unavailable/,
  );
  const journal = createRequestCreationJournal(disk);
  const reject = () => Promise.reject(new Error("refused"));
  await assert.rejects(
    journal.run("scope", command, reject, () => true),
    /refused/,
  );
  assert.equal(await journal.load("scope"), null);
  await assert.rejects(
    journal.run("scope", command, reject, () => false),
    /refused/,
  );
  await assert.rejects(
    journal.run("scope", command, reject, () => true),
    /refused/,
  );
  assert.deepEqual(await journal.load("scope"), command);
});
