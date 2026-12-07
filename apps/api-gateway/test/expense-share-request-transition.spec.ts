import assert from "node:assert/strict";
import test from "node:test";

import { TransferService } from "../src/transfer/transfer.service.js";

void test("only a persisted unpaid terminal state of the intended recipient can close a retry", async () => {
  const publicReference = `cpr_${"a".repeat(32)}`;
  const terminal = { publicReference, status: "EXPIRED" };
  let queries = 0;
  const service = new TransferService(
    {
      clientPaymentRequest: {
        findFirst({ where, select }: { where: Record<string, unknown>; select: unknown }) {
          queries++;
          assert.equal(where.publicReference, publicReference);
          assert.equal(where.acceptedPaymentId, null);
          assert.deepEqual(where.status, { in: ["EXPIRED", "CANCELLED", "DECLINED"] });
          assert.deepEqual(select, { publicReference: true, status: true });
          return Promise.resolve(where.recipientUserId === "payer" ? terminal : null);
        },
      },
    } as never,
    {} as never,
  );
  assert.equal(await service.readTerminalPaymentRequest("invalid", "payer"), null);
  assert.equal(queries, 0);
  assert.equal(await service.readTerminalPaymentRequest(publicReference, "outsider"), null);
  assert.deepEqual(await service.readTerminalPaymentRequest(publicReference, "payer"), terminal);
});

function fixture(ordinary = false) {
  const committed: string[] = [];
  const notices: unknown[] = [];
  let expiresAt = new Date(Date.now() + 60_000);
  let concurrentSettlement = false;
  let failPart = false;
  let expectedOwner: "requesterUserId" | "recipientUserId" = "recipientUserId";
  const service = new TransferService(
    {
      async $transaction(run: (database: unknown) => Promise<unknown>) {
        const writes: string[] = [];
        const value = await run({
          clientPaymentRequest: {
            findFirst({ where }: { where: unknown }) {
              assert.deepEqual(where, { publicReference: "cpr_test", [expectedOwner]: "actor" });
              return Promise.resolve({ id: "request", status: "ACTIVE", expiresAt });
            },
            updateManyAndReturn({
              where,
              data,
            }: {
              where: Record<string, unknown>;
              data: { status: string };
            }) {
              assert.equal(where.id, "request");
              assert.equal(where.status, "ACTIVE");
              assert.equal(where[expectedOwner], "actor");
              assert.ok(
                data.status === "EXPIRED"
                  ? "lte" in (where.expiresAt as object)
                  : "gt" in (where.expiresAt as object),
              );
              if (concurrentSettlement) return Promise.resolve([]);
              writes.push(`request:${data.status}`);
              return Promise.resolve([
                {
                  id: "request",
                  status: data.status,
                  amount: 500n,
                  expiresAt,
                  publicReference: "cpr_test",
                  reference: ordinary ? null : `exp_${"1".repeat(32)}`,
                  requesterUserId: "requester",
                  recipientUserId: "recipient",
                  countryCode: "ML",
                  environment: "SANDBOX",
                },
              ]);
            },
          },
          clientPaymentRequestAudit: {
            create({ data }: { data: { action: string } }) {
              writes.push(data.action);
              return Promise.resolve({});
            },
          },
          expenseShareParticipant: {
            updateMany({ where, data }: { where: unknown; data: { status: string } }) {
              assert.deepEqual(where, {
                paymentRequestPublicReference: "cpr_test",
                status: "PENDING",
              });
              if (failPart) return Promise.reject(new Error("Projection write failed"));
              writes.push(`part:${data.status}`);
              return Promise.resolve({ count: ordinary ? 0 : 1 });
            },
          },
        });
        committed.push(...writes);
        return value;
      },
    } as never,
    {} as never,
    ordinary
      ? ({
          createWithClient: (_database: unknown, notice: unknown) => {
            notices.push(notice);
            return Promise.resolve();
          },
        } as never)
      : undefined,
  );
  return {
    committed,
    notices,
    expire() {
      expiresAt = new Date(0);
    },
    settleConcurrently() {
      concurrentSettlement = true;
    },
    failProjection() {
      failPart = true;
    },
    decline: () => service.declineClientPaymentRequest("cpr_test", "actor"),
    cancel() {
      expectedOwner = "requesterUserId";
      return service.cancelClientPaymentRequest("cpr_test", "actor");
    },
  };
}

void test("ordinary request outcomes notify only the counterparty with a private reference", async () => {
  const decline = fixture(true);
  const cancel = fixture(true);
  await decline.decline();
  await cancel.cancel();
  for (const [result, recipientUserId, status] of [
    [decline, "requester", "declined"],
    [cancel, "recipient", "cancelled"],
  ] as const) {
    assert.equal(result.notices.length, 1);
    assert.partialDeepStrictEqual(result.notices[0], {
      recipientUserId,
      type: `client.payment_request.${status}`,
      sensitivity: "PRIVATE",
      businessReference: "cpr_test",
    });
  }
});

void test("exact notification lookup keeps the requester, recipient and accepted payer boundary", async () => {
  const reference = `cpr_${"a".repeat(32)}`;
  const service = new TransferService(
    {
      clientPaymentRequest: {
        findMany: (input: unknown) => {
          assert.partialDeepStrictEqual(input, {
            where: {
              publicReference: reference,
              OR: [
                { requesterUserId: "viewer" },
                { recipientUserId: "viewer" },
                {
                  recipientUserId: null,
                  status: "ACCEPTED",
                  acceptedPayment: { is: { initiatedByUserId: "viewer" } },
                },
              ],
            },
            take: 1,
          });
          return Promise.resolve([]);
        },
      },
    } as never,
    {} as never,
  );
  assert.deepEqual(await service.listClientPaymentRequests("viewer", reference), []);
  await assert.rejects(service.listClientPaymentRequests("viewer", "../../other"), /Invalid/u);
});

void test("refusal and cancellation keep the request, audit and pending part in the same commit", async () => {
  const refusal = fixture();
  assert.equal((await refusal.decline()).status, "DECLINED");
  assert.deepEqual(refusal.committed, [
    "request:DECLINED",
    "client.payment_request.decline",
    "part:DECLINED",
  ]);
  const cancellation = fixture();
  assert.equal((await cancellation.cancel()).status, "CANCELLED");
  assert.deepEqual(cancellation.committed, [
    "request:CANCELLED",
    "client.payment_request.cancel",
    "part:CANCELLED",
  ]);
});

void test("expiration persists before returning a conflict and cannot be relabelled as cancelled", async () => {
  const current = fixture();
  current.expire();
  await assert.rejects(current.cancel(), /has expired/u);
  assert.deepEqual(current.committed, [
    "request:EXPIRED",
    "client.payment_request.expire",
    "part:EXPIRED",
  ]);
});

void test("failure to acquire the active state or write the part leaves no terminal side effects", async () => {
  const race = fixture();
  race.settleConcurrently();
  await assert.rejects(race.cancel(), /no longer active/u);
  assert.deepEqual(race.committed, []);
  const failure = fixture();
  failure.failProjection();
  await assert.rejects(failure.decline(), /Projection write failed/u);
  assert.deepEqual(failure.committed, []);
});
