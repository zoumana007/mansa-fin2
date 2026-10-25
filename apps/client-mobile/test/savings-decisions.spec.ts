import assert from "node:assert/strict";
import test from "node:test";
import {
  decideClientSavingsWithdrawal,
  listClientSavingsWithdrawalRequests,
  updateClientSavingsRuleStatus,
} from "../src/api/savings.js";
import { parseSavingsWithdrawals } from "../src/api/savings-contract.js";
const session = {
  accessToken: "test",
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet",
};
const request = {
  id: "request",
  requesterUserId: "member",
  amount: "9007199254740993",
  status: "PENDING",
  decisionReason: null,
  createdAt: "2026-01-01T12:00:00.000Z",
  decidedAt: null,
  executedAt: null,
};
function response(
  value: unknown,
  inspect?: (url: string, init?: RequestInit) => void,
): typeof fetch {
  return ((url: string, init?: RequestInit) => {
    inspect?.(url, init);
    return Promise.resolve(new Response(JSON.stringify(value)));
  }) as typeof fetch;
}
void test("withdrawal queue is private, bounded and projects exact money without private destinations", async () => {
  const rows = await listClientSavingsWithdrawalRequests(
    session,
    "vault",
    response(
      [{ ...request, destinationWalletId: "private", requestHash: "secret" }],
      (url, init) => {
        assert.equal(url, "https://api.mansa.test/v1/savings/vault/withdrawal-requests");
        assert.ok(init);
        assert.equal(init.redirect, "error");
        assert.equal(new Headers(init.headers).get("authorization"), "Bearer test");
      },
    ),
  );
  assert.equal(rows[0]?.amount, "9007199254740993");
  const first = rows[0];
  assert.ok(first);
  assert.equal("destinationWalletId" in first, false);
  assert.equal("requestHash" in first, false);
  await assert.rejects(
    listClientSavingsWithdrawalRequests(
      session,
      "vault",
      response(Array.from({ length: 101 }, () => request)),
    ),
  );
  await assert.rejects(
    listClientSavingsWithdrawalRequests(
      session,
      "vault",
      response([{ ...request, status: "APPROVED" }]),
    ),
  );
});
void test("approval only confirms the same request after an EXECUTED response with dates", async () => {
  const executed = {
    ...request,
    status: "EXECUTED",
    decidedAt: request.createdAt,
    executedAt: request.createdAt,
  };
  const result = await decideClientSavingsWithdrawal(
    session,
    "vault",
    "request",
    { approved: true },
    response(executed, (url, init) => {
      assert.ok(url.endsWith("/withdrawal-requests/request/decision"));
      assert.equal(typeof init?.body, "string");
      assert.deepEqual(JSON.parse(init?.body as string), { approved: true });
    }),
  );
  assert.equal(result.status, "EXECUTED");
  for (const invalid of [
    request,
    { ...executed, id: "foreign" },
    { ...executed, executedAt: null },
    { ...executed, status: "APPROVED" },
  ])
    await assert.rejects(
      decideClientSavingsWithdrawal(
        session,
        "vault",
        "request",
        { approved: true },
        response(invalid),
      ),
    );
});
void test("withdrawal contracts reject zero/rounded money and contradictory rejection dates", () => {
  for (const invalid of [
    { ...request, amount: "0" },
    { ...request, amount: 12 },
    { ...request, amount: "1.5" },
    { ...request, status: "REJECTED" },
    { ...request, status: "REJECTED", decidedAt: request.createdAt, executedAt: request.createdAt },
  ])
    assert.throws(() => parseSavingsWithdrawals([invalid]));
});
void test("rule pause/resume posts explicit status/date and rejects a mismatched result", async () => {
  const rule = {
    id: "rule",
    amount: "100",
    frequency: "MONTHLY",
    intervalDays: null,
    nextExecutionAt: "2027-01-31T12:00:00.000Z",
    status: "ACTIVE",
  };
  const input = { status: "ACTIVE" as const, resumeAt: rule.nextExecutionAt };
  await updateClientSavingsRuleStatus(
    session,
    "vault",
    "rule",
    input,
    response(rule, (url, init) => {
      assert.ok(url.endsWith("/rules/rule/status"));
      assert.equal(typeof init?.body, "string");
      assert.deepEqual(JSON.parse(init?.body as string), input);
    }),
  );
  await assert.rejects(
    updateClientSavingsRuleStatus(session, "vault", "rule", { status: "PAUSED" }, response(rule)),
  );
});
