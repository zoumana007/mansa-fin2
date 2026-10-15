import assert from "node:assert/strict";
import test from "node:test";
import { TontineCompletionService } from "../src/tontine/tontine-completion.service.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import type { NotificationService } from "../src/notification/notification.service.js";
import type { TontineReducedPayoutSettlementService } from "../src/tontine/tontine-reduced-payout-settlement.service.js";
import type { TontineRefundSettlementService } from "../src/tontine/tontine-refund-settlement.service.js";
function setup(
  options: {
    status?: string;
    choice?: string;
    received?: number;
    payout?: number;
    pending?: number;
    authorized?: boolean;
  } = {},
) {
  const context = { countryCode: "ML", environment: "SANDBOX" };
  const count = () => Promise.resolve(0);
  const db = {
    roleAssignment: {
      findFirst: () => Promise.resolve(options.authorized === false ? null : { id: "role" }),
    },
    tontine: {
      findFirst: () =>
        Promise.resolve({
          id: "group",
          publicReference: "tnt_test",
          status: options.status ?? "CANCEL_PENDING",
          collectionLedgerAccountId: "collection",
          currencyCode: "XOF",
          ...context,
        }),
    },
    tontineMember: {
      findMany: () => Promise.resolve([{ userId: "member", receivedTurnAt: null }]),
      count: () => Promise.resolve(options.received ?? 0),
    },
    tontineDecision: {
      findFirst: () =>
        Promise.resolve({
          payload: { action: "CANCEL", targetStatus: "CANCEL_PENDING" },
          quorumRule: {
            mode: "UNANIMOUS_ACTIVE_MEMBERS",
            eligibleVoterUserIds: ["member"],
            requiredApprovals: 1,
          },
          votes: [{ voterUserId: "member", choice: options.choice ?? "APPROVE" }],
        }),
      count: () => Promise.resolve(options.pending ?? 0),
    },
    tontineRound: { count, findMany: () => Promise.resolve([]) },
    tontinePayout: { count: () => Promise.resolve(options.payout ?? 0) },
    tontineReducedPayoutSettlement: { count },
    ledgerAccount: {
      findUnique: () =>
        Promise.resolve({ currencyCode: "XOF", subtype: "TONTINE_COLLECTION", ...context }),
    },
    ledgerEntry: { findMany: () => Promise.resolve([]) },
    tontineDispute: { count },
    tontineMemberIncident: { count },
    tontineExitRequest: { count },
    tontineRefundInstruction: { count },
  };
  const service = new TontineCompletionService(
    {
      $transaction: (run: (database: typeof db) => Promise<unknown>) => run(db),
    } as unknown as PrismaService,
    {} as NotificationService,
    {} as TontineReducedPayoutSettlementService,
    {} as TontineRefundSettlementService,
  );
  return { service, context };
}
void test("unfunded unanimous cancellation has no invented debt or fee refund", async () => {
  const { service, context } = setup();
  assert.deepEqual(
    (await service.inspectTerminal("operator", "tnt_test", context, "CANCELLATION")).blockers,
    [],
  );
});
void test("a past benefit or payout commitment blocks cancellation", async () => {
  for (const change of [{ received: 1 }, { payout: 1 }]) {
    const { service, context } = setup(change);
    assert.ok(
      (
        await service.inspectTerminal("operator", "tnt_test", context, "CANCELLATION")
      ).blockers.includes("PAYOUT_OR_COMMITMENT_EXISTS"),
    );
  }
});
void test("non-unanimity and unresolved decisions remain blocking", async () => {
  for (const change of [{ choice: "REJECT" }, { pending: 1 }]) {
    const { service, context } = setup(change);
    assert.ok(
      (await service.inspectTerminal("operator", "tnt_test", context, "CANCELLATION")).blockers
        .length > 0,
    );
  }
});
void test("active groups cannot be archived and unauthorized actors cannot inspect", async () => {
  const active = setup({ status: "ACTIVE" });
  assert.deepEqual(
    (await active.service.inspectTerminal("operator", "tnt_test", active.context, "ARCHIVE"))
      .blockers,
    ["VERIFIED_TERMINAL_STATE_REQUIRED"],
  );
  await assert.rejects(
    active.service.terminal("operator", "tnt_test", active.context, "ARCHIVE", "Not terminal"),
  );
  const denied = setup({ authorized: false });
  await assert.rejects(
    denied.service.inspectTerminal("operator", "tnt_test", denied.context, "CANCELLATION"),
  );
});
