import assert from "node:assert/strict";
import test from "node:test";
import { TontineCompletionService } from "../src/tontine/tontine-completion.service.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import type { NotificationService } from "../src/notification/notification.service.js";
import type { TontineReducedPayoutSettlementService } from "../src/tontine/tontine-reduced-payout-settlement.service.js";
import type { TontineRefundSettlementService } from "../src/tontine/tontine-refund-settlement.service.js";

/** Transaction double for rejection combinations; real proof validation lives in HTTP/PG. */
function fixture(
  change: {
    amount?: string;
    choice?: string;
    reserve?: bigint;
    status?: string;
    pending?: number;
    original?: string;
  } = {},
) {
  const context = { countryCode: "ML", environment: "SANDBOX", currencyCode: "XOF" };
  const group = {
    id: "group",
    publicReference: "tnt_test",
    status: "ACTIVE",
    governancePolicy: null,
    collectionLedgerAccountId: "collection",
    ...context,
  };
  const count = () => Promise.resolve(0);
  const db = {
    roleAssignment: { findFirst: () => Promise.resolve({ id: "role" }) },
    tontine: { findFirst: () => Promise.resolve(group) },
    tontineRound: {
      findMany: () =>
        Promise.resolve([
          {
            id: "round",
            roundNumber: 1,
            beneficiaryMemberId: "member",
            dueAt: new Date(0),
            payoutStatus: "PAID",
            confirmedGrossAmount: 20000n,
            expectedGrossAmount: 20000n,
            payout: null,
            contributions: [
              {
                id: "contribution",
                publicReference: "tnc_test",
                amountBase: 20000n,
                status: "CONFIRMED",
                ledgerTransactionId: "original",
                confirmedAt: new Date(0),
              },
            ],
          },
        ]),
    },
    tontineParticipationShare: { findMany: () => Promise.resolve([]) },
    tontineMember: { findMany: () => Promise.resolve([{ id: "member", userId: "user" }]) },
    ledgerTransaction: {
      findUnique: () =>
        Promise.resolve({
          status: "POSTED",
          type: "TONTINE_CONTRIBUTION",
          businessReference: "tnc_test",
          ...context,
          entries: [
            {
              accountId: "source",
              direction: "DEBIT",
              amount: 20000n,
              status: "POSTED",
              currencyCode: "XOF",
            },
            {
              accountId: "collection",
              direction: "CREDIT",
              amount: 20000n,
              status: "POSTED",
              currencyCode: "XOF",
            },
          ],
        }),
    },
    tontineReducedPayoutSettlement: { findUnique: () => Promise.resolve({ id: "reduced" }) },
    tontineDecision: {
      findUniqueOrThrow: () =>
        Promise.resolve({
          status: "EXECUTED",
          quorumRule: {
            mode: "UNANIMOUS_ACTIVE_MEMBERS",
            eligibleVoterUserIds: ["user"],
            requiredApprovals: 1,
          },
          votes: [{ voterUserId: "user", choice: change.choice ?? "APPROVE" }],
        }),
      count,
    },
    tontineRefundInstruction: {
      findUniqueOrThrow: () =>
        Promise.resolve({
          settlement: {
            status: change.status ?? "PAID",
            reserveAccountId: "reserve",
            decision: {
              id: "refund-decision",
              tontineId: "group",
              type: "REFUND_FUND_RELEASE",
              status: "APPROVED",
              quorumRule: {
                mode: "UNANIMOUS_ACTIVE_MEMBERS",
                eligibleVoterUserIds: ["user"],
                requiredApprovals: 1,
              },
              votes: [{ voterUserId: "user", choice: "APPROVE" }],
              payload: {
                ...context,
                refundReference: "refund",
                snapshotHash: "hash",
                amount: "5000",
                sourceRoundNumber: 1,
              },
            },
          },
        }),
      count: () => Promise.resolve(change.pending ?? 0),
    },
    ledgerAccount: {
      findUnique: () => Promise.resolve({ ...context, subtype: "TONTINE_COLLECTION" }),
    },
    ledgerEntry: {
      findMany: (input: { where: { accountId: string } }) =>
        Promise.resolve(
          input.where.accountId === "reserve" && change.reserve
            ? [{ direction: "CREDIT", amount: change.reserve }]
            : [],
        ),
    },
    tontineDispute: { count },
    tontineMemberIncident: { count },
    tontineExitRequest: { count },
  };
  const service = new TontineCompletionService(
    {
      $transaction: (run: (database: typeof db) => Promise<unknown>) => run(db),
    } as unknown as PrismaService,
    {} as NotificationService,
    {
      verifiedRoundCompletionWithClient: () =>
        Promise.resolve({
          originalGross: change.original ?? "20000",
          remainingGross: "15000",
          refundedPrincipal: "5000",
          decisionId: "decision",
        }),
    } as unknown as TontineReducedPayoutSettlementService,
    {
      verifiedRoundRefundsWithClient: () =>
        Promise.resolve([
          { amount: change.amount ?? "5000", refundReference: "refund", snapshotHash: "hash" },
        ]),
    } as unknown as TontineRefundSettlementService,
  );
  return () => service.inspect("operator", "tnt_test", context);
}
void test("a reconciled reduced round accepts paid refunds without rewriting original gross", async () => {
  assert.deepEqual((await fixture()()).blockers, []);
});
void test("principal mismatch and altered original gross cannot qualify a reduced closure", async () => {
  for (const change of [{ amount: "4000" }, { original: "19000" }])
    assert.ok((await fixture(change)()).blockers.includes("REDUCED_RECONCILIATION_INVALID"));
});
void test("missing unanimous consent and reserved-only refunds remain blocked", async () => {
  for (const change of [{ choice: "REJECT" }, { status: "RESERVED" }])
    assert.ok((await fixture(change)()).blockers.includes("REDUCED_RECONCILIATION_INVALID"));
});
void test("residual reserve money and an additional unresolved instruction prevent closure", async () => {
  assert.ok((await fixture({ reserve: 1n })()).blockers.includes("REDUCED_RECONCILIATION_INVALID"));
  assert.ok((await fixture({ pending: 1 })()).blockers.includes("OPEN_DOSSIERS"));
});
