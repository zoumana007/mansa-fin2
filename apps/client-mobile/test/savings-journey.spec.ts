import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import {
  createSavingsJourney,
  savingsFutureDate,
  savingsRuleSchedule,
} from "../src/utils/savings-journey";
import {
  parseSavingsParticipants,
  parseSavingsRules,
  parseSavingsVaults,
  confirmedSavingsMovement,
} from "../src/api/savings-contract";
import {
  createClientSavingsRule,
  createClientSavingsVault,
  fundClientSavingsVault,
  listClientSavingsRules,
  listClientSavingsVaultParticipants,
  listClientSavingsVaults,
} from "../src/api/savings";

void test("vault overview hides balances and progress, while explicit approvals still show the amount", () => {
  const screen = readFileSync(
    new URL("../src/screens/SavingsVaultsScreen.tsx", import.meta.url),
    "utf8",
  );
  const detail = readFileSync(
    new URL("../src/components/SavingsVaultDetailsSheet.tsx", import.meta.url),
    "utf8",
  );
  assert.match(screen, /\[balanceVisible, setBalanceVisible\] = useState\(false\)/);
  assert.match(screen, /balanceVisible=\{balanceVisible\}/);
  assert.match(
    screen,
    /!balanceVisible \|\| vault\.targetAmount === null \? null : \([\s\S]*styles\.progressTrack/,
  );
  assert.match(detail, /balanceVisible\s*\? formatMinorAmount\(withdrawal\.amount/);
  assert.match(detail, /formatMinorAmount\(review\.request\.amount, vault\.wallet\.currencyCode\)/);
});

const now = Date.parse("2026-10-25T12:00:00.000Z");
const session = { apiBaseUrl: "https://api.test", accessToken: "private", payerWalletId: "wallet" };
const reply =
  (value: unknown, status = 200): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(value), { status }));
const vault = {
  id: "vault",
  walletId: "vault-wallet",
  title: "Voyage",
  category: "voyage",
  imageUrl: null,
  targetAmount: "9223372036854775807",
  targetDate: "2027-06-01T12:00:00.000Z",
  balance: "100",
  status: "ACTIVE",
  visibility: "PRIVATE",
  withdrawalPolicy: "FREE",
  wallet: { id: "vault-wallet", currencyCode: "XOF", countryCode: "ML", environment: "SANDBOX" },
};
void test("a fresh savings read returns the created goal and exact ledger balance", async () => {
  const created = { ...vault, balance: "9007199254740993" };
  let saved: typeof created | undefined;
  const fetcher: typeof fetch = (_url, init) => {
    if (init?.method === "POST") {
      assert.equal(typeof init.body, "string");
      assert.partialDeepStrictEqual(JSON.parse(init.body as string), {
        targetAmount: created.targetAmount,
      });
      saved = created;
      return reply(saved)(_url);
    }
    return reply(saved === undefined ? [] : [saved])(_url);
  };
  await createClientSavingsVault(
    session,
    {
      sourceWalletId: session.payerWalletId,
      title: created.title,
      category: created.category,
      targetAmount: created.targetAmount,
      targetDate: created.targetDate,
      idempotencyKey: "create-test-goal",
    },
    fetcher,
  );
  const [reloaded] = await listClientSavingsVaults({ ...session }, fetcher);
  assert.partialDeepStrictEqual(reloaded, {
    balance: created.balance,
    targetAmount: created.targetAmount,
    targetDate: created.targetDate,
  });
});
const rule = {
  id: "rule",
  amount: "100",
  frequency: "MONTHLY",
  intervalDays: null,
  nextExecutionAt: "2027-01-01T12:00:00.000Z",
  status: "ACTIVE",
};
const participant = {
  id: "participant",
  userId: "member",
  role: "CONTRIBUTOR",
  status: "ACTIVE",
  createdAt: "2026-10-01T12:00:00.000Z",
};

void test("savings supports optional target dates and the three existing server schedule frequencies", () => {
  assert.equal(savingsFutureDate("", now), undefined);
  assert.equal(savingsFutureDate("2027-01-01T14:00:00+02:00", now), "2027-01-01T12:00:00.000Z");
  for (const frequency of ["WEEKLY", "MONTHLY"] as const)
    assert.deepEqual(savingsRuleSchedule(frequency, rule.nextExecutionAt, "ignored", now), {
      frequency,
      firstExecutionAt: rule.nextExecutionAt,
    });
  assert.deepEqual(savingsRuleSchedule("CUSTOM_DAYS", rule.nextExecutionAt, "14", now), {
    frequency: "CUSTOM_DAYS",
    firstExecutionAt: rule.nextExecutionAt,
    intervalDays: "14",
  });
  for (const value of ["invalid", "2020-01-01", "2026-10-25T12:00:00Z"])
    assert.throws(() => savingsFutureDate(value, now));
  for (const interval of ["", "0", "-1", "1.5", "1e2", "9007199254740992"])
    assert.throws(() => savingsRuleSchedule("CUSTOM_DAYS", rule.nextExecutionAt, interval, now));
  assert.throws(() => savingsRuleSchedule("WEEKLY", "", "", now));
});

void test("unconfirmed savings intents retain keys until confirmation and do not cross operations/accounts", () => {
  let next = 0;
  const journey = createSavingsJourney(() => String(++next));
  const input = { walletId: "wallet", amount: "100" };
  const key = journey.key("vault:fund", input);
  assert.equal(journey.key("vault:fund", { ...input }), key);
  assert.notEqual(journey.key("vault:withdraw", input), key);
  assert.notEqual(journey.key("vault:fund", { ...input, amount: "101" }), key);
  assert.equal(journey.key("vault:fund", input), key);
  journey.confirmed("vault:fund", input);
  assert.notEqual(journey.key("vault:fund", input), key);
  const other = createSavingsJourney(() => String(++next));
  assert.notEqual(other.key("vault:fund", input), key);
});

