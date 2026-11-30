import assert from "node:assert/strict";
import test from "node:test";
import { TontineRefundSettlementService } from "../src/tontine/tontine-refund-settlement.service.js";
import { payoutSnapshotHash } from "../src/tontine/tontine-payout-policy.js";
import type { PostLedgerTransactionDto } from "../src/ledger/dto/ledger.dto.js";
import { TONTINE_REFUND_FORMULA } from "../src/tontine/tontine-refund-formula.js";

function setup() {
  const context = {
    countryCode: "ML",
    environment: "SANDBOX",
    note: "Règlement du principal approuvé",
  };
  const snapshot = { version: 1, approvedPrincipal: "1000" };
  const instruction = {
    id: "instruction",
    tontineId: "group",
    contributionId: "contribution",
    publicReference: "tnrf_test",
    status: "APPROVED",
    amount: 1000n,
    snapshot,
    snapshotHash: payoutSnapshotHash(snapshot),
    makerUserId: "maker",
    beneficiaryUserId: "payer",
    complianceReviewerId: "compliance",
    fraudReviewerId: "fraud",
  };
  const payload = {
    version: 1,
    refundReference: instruction.publicReference,
    snapshotHash: instruction.snapshotHash,
    amount: "1000",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "SANDBOX",
    contributionReference: "contribution_test",
    sourceRoundNumber: 1,
    reason: "Principal approuvé",
  };
  const original = {
    id: "contribution",
    publicReference: "contribution_test",
    ledgerTransactionId: "original",
    round: { roundNumber: 1 },
    member: {
      userId: "payer",
      status: "ACTIVE",
      user: {
        status: "ACTIVE",
        kycProfile: { status: "APPROVED", countryCode: "ML", expiresAt: null as Date | null },
      },
    },
    sourceWallet: {
      id: "source-wallet",
      publicReference: "wal_test",
      ledgerAccountId: "wallet",
      status: "ACTIVE",
      ownerUserId: "payer",
      countryCode: "ML",
      environment: "SANDBOX",
      currencyCode: "XOF",
      ledgerAccount: {
        id: "wallet",
        status: "ACTIVE",
        ownerType: "USER",
        ownerId: "payer",
        normalBalance: "CREDIT",
        countryCode: "ML",
        environment: "SANDBOX",
        currencyCode: "XOF",
      },
    },
    tontine: {
      publicReference: "tnt_test",
      id: "group",
      countryCode: "ML",
      environment: "SANDBOX",
      currencyCode: "XOF",
      collectionLedgerAccountId: "collection",
      governancePolicy: {} as Record<string, unknown>,
      members: [{ userId: "payer" }, { userId: "creator" }],
    },
  };
  const decision = {
    id: "decision",
    payload,
    quorumRule: {
      mode: "UNANIMOUS_ACTIVE_MEMBERS",
      eligibleVoterUserIds: ["payer", "creator"],
      requiredApprovals: 2,
    },
    votes: [
      { voterUserId: "payer", choice: "APPROVE" },
      { voterUserId: "creator", choice: "APPROVE" },
    ],
  };
  interface Row {
    id: string;
    publicReference: string;
    instructionId: string;
    decisionId: string;
    reserveAccountId: string;
    reservationLedgerTransactionId: string;
    paymentLedgerTransactionId: string | null;
    status: string;
    amount: bigint;
    snapshotHash: string;
    reservedByUserId: string;
    paidByUserId: string | null;
    createdAt: Date;
    paidAt: Date | null;
  }
  interface Posting {
    id: string;
    status: string;
    postedAt: Date;
    type: string;
    businessReference?: string | undefined;
    parentId?: string | undefined;
    createdByUserId: string;
    countryCode: string;
    currencyCode: string;
    environment: string;
    entries: {
      accountId: string;
      direction: string;
      amount: bigint;
      status: string;
      currencyCode: string;
    }[];
  }
  const state = {
    documents: [] as {
      id: string;
      publicReference: string;
      userId: string;
      walletId: string;
      status: string;
      countryCode: string;
      currencyCode: string;
      sourceSnapshot: unknown;
      sourceSnapshotHash: string;
    }[],
    row: null as Row | null,
    account: null as Record<string, unknown> | null,
    postings: [] as Posting[],
    audits: [] as unknown[],
    notifications: 0,
  };
  const controls = {
    otherPending: 0n,
    deniedPermission: "",
    schemaAvailable: true,
    deniedUser: "",
    actorActive: true,
    reviewersActive: true,
    auditEvidence: true,
    fundsValid: true,
    fail: "",
    claim: true,
    corruptProof: false,
    conflicts: 0,
    attempts: 0,
  };
  const hydrate = () => {
    if (state.row === null) return null;
    const result = {
      ...state.row,
      instruction: { ...instruction, contribution: original },
      reserveAccount: state.account,
      reservationLedgerTransaction:
        state.postings.find(
          (posting) => posting.id === state.row?.reservationLedgerTransactionId,
        ) ?? null,
      paymentLedgerTransaction:
        state.postings.find((posting) => posting.id === state.row?.paymentLedgerTransactionId) ??
        null,
    };
    if (controls.corruptProof && result.paymentLedgerTransaction)
      result.paymentLedgerTransaction = {
        ...result.paymentLedgerTransaction,
        entries: result.paymentLedgerTransaction.entries.map((entry) => ({
          ...entry,
          amount: 999n,
        })),
      };
    return result;
  };
  const database = {
    $queryRaw: () => Promise.resolve([{ available: controls.schemaAvailable }]),
    tontineRefundInstruction: {
      findFirst: () => Promise.resolve({ ...instruction, contribution: original }),
      aggregate: () => Promise.resolve({ _sum: { amount: controls.otherPending } }),
    },
    roleAssignment: {
      findFirst: (input: {
        where: {
          userId: string;
          scopeType: string;
          role: { permissions: { some: { permission: { code: string } } } };
        };
      }) => {
        assert.equal(input.where.scopeType, "GLOBAL");
        return Promise.resolve(
          input.where.userId === controls.deniedUser ||
            input.where.role.permissions.some.permission.code === controls.deniedPermission
            ? null
            : { id: "permission" },
        );
      },
    },
    user: {
      findFirst: () => Promise.resolve(controls.actorActive ? { id: "operator" } : null),
      count: () => Promise.resolve(controls.reviewersActive ? 2 : 1),
    },
    tontineAudit: {
      findFirst: () => Promise.resolve(controls.auditEvidence ? { id: "review" } : null),
      create: (value: unknown) => {
        if (controls.fail === "audit") throw new Error("Audit failure");
        state.audits.push(value);
        return Promise.resolve({});
      },
    },
    ledgerAudit: {
      create: (value: unknown) => {
        state.audits.push(value);
        return Promise.resolve({});
      },
    },
    tontineContribution: { findFirst: () => Promise.resolve(original) },
    tontineDecision: { findFirst: () => Promise.resolve(decision) },
    ledgerAccount: {
      create: (input: { data: Record<string, unknown> }) => {
        state.account = { ...input.data, id: "reserve" };
        return Promise.resolve({ id: "reserve" });
      },
    },
    tontineRefundSettlement: {
      findMany: (input: {
        where: {
          instruction: {
            beneficiaryUserId?: string;
            tontine?: { publicReference: string };
            tontineId?: string;
            contribution?: { round: { roundNumber: number } };
          };
        };
      }) => {
        const row = hydrate();
        if (input.where.instruction.tontineId !== undefined) {
          assert.equal(input.where.instruction.tontineId, "group");
          assert.equal(input.where.instruction.contribution?.round.roundNumber, 1);
          return Promise.resolve(row === null ? [] : [row]);
        }
        assert.equal(input.where.instruction.tontine?.publicReference, "tnt_test");
        return Promise.resolve(
          row?.status === "PAID" &&
            input.where.instruction.beneficiaryUserId === instruction.beneficiaryUserId
            ? [row]
            : [],
        );
      },
      findFirst: () => Promise.resolve(hydrate()),
      findUnique: () => Promise.resolve(hydrate()),
      create: (input: {
        data: Omit<Row, "id" | "status" | "paymentLedgerTransactionId" | "paidByUserId" | "paidAt">;
      }) => {
        state.row = {
          ...input.data,
          id: "settlement",
          status: "RESERVED",
          paymentLedgerTransactionId: null,
          paidByUserId: null,
          paidAt: null,
        };
        return Promise.resolve(state.row);
      },
      updateMany: (input: {
        data: Pick<Row, "status" | "paymentLedgerTransactionId" | "paidByUserId" | "paidAt">;
      }) => {
        assert.ok(state.row);
        if (!controls.claim) return Promise.resolve({ count: 0 });
        Object.assign(state.row, input.data);
        return Promise.resolve({ count: 1 });
      },
    },
    financialDocument: {
      findMany: (input: { where: { userId: string }; take: number }) => {
        assert.equal(input.where.userId, "payer");
        assert.equal(input.take, 2);
        return Promise.resolve(state.documents);
      },
      create: (input: { data: Omit<(typeof state.documents)[number], "id"> }) => {
        const document = { ...input.data, id: "document" };
        state.documents.push(document);
        return Promise.resolve(document);
      },
    },
    financialDocumentAudit: {
      create: (input: unknown) => {
        if (controls.fail === "document-audit") throw new Error("Document audit failure");
        state.audits.push(input);
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    $transaction: async (
      run: (db: typeof database) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      assert.equal(options.isolationLevel, "Serializable");
      controls.attempts++;
      if (controls.conflicts > 0) {
        controls.conflicts--;
        throw Object.assign(new Error("serialization"), { code: "P2034" });
      }
      const before = structuredClone(state);
      try {
        return await run(database);
      } catch (error) {
        Object.assign(state, before);
        throw error;
      }
    },
  };
  const ledger = {
    postTransactionWithClient: (_db: unknown, input: PostLedgerTransactionDto, actor: string) => {
      if (controls.fail === (input.type === "TONTINE_REFUND_RESERVE" ? "reservation" : "payment"))
        throw new Error("Posting failure");
      assert.equal(
        input.entries
          .filter((entry) => entry.direction === "DEBIT")
          .reduce((sum, entry) => sum + BigInt(entry.amount), 0n),
        input.entries
          .filter((entry) => entry.direction === "CREDIT")
          .reduce((sum, entry) => sum + BigInt(entry.amount), 0n),
      );
      const posting = {
        type: input.type,
        businessReference: input.businessReference,
        parentId: input.parentId,
        currencyCode: input.currencyCode,
        countryCode: input.countryCode,
        environment: input.environment,
        id: `posting-${String(state.postings.length)}`,
        status: "POSTED",
        postedAt: new Date(),
        createdByUserId: actor,
        entries: input.entries.map((entry) => ({
          accountId: entry.accountId,
          direction: entry.direction,
          amount: BigInt(entry.amount),
          status: "POSTED",
          currencyCode: input.currencyCode,
        })),
      };
      state.postings.push(posting);
      return Promise.resolve(posting);
    },
  };
  const refunds = {
    verifySettlementEvidence: () => {
      if (!controls.fundsValid) throw new Error("Funds changed");
      return Promise.resolve({
        instruction,
        payload,
        assessment: {
          originalPaymentVerified: true,
          amounts: { principal: "1000" },
          hasReceivedTurn: false,
          checks: { unresolvedDisputes: 0, memberIncidents: 0, priorRefundTransactions: 0 },
          blockers: ["REFUND_EXECUTION_NOT_IMPLEMENTED", "FUND_RELEASE_AUTHORIZATION_REQUIRED"],
        },
      });
    },
  };
  const notifications = {
    createWithClient: () => {
      if (controls.fail === "notification") throw new Error("Notification failure");
      state.notifications++;
      return Promise.resolve({});
    },
  };
  const service = new TontineRefundSettlementService(
    prisma as never,
    ledger as never,
    refunds as never,
    notifications as never,
  );
  const execute = (actor = "operator") =>
    service.executeManual(actor, "tnt_test", "tnrf_test", context);
  return { service, state, controls, original, decision, context, execute, database };
}

void test("round replan reuses complete paid Ledger proof and rejects missing, reserved or corrupted refunds", async () => {
  const fixture = setup();
  const read = () =>
    fixture.service.verifiedRoundRefundsWithClient(
      fixture.database as never,
      "group",
      1,
      fixture.context,
    );
  await assert.rejects(read(), /Paid round refunds/);
  await fixture.execute();
  const proof = await read();
  assert.equal(proof.length, 1);
  assert.equal(proof[0]?.amount, "1000");
  assert.equal(fixture.state.postings.length, 2);
  fixture.controls.corruptProof = true;
  await assert.rejects(read(), /Ledger proof/);
  fixture.controls.corruptProof = false;
  assert.ok(fixture.state.row);
  fixture.state.row.status = "RESERVED";
  await assert.rejects(read(), /requires reconciliation/);
  assert.equal(fixture.state.postings.length, 2);
});

void test("manual settlement reads verify the paid proof without reposting and remain permission guarded", async () => {
  const fixture = setup();
  assert.equal(
    await fixture.service.readManual("operator", "tnt_test", "tnrf_test", fixture.context),
    null,
  );
  const paid = await fixture.execute();
  const postings = fixture.state.postings.length;
  assert.deepEqual(
    await fixture.service.readManual("operator", "tnt_test", "tnrf_test", fixture.context),
    paid,
  );
  assert.equal(fixture.state.postings.length, postings);
  fixture.controls.deniedUser = "operator";
  await assert.rejects(
    fixture.service.readManual("operator", "tnt_test", "tnrf_test", fixture.context),
  );
});
void test("manual preview exposes immutable approved amount and original wallet; changed displayed hash cannot credit", async () => {
  const fixture = setup();
  const preview = await fixture.service.previewManual(
    "operator",
    "tnt_test",
    "tnrf_test",
    fixture.context,
  );
  assert.equal(preview.amount, "1000");
  assert.equal(preview.walletReference, "wal_test");
  assert.equal(preview.executionAuthorized, false);
  assert.doesNotMatch(JSON.stringify(preview), /makerUserId|beneficiaryUserId|ownerUserId/);
  await assert.rejects(
    fixture.service.executeManual("operator", "tnt_test", "tnrf_test", {
      ...fixture.context,
      expectedSnapshotHash: "0".repeat(64),
    }),
  );
  assert.equal(fixture.state.postings.length, 0);
  const paid = await fixture.service.executeManual("operator", "tnt_test", "tnrf_test", {
    ...fixture.context,
    expectedSnapshotHash: preview.snapshotHash,
  });
  assert.equal(paid.amount, preview.amount);
  assert.equal(fixture.state.postings.length, 2);
});
void test("automatic settlement uses the same atomic Ledger proof and exact remaining-principal formula", async () => {
  const fixture = setup();
  fixture.original.tontine.governancePolicy = {
    refundOperations: {
      version: 1,
      mode: "AUTOMATIC",
      automaticExecutionEnabled: true,
      formula: TONTINE_REFUND_FORMULA,
    },
  };
  const paid = await fixture.service.executeAutomatic(
    "operator",
    "tnt_test",
    "tnrf_test",
    fixture.context,
  );
  assert.equal(paid.amount, "1000");
  assert.equal(fixture.state.postings.length, 2);
  assert.deepEqual(
    await fixture.service.executeAutomatic("operator", "tnt_test", "tnrf_test", fixture.context),
    paid,
  );
  assert.equal(fixture.state.postings.length, 2);
  assert.equal(fixture.state.notifications, 1);
});
void test("automation cannot bypass an inactive policy, formula, dedicated permission or competing principal commitments", async () => {
  for (const scenario of [
    "manual",
    "disabled",
    "formula",
    "permission",
    "pending",
    "consent",
    "reviewer",
  ]) {
    const fixture = setup();
    fixture.original.tontine.governancePolicy = {
      refundOperations: {
        version: 1,
        mode: scenario === "manual" ? "MANUAL" : "AUTOMATIC",
        automaticExecutionEnabled: scenario !== "disabled",
        formula:
          scenario === "formula"
            ? { ...TONTINE_REFUND_FORMULA, refundFees: true }
            : TONTINE_REFUND_FORMULA,
      },
    };
    if (scenario === "permission")
      fixture.controls.deniedPermission = "tontine.refund.automatic.execute";
    if (scenario === "pending") fixture.controls.otherPending = 100n;
    if (scenario === "consent")
      fixture.decision.votes[0] = { voterUserId: "payer", choice: "REJECT" };
    if (scenario === "reviewer") fixture.controls.reviewersActive = false;
    await assert.rejects(
      fixture.service.executeAutomatic("operator", "tnt_test", "tnrf_test", fixture.context),
    );
    assert.equal(fixture.state.postings.length, 0);
    assert.equal(fixture.state.notifications, 0);
  }
});
void test("missing settlement migration fails before any financial posting or instruction lookup", async () => {
  const fixture = setup();
  fixture.controls.schemaAvailable = false;
  await assert.rejects(fixture.execute(), /migration is required/);
  await assert.rejects(
    fixture.service.readManual("operator", "tnt_test", "tnrf_test", fixture.context),
    /migration is required/,
  );
  assert.equal(fixture.state.postings.length, 0);
});

void test("beneficiary receipt persists once, matches the actual credit and never discloses another user's proof", async () => {
  const fixture = setup();
  await assert.rejects(fixture.service.beneficiaryReceipt("payer", "tnt_test", "tnrf_test"));
  assert.equal(fixture.state.documents.length, 0);
  await fixture.execute();
  const first = await fixture.service.beneficiaryReceipt("payer", "tnt_test", "tnrf_test");
  assert.deepEqual(
    await fixture.service.beneficiaryReceipt("payer", "tnt_test", "tnrf_test"),
    first,
  );
  assert.equal(fixture.state.documents.length, 1);
  assert.equal(first.sourceSnapshot.amountReceived, "1000");
  assert.equal(first.sourceSnapshot.refundedFees, "0");
  assert.equal(first.sourceSnapshot.refundedTaxes, "0");
  assert.equal(first.sourceSnapshot.walletReference, "wal_test");
  assert.equal(fixture.state.postings.length, 2);
  assert.equal((await fixture.service.beneficiaryHistory("payer", "tnt_test")).length, 1);
  assert.deepEqual(await fixture.service.beneficiaryHistory("other", "tnt_test"), []);
  await assert.rejects(fixture.service.beneficiaryReceipt("other", "tnt_test", "tnrf_test"));
  const pdf = await fixture.service.beneficiaryReceiptPdf("payer", "tnt_test", "tnrf_test");
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
});
void test("forged, duplicate or unconfirmed financial evidence prevents issuing a refund receipt", async () => {
  for (const scenario of ["ledger", "hash", "duplicate", "audit", "unavailable"]) {
    const fixture = setup();
    await fixture.execute();
    if (scenario === "audit") fixture.controls.fail = "document-audit";
    else if (scenario === "unavailable") fixture.controls.actorActive = false;
    else if (scenario === "ledger") fixture.controls.corruptProof = true;
    else {
      await fixture.service.beneficiaryReceipt("payer", "tnt_test", "tnrf_test");
      const document = fixture.state.documents[0];
      assert.ok(document);
      if (scenario === "hash") document.sourceSnapshotHash = "forged";
      else fixture.state.documents.push({ ...document, id: "duplicate" });
    }
    await assert.rejects(fixture.service.beneficiaryReceipt("payer", "tnt_test", "tnrf_test"));
    if (scenario === "audit") assert.equal(fixture.state.documents.length, 0);
    assert.equal(fixture.state.postings.length, 2);
  }
});
void test("manual settlement posts collection → reserve → original wallet atomically and replays without another credit", async () => {
  const { execute, state } = setup();
  const paid = await execute();
  assert.equal(paid.status, "PAID");
  assert.equal(paid.amount, "1000");
  assert.equal(state.postings.length, 2);
  assert.deepEqual(
    state.postings.map((posting) => posting.entries.map((entry) => entry.accountId)),
    [
      ["collection", "reserve"],
      ["reserve", "wallet"],
    ],
  );
  assert.equal(state.notifications, 1);
  assert.deepEqual(await execute(), paid);
  assert.equal(state.postings.length, 2);
  assert.equal(state.notifications, 1);
  assert.doesNotMatch(JSON.stringify(paid), /maker|payer|ledgerAccountId|snapshotHash/);
});
void test("actor/reviewer permissions, independence, wallets, KYC, consent and funds are rechecked before credit", async () => {
  for (const scenario of [
    "permission",
    "reviewerPermission",
    "actor",
    "reviewers",
    "proof",
    "wallet",
    "kyc",
    "electorate",
    "vote",
    "funds",
    "automatic",
  ] as const) {
    const fixture = setup();
    if (scenario === "permission") fixture.controls.deniedUser = "operator";
    if (scenario === "reviewerPermission") fixture.controls.deniedUser = "fraud";
    if (scenario === "actor") fixture.controls.actorActive = false;
    if (scenario === "reviewers") fixture.controls.reviewersActive = false;
    if (scenario === "proof") fixture.controls.auditEvidence = false;
    if (scenario === "wallet") fixture.original.sourceWallet.status = "FROZEN";
    if (scenario === "kyc") fixture.original.member.user.kycProfile.expiresAt = new Date(0);
    if (scenario === "electorate") fixture.original.tontine.members.push({ userId: "new-member" });
    if (scenario === "vote") {
      const vote = fixture.decision.votes[0];
      assert.ok(vote);
      vote.choice = "REJECT";
    }
    if (scenario === "funds") fixture.controls.fundsValid = false;
    if (scenario === "automatic")
      fixture.original.tontine.governancePolicy = {
        refundOperations: { version: 1, mode: "AUTOMATIC", automaticExecutionEnabled: false },
      };
    await assert.rejects(fixture.execute());
    assert.equal(fixture.state.postings.length, 0);
    assert.equal(fixture.state.row, null);
  }
  for (const actor of ["maker", "payer", "compliance", "fraud"])
    await assert.rejects(setup().execute(actor), /independent operator/);
});
void test("failed posting, audit, notification, claim or final proof rolls the entire settlement back", async () => {
  for (const fail of ["reservation", "payment", "audit", "notification", "claim", "proof"]) {
    const fixture = setup();
    fixture.controls.fail = fail;
    if (fail === "claim") fixture.controls.claim = false;
    if (fail === "proof") fixture.controls.corruptProof = true;
    await assert.rejects(fixture.execute());
    assert.equal(fixture.state.postings.length, 0);
    assert.equal(fixture.state.row, null);
    assert.equal(fixture.state.account, null);
    assert.equal(fixture.state.notifications, 0);
  }
});
void test("only serialization errors retry, and terminal replays refuse corrupt historical Ledger proofs", async () => {
  const fixture = setup();
  fixture.controls.conflicts = 2;
  await fixture.execute();
  assert.equal(fixture.controls.attempts, 3);
  assert.equal(fixture.state.postings.length, 2);
  fixture.controls.corruptProof = true;
  await assert.rejects(fixture.execute(), /Ledger proof/);
  assert.equal(fixture.state.postings.length, 2);
  const exhausted = setup();
  exhausted.controls.conflicts = 3;
  await assert.rejects(exhausted.execute());
  assert.equal(exhausted.state.postings.length, 0);
});
void test("a reserved orphan is not debited again and tampered context cannot masquerade as a paid result", async () => {
  const fixture = setup();
  await fixture.execute();
  assert.ok(fixture.state.row);
  fixture.state.row.status = "RESERVED";
  await assert.rejects(fixture.execute(), /requires reconciliation/);
  assert.equal(fixture.state.postings.length, 2);
  fixture.state.row.status = "PAID";
  fixture.original.tontine.environment = "production";
  await assert.rejects(fixture.execute(), /requires reconciliation/);
  assert.equal(fixture.state.postings.length, 2);
});
void test("malformed identities and contexts cannot widen settlement queries", async () => {
  const fixture = setup();
  await assert.rejects(fixture.service.executeManual("", "tnt_test", "tnrf_test", fixture.context));
  await assert.rejects(fixture.service.executeManual("operator", "", "tnrf_test", fixture.context));
  await assert.rejects(fixture.service.executeManual("operator", "tnt_test", "", fixture.context));
  await assert.rejects(
    fixture.service.executeManual("operator", "tnt_test", "tnrf_test", {
      ...fixture.context,
      countryCode: "",
    }),
  );
  assert.equal(fixture.controls.attempts, 0);
});
