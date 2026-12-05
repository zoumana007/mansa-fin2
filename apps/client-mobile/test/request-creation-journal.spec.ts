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

void test("new commands replay unchanged without any device-derived expiry", async () => {
  const { expiresAt: legacyExpiry, ...serverDated } = command;
  assert.ok(Number.isFinite(Date.parse(legacyExpiry)));
  const journal = createRequestCreationJournal(storage());
  await assert.rejects(
    journal.run(
      "scope",
      serverDated,
      () => Promise.reject(new Error("lost")),
      () => false,
    ),
  );
  assert.deepEqual(await journal.load("scope"), serverDated);
  assert.deepEqual(
    await journal.reconcile("scope", (original) => {
      assert.equal("expiresAt" in original, false);
      return Promise.resolve("accepted");
    }),
    { result: "accepted", closed: true },
  );
});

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
  assert.deepEqual(
    await journal.reconcile("scope", (original) => {
      assert.deepEqual(original, command);
      return Promise.resolve("existing-reference");
    }),
    { result: "existing-reference", closed: true },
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
  assert.deepEqual(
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
    { result: "existing-reference", closed: true },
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
  assert.deepEqual(await first, { result: "reference", closed: true });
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

void test("server confirmation survives failed cleanup; exact local closure does not send again", async () => {
  const disk = storage();
  let blocked = true;
  const journal = createRequestCreationJournal({
    ...disk,
    remove: (key) => (blocked ? Promise.reject(new Error("storage locked")) : disk.remove(key)),
  });
  let sent = 0;
  assert.deepEqual(
    await journal.run(
      "scope",
      command,
      () => {
        sent++;
        return Promise.resolve("confirmed-reference");
      },
      () => false,
    ),
    { result: "confirmed-reference", closed: false },
  );
  assert.deepEqual(await journal.load("scope"), command);
  assert.deepEqual(await journal.reconcile("scope", () => Promise.resolve("confirmed-reference")), {
    result: "confirmed-reference",
    closed: false,
  });
  blocked = false;
  await assert.rejects(journal.close("scope", { ...command, amount: "6000" }), /ne correspond pas/);
  await journal.close("scope", command);
  assert.equal(await journal.load("scope"), null);
  assert.equal(sent, 1);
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