void test("same-frame savings actions cannot run together and errors release the gate", async () => {
  const journey = createSavingsJourney(() => "key");
  let finish!: () => void;
  const waiting = new Promise<void>((resolve) => {
    finish = resolve;
  });
  let calls = 0;
  const first = journey.run(() => {
    calls++;
    return waiting;
  });
  await assert.rejects(
    journey.run(() => {
      calls++;
      return Promise.resolve();
    }),
    /déjà en cours/,
  );
  assert.equal(calls, 1);
  finish();
  await first;
  assert.equal(journey.isBusy(), false);
  await assert.rejects(journey.run(() => Promise.reject(Error("failed"))));
  assert.equal(await journey.run(() => Promise.resolve("retry")), "retry");
});

void test("savings reads project exact money and safe metadata before rendering", async () => {
  assert.deepEqual(
    await listClientSavingsVaults(
      session,
      reply([{ ...vault, requestHash: "private", sourceSnapshot: { private: true } }]),
    ),
    [vault],
  );
  assert.deepEqual(
    await listClientSavingsRules(
      session,
      vault.id,
      reply([{ ...rule, idempotencyKey: "private" }]),
    ),
    [rule],
  );
  assert.deepEqual(
    await listClientSavingsVaultParticipants(session, vault.id, reply([participant])),
    [participant],
  );
  for (const patch of [
    { balance: "1e9" },
    { targetDate: "invalid" },
    { balance: {} },
    { wallet: null },
    { status: "UNKNOWN" },
  ])
    assert.throws(() => parseSavingsVaults([{ ...vault, ...patch }]));
  assert.throws(() => parseSavingsVaults([vault, vault]));
  assert.throws(() => parseSavingsRules([{ ...rule, nextExecutionAt: "invalid" }]));
  assert.throws(() => parseSavingsRules([{ ...rule, frequency: "CUSTOM_DAYS", intervalDays: 0 }]));
  assert.throws(() => parseSavingsParticipants([{ ...participant, userId: {} }]));
});

void test("a malformed or unposted response can never confirm a money movement", async () => {
  for (const value of [
    null,
    [],
    {},
    { id: "tx", status: "PENDING" },
    { id: "tx", status: "FAILED" },
  ]) {
    assert.throws(() => confirmedSavingsMovement(value));
    await assert.rejects(
      fundClientSavingsVault(
        session,
        vault.id,
        { walletId: "wallet", amount: "100", idempotencyKey: "stable-key" },
        reply(value),
      ),
    );
  }
  assert.deepEqual(confirmedSavingsMovement({ id: "tx", status: "POSTED" }), {
    id: "tx",
    status: "POSTED",
  });
});

void test("rule requests preserve selected frequency, exact amount, first date and replay key", async () => {
  const body = {
    sourceWalletId: "wallet",
    amount: "9223372036854775807",
    ...savingsRuleSchedule("CUSTOM_DAYS", rule.nextExecutionAt, "14", now),
    idempotencyKey: "stable-key",
  };
  await createClientSavingsRule(session, vault.id, body, (url, init) => {
    assert.equal(url, "https://api.test/v1/savings/vault/rules");
    if (typeof init?.body !== "string") throw Error("JSON request body missing");
    assert.deepEqual(JSON.parse(init.body), body);
    assert.equal(init.redirect, "error");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer private");
    return reply(rule)(url, init);
  });
});

void test("savings transport hides raw backend/native errors and refuses unsafe API origins", async () => {
  for (const status of [400, 401, 403, 404, 409, 500]) {
    await assert.rejects(
      listClientSavingsVaults(session, reply({ message: "secret stack or token" }, status)),
      (error: Error) => !error.message.includes("secret"),
    );
  }
  await assert.rejects(
    listClientSavingsVaults(session, () => Promise.reject(Error("private native stack"))),
    /non confirmé/,
  );
  let calls = 0;
  await assert.rejects(
    listClientSavingsVaults({ ...session, apiBaseUrl: "https://user:password@api.test" }, () => {
      calls++;
      return reply([])("https://api.test");
    }),
  );
  assert.equal(calls, 0);
});

void test("savings UI wires real detail sheets, pause/resume, dates and existing API actions", () => {
  const screen = readFileSync(
    new URL("../src/screens/SavingsVaultsScreen.tsx", import.meta.url),
    "utf8",
  );
  const sheet = readFileSync(
    new URL("../src/components/SavingsVaultDetailsSheet.tsx", import.meta.url),
    "utf8",
  );
  for (const text of [
    "savingsFutureDate(targetDate)",
    "savingsRuleSchedule(",
    "Reprendre le coffre",
    'setVaultStatus(vault, "ACTIVE")',
    "journey.isBusy()",
    "createPrivateSavingsCommand(session)",
    "flow.submit(command)",
    "restoreCommand()",
    "<SavingsVaultDetailsSheet",
    "requests.invalidate()",
  ])
    assert.ok(screen.includes(text), text);
  assert.ok(sheet.includes("listClientSavingsRules(session, vault.id)"));
  assert.ok(sheet.includes("listClientSavingsVaultParticipants(session, vault.id)"));
  assert.ok(sheet.includes("requests.invalidate()"));
  assert.ok(sheet.includes("Réessayer"));
  assert.ok(!screen.includes("Math.random()"));
});
