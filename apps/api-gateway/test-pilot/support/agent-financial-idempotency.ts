import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { BadRequestException, ConflictException } from "@nestjs/common";
import type { PrismaService } from "../../src/database/prisma.service.js";
import type { AgentService } from "../../src/agent/agent.service.js";
import type { LedgerService } from "../../src/ledger/ledger.service.js";
import { ledgerBalanceAtoms, ledgerBalanceSum } from "../../src/ledger/ledger-balance.js";
import { EXACT_LEDGER_SCALE } from "../../src/ledger/exact-ledger-precision.js";

interface Actor {
  userId: string;
  accessToken: string;
}
interface Fixture {
  prisma: PrismaService;
  service: AgentService;
  ledger: LedgerService;
  baseUrl: string;
  actor: Actor;
  other: Actor;
  client: Actor;
  wallet: { id: string; ledgerAccountId: string };
  fundingAccountId: string;
  suffix: string;
  grant: (userId: string, codes: readonly string[], label: string) => Promise<void>;
}

export async function exerciseAgentIdempotency(f: Fixture) {
  const { prisma, service, actor, other, wallet, suffix } = f;
  const context = { currencyCode: "XOF", countryCode: "ML", environment: "test" };
  const balance = async (accountId: string) => {
    const entries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    return ledgerBalanceAtoms(entries);
  };
  const agentFixtures = [];
  for (const [index, owner] of [actor, other].entries()) {
    await prisma.user.update({ where: { id: owner.userId }, data: { status: "ACTIVE" } });
    await f.grant(
      owner.userId,
      ["agent.deposit.create", "agent.withdrawal.create"],
      `CASH_P2_${index}_${suffix}`,
    );
    const agent = await prisma.cashAgent.upsert({
      where: { ownerUserId: owner.userId },
      update: {},
      create: {
        publicReference: `agt_p2_${index}_${suffix}`,
        ownerUserId: owner.userId,
        status: "ACTIVE",
        countryCode: "ML",
        environment: "test",
        activatedAt: new Date(),
      },
    });
    await prisma.entitlementGrant.create({
      data: {
        userId: owner.userId,
        code: "agent.access",
        countryCode: "ML",
        environment: "test",
        reason: "Isolated P2 cash pilot",
      },
    });
    const account = await prisma.ledgerAccount.create({
      data: {
        ...context,
        publicReference: `led_cash_p2_${index}_${suffix}`,
        ownerType: "USER",
        ownerId: owner.userId,
        type: "LIABILITY",
        subtype: "AGENT_FLOAT",
        normalBalance: "CREDIT",
      },
    });
    await prisma.cashAgentFloatAccount.create({
      data: { cashAgentId: agent.id, ledgerAccountId: account.id, currencyCode: "XOF" },
    });
    const existing = await prisma.cashAgentCashRegister.findFirst({
      where: { cashAgentId: agent.id, currencyCode: "XOF", status: "OPEN" },
    });
    const register =
      existing ??
      (await prisma.cashAgentCashRegister.create({
        data: {
          publicReference: `reg_p2_${index}_${suffix}`,
          cashAgentId: agent.id,
          currencyCode: "XOF",
          openingAmount: 0n,
          theoreticalAmount: 0n,
          openedByUserId: owner.userId,
        },
      }));
    await prisma.$transaction((database) =>
      f.ledger.postTransactionWithClient(
        database,
        {
          ...context,
          journalCode: "GENERAL",
          type: "PILOT_FLOAT_FUNDING",
          businessReference: agent.id,
          idempotencyKey: `pilot-float-${index}-${suffix}`,
          description: "Isolated float funding",
          source: "p0-technical-pilot",
          effectiveAt: new Date().toISOString(),
          entries: [
            {
              accountId: f.fundingAccountId,
              direction: "DEBIT",
              amount: "1000",
              label: "Pilot funding",
            },
            { accountId: account.id, direction: "CREDIT", amount: "1000", label: "Pilot float" },
          ],
        },
        owner.userId,
      ),
    );
    agentFixtures.push({ agent, account, register, owner });
  }
  const primary = agentFixtures[0]!;
  const secondary = agentFixtures[1]!;
  const feeRevenue = await prisma.ledgerAccount.create({
    data: {
      ...context,
      publicReference: `led_cash_fees_${suffix}`,
      ownerType: "MANSA",
      ownerId: "PILOT",
      type: "REVENUE",
      subtype: "CASH_FEES",
      normalBalance: "CREDIT",
    },
  });
  const commission = await prisma.ledgerAccount.create({
    data: {
      ...context,
      publicReference: `led_cash_commission_${suffix}`,
      ownerType: "MANSA",
      ownerId: "PILOT",
      type: "EXPENSE",
      subtype: "CASH_COMMISSION",
      normalBalance: "DEBIT",
    },
  });
  await prisma.cashLimitRule.updateMany({
    where: { ...context, status: "ACTIVE" },
    data: { status: "RETIRED" },
  });
  const fees = [];
  for (const operationType of ["DEPOSIT", "WITHDRAWAL"] as const) {
    fees.push(
      await prisma.cashFeeRule.create({
        data: {
          ...context,
          publicReference: `fee_cash_${operationType}_${suffix}`,
          operationType,
          status: "ACTIVE",
          fixedFeeAmount: operationType === "WITHDRAWAL" ? 2n : 0n,
          ruleVersion: 1,
          feeRevenueLedgerAccountId: feeRevenue.id,
          commissionExpenseAccountId: commission.id,
          effectiveFrom: new Date(0),
          reason: "Isolated P2 fees",
          createdByUserId: actor.userId,
          approvedByUserId: other.userId,
          approvedAt: new Date(),
        },
      }),
    );
    await prisma.cashLimitRule.create({
      data: {
        ...context,
        publicReference: `lim_cash_${operationType}_${suffix}`,
        operationType,
        status: "ACTIVE",
        ruleVersion: 2,
        minimumAmount: 1n,
        maximumAmount: 1_000_000_000n,
        effectiveFrom: new Date(0),
        reason: "Isolated P2 limits",
        createdByUserId: actor.userId,
        approvedByUserId: other.userId,
        approvedAt: new Date(),
      },
    });
  }
  const http = async (
    direction: "deposits" | "withdrawals",
    input: object,
    key: string | undefined,
    expected: number,
    owner = actor,
  ) => {
    const response = await fetch(`${f.baseUrl}/v1/agent/${direction}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${owner.accessToken}`,
        "content-type": "application/json",
        ...(key === undefined ? {} : { "Idempotency-Key": key }),
      },
      body: JSON.stringify(input),
    });
    const body: unknown = await response.json();
    assert.equal(response.status, expected, JSON.stringify(body));
    assert.ok(body !== null && typeof body === "object" && !Array.isArray(body));
    return body as Record<string, unknown>;
  };
  const depositInput = (key: string, amount = "10") => ({
    ...context,
    customerWalletId: wallet.id,
    amount,
    description: "P2 dépôt espèces",
    idempotencyKey: key,
  });
  const authorize = (amount = "5", agentReference = primary.agent.publicReference) =>
    service.authorizeCashWithdrawal(
      { ...context, customerWalletId: wallet.id, agentReference, amount },
      other.userId,
    );
  const withdrawalInput = (key: string, token: string) => ({
    authorizationToken: token,
    description: "P2 retrait espèces",
    idempotencyKey: key,
  });
  const snapshot = async () => ({
    wallet: await balance(wallet.ledgerAccountId),
    float: await balance(primary.account.id),
    register: await prisma.cashAgentCashRegister.findUniqueOrThrow({
      where: { id: primary.register.id },
      select: { theoreticalAmount: true, version: true },
    }),
    deposits: await prisma.cashDeposit.count({ where: { cashAgentId: primary.agent.id } }),
    withdrawals: await prisma.cashWithdrawal.count({ where: { cashAgentId: primary.agent.id } }),
    receipts: await prisma.cashReceipt.count({ where: { cashAgentId: primary.agent.id } }),
    audits: await prisma.cashNetworkAudit.count({ where: { cashAgentId: primary.agent.id } }),
    notifications: await prisma.notification.count({ where: { source: "cash-agent-service" } }),
    counters: await prisma.cashLimitCounter.findMany({
      where: { walletId: wallet.id },
      select: { operationType: true, consumedAmount: true, consumedCount: true },
      orderBy: { operationType: "asc" },
    }),
  });
  const assertEvidence = async (
    direction: "deposits" | "withdrawals",
    result: Record<string, unknown>,
  ) => {
    assert.equal(result.status, "COMPLETED");
    assert.equal(typeof result.ledgerTransactionId, "string");
    const id = String(result.id);
    const receiptWhere =
      direction === "deposits" ? { cashDepositId: id } : { cashWithdrawalId: id };
    assert.equal(await prisma.cashReceipt.count({ where: receiptWhere }), 1);
    assert.equal(
      await prisma.notification.count({
        where: {
          businessReference: String(result.publicReference),
          type: direction === "deposits" ? "cash.deposit.completed" : "cash.withdrawal.completed",
        },
      }),
      1,
    );
    const entries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { transactionId: String(result.ledgerTransactionId), status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    assert.equal(entries.length, 2);
    assert.equal(ledgerBalanceAtoms(entries), 0n);
  };
  const assertCounterDelta = (
    before: Awaited<ReturnType<typeof snapshot>>,
    after: Awaited<ReturnType<typeof snapshot>>,
    operationType: "DEPOSIT" | "WITHDRAWAL",
    amount: bigint,
  ) => {
    const previous = before.counters.find((item) => item.operationType === operationType);
    const current = after.counters.find((item) => item.operationType === operationType);
    assert.ok(current);
    assert.equal(current.consumedCount, (previous?.consumedCount ?? 0) + 1);
    assert.equal(current.consumedAmount, (previous?.consumedAmount ?? 0n) + amount);
  };

  const key = `pilot-cash-shared-${suffix}`;
  const deposit = depositInput(key);
  const before = await snapshot();
  await http("deposits", deposit, undefined, 400);
  await http("deposits", deposit, "different-key", 409);
  await http("deposits", deposit, key, 403, f.client);
  const first = await http("deposits", deposit, key, 201);
  assert.equal(first.idempotencyKey, key);
  for (let replay = 0; replay < 5; replay++)
    assert.deepEqual(await http("deposits", deposit, key, 201), first);
  await http("deposits", { ...deposit, amount: "11" }, key, 409);
  const after = await snapshot();
  assert.equal(after.wallet, before.wallet + 10n * EXACT_LEDGER_SCALE);
  assert.equal(after.float, before.float - 10n * EXACT_LEDGER_SCALE);
  assert.equal(after.register.theoreticalAmount, before.register.theoreticalAmount + 10n);
  assert.equal(after.register.version, before.register.version + 1);
  await assertEvidence("deposits", first);
  // The same externally supplied key belongs independently to each agent.
  const second = await http("deposits", deposit, key, 201, other);
  assert.notEqual(second.id, first.id);
  assert.equal(second.cashAgentId, secondary.agent.id);
  assert.deepEqual(await http("deposits", deposit, key, 201), first);
  const beforeInternalReplay = await snapshot();
  assert.equal((await service.createCashDeposit(deposit, actor.userId)).id, first.id);
  assert.deepEqual(await snapshot(), beforeInternalReplay);

  const withdrawalFee = fees[1]!;
  const replaceWithdrawalFee = async (
    previousId: string,
    version: number,
    fixedFeeAmount: bigint,
  ) => {
    await prisma.cashFeeRule.update({
      where: { id: previousId },
      data: { status: "RETIRED", effectiveTo: new Date() },
    });
    return prisma.cashFeeRule.create({
      data: {
        ...context,
        publicReference: `fee_cash_w${version}_${suffix}`,
        operationType: "WITHDRAWAL",
        status: "ACTIVE",
        ruleVersion: version,
        fixedFeeAmount,
        feeRevenueLedgerAccountId: feeRevenue.id,
        commissionExpenseAccountId: commission.id,
        effectiveFrom: new Date(),
        reason: "Isolated replacement cash tariff",
        createdByUserId: actor.userId,
        approvedByUserId: other.userId,
        approvedAt: new Date(),
      },
    });
  };
  const authorization = await authorize();
  const replacementFee = await replaceWithdrawalFee(withdrawalFee.id, 2, 3n);
  const input = withdrawalInput(key, authorization.authorizationToken);
  const beforeWithdrawal = await snapshot();
  await http("withdrawals", input, undefined, 400);
  await http("withdrawals", input, key, 403, f.client);
  await http("withdrawals", input, key, 400, other);
  const paid = await http("withdrawals", input, key, 201);
  assert.equal(paid.idempotencyKey, key);
  assert.equal(paid.cashReleaseAuthorized, true);
  assert.equal(paid.feeAmount, "2");
  for (let replay = 0; replay < 5; replay++)
    assert.deepEqual(await http("withdrawals", input, key, 201), paid);
  await http("withdrawals", { ...input, description: "Changed description" }, key, 409);
  await http(
    "withdrawals",
    { ...input, description: "Changed description", idempotencyKey: key + "-changed" },
    key + "-changed",
    409,
  );
  const afterWithdrawal = await snapshot();
  assert.equal(afterWithdrawal.wallet, beforeWithdrawal.wallet - 7n * EXACT_LEDGER_SCALE);
  assert.equal(afterWithdrawal.float, beforeWithdrawal.float + 5n * EXACT_LEDGER_SCALE);
  assert.equal(
    afterWithdrawal.register.theoreticalAmount,
    beforeWithdrawal.register.theoreticalAmount - 5n,
  );
  assert.equal(afterWithdrawal.register.version, beforeWithdrawal.register.version + 1);
  assert.equal(
    (
      await prisma.cashWithdrawalAuthorization.findUniqueOrThrow({
        where: { id: authorization.authorizationId },
      })
    ).status,
    "CONSUMED",
  );
  await assertEvidence("withdrawals", paid);
  await prisma.cashAgent.update({ where: { id: primary.agent.id }, data: { status: "SUSPENDED" } });
  try {
    await http("deposits", deposit, key, 403);
    await http("withdrawals", input, key, 403);
  } finally {
    await prisma.cashAgent.update({ where: { id: primary.agent.id }, data: { status: "ACTIVE" } });
  }
  await replaceWithdrawalFee(replacementFee.id, 3, 0n);
  const otherAuthorization = await authorize("5", secondary.agent.publicReference);
  const otherPaid = await http(
    "withdrawals",
    withdrawalInput(key, otherAuthorization.authorizationToken),
    key,
    201,
    other,
  );
  assert.notEqual(otherPaid.id, paid.id);

  for (const direction of ["deposits", "withdrawals"] as const) {
    const failureKey = `pilot-cash-fail-${direction}-${suffix}`;
    const authorization = direction === "withdrawals" ? await authorize() : null;
    const command =
      authorization === null
        ? depositInput(failureKey)
        : withdrawalInput(failureKey, authorization.authorizationToken);
    const execute = () =>
      authorization === null
        ? service.createCashDepositIdempotent(depositInput(failureKey), actor.userId, failureKey)
        : service.executeCashWithdrawalIdempotent(
            withdrawalInput(failureKey, authorization.authorizationToken),
            actor.userId,
            failureKey,
          );
    const hash = createHash("sha256").update(failureKey).digest("hex");
    const fn = `pilot_cash_${direction}_${suffix}`;
    const trigger = `pilot_cash_trigger_${direction}_${suffix}`;
    const beforeFailure = await snapshot();
    await prisma.$executeRawUnsafe(
      `CREATE FUNCTION ${fn}() RETURNS trigger AS $$ BEGIN IF NEW.key_hash = '${hash}' AND NEW.state = 'COMPLETED' THEN RAISE EXCEPTION 'pilot injected cash response failure'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`,
    );
    try {
      await prisma.$executeRawUnsafe(
        `CREATE TRIGGER ${trigger} BEFORE UPDATE ON financial_idempotency_records FOR EACH ROW EXECUTE FUNCTION ${fn}()`,
      );
      try {
        await assert.rejects(execute());
        assert.deepEqual(await snapshot(), beforeFailure);
        const records = await prisma.$queryRaw<
          { count: number }[]
        >`SELECT COUNT(*)::int AS count FROM financial_idempotency_records WHERE user_id = ${actor.userId}::uuid AND key_hash = ${hash}`;
        assert.equal(records[0]?.count, 0);
        if (authorization !== null)
          assert.equal(
            (
              await prisma.cashWithdrawalAuthorization.findUniqueOrThrow({
                where: { id: authorization.authorizationId },
              })
            ).status,
            "ACTIVE",
          );
      } finally {
        await prisma.$executeRawUnsafe(
          `DROP TRIGGER IF EXISTS ${trigger} ON financial_idempotency_records`,
        );
      }
    } finally {
      await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${fn}()`);
    }
    const recovered = await http(direction, command, failureKey, 201);
    for (let replay = 0; replay < 5; replay++)
      assert.deepEqual(await http(direction, command, failureKey, 201), recovered);
    await assertEvidence(direction, recovered);
  }

  // Adopt old-style transactions without a second financial effect.
  const legacyKey = `pilot-cash-legacy-${suffix}`;
  const legacy = await service.createCashDeposit(depositInput(legacyKey), actor.userId);
  const beforeAdoption = await snapshot();
  const adopted = await http("deposits", depositInput(legacyKey), legacyKey, 201);
  assert.equal(adopted.id, legacy.id);
  assert.deepEqual(await snapshot(), beforeAdoption);
  await assert.rejects(
    service.createCashDeposit(depositInput(legacyKey), other.userId),
    ConflictException,
  );
  const independentLegacyCollision = await http(
    "deposits",
    depositInput(legacyKey),
    legacyKey,
    201,
    other,
  );
  assert.notEqual(independentLegacyCollision.id, legacy.id);
  assert.equal(independentLegacyCollision.cashAgentId, secondary.agent.id);
  const legacyAuthorization = await authorize();
  const legacyWithdrawalKey = legacyKey + "-w";
  const legacyCommand = withdrawalInput(
    legacyWithdrawalKey,
    legacyAuthorization.authorizationToken,
  );
  const oldPaid = await service.executeCashWithdrawal(legacyCommand, actor.userId);
  const beforeWithdrawalAdoption = await snapshot();
  assert.equal((await http("withdrawals", legacyCommand, legacyWithdrawalKey, 201)).id, oldPaid.id);
  assert.deepEqual(await snapshot(), beforeWithdrawalAdoption);
  const reusedAuthorization = await authorize();
  const reusedCommand = withdrawalInput(
    legacyWithdrawalKey,
    reusedAuthorization.authorizationToken,
  );
  const beforeKeyConflict = await snapshot();
  await http("withdrawals", reusedCommand, legacyWithdrawalKey, 409);
  assert.deepEqual(await snapshot(), beforeKeyConflict);
  assert.equal(
    (
      await prisma.cashWithdrawalAuthorization.findUniqueOrThrow({
        where: { id: reusedAuthorization.authorizationId },
      })
    ).status,
    "ACTIVE",
  );

  const floatAvailable = await balance(primary.account.id);
  const wholeFloat = floatAvailable / EXACT_LEDGER_SCALE;
  assert.ok(wholeFloat > 0n);
  const beforeDepositRace = await snapshot();
  const commands = Array.from({ length: 100 }, (_, index) =>
    depositInput(`pilot-cash-race-${suffix}-${index}`, wholeFloat.toString()),
  );
  const deposits = await Promise.allSettled(
    commands.map((command) =>
      service.createCashDepositIdempotent(command, actor.userId, command.idempotencyKey),
    ),
  );
  assert.equal(deposits.filter((result) => result.status === "fulfilled").length, 1);
  for (const result of deposits)
    if (result.status === "rejected")
      assert.ok(
        result.reason instanceof BadRequestException || result.reason instanceof ConflictException,
        String(result.reason),
      );
  const winnerIndex = deposits.findIndex((result) => result.status === "fulfilled");
  const winner = deposits[winnerIndex]!;
  const winningCommand = commands[winnerIndex]!;
  const replays = await Promise.all(
    Array.from({ length: 100 }, () =>
      service.createCashDepositIdempotent(
        winningCommand,
        actor.userId,
        winningCommand.idempotencyKey,
      ),
    ),
  );
  for (const replay of replays)
    if (winner.status === "fulfilled") assert.deepEqual(replay, winner.value);
  const afterDepositRace = await snapshot();
  assert.equal(afterDepositRace.deposits, beforeDepositRace.deposits + 1);
  assert.equal(
    afterDepositRace.register.theoreticalAmount,
    beforeDepositRace.register.theoreticalAmount + wholeFloat,
  );
  assert.equal(afterDepositRace.float, floatAvailable - wholeFloat * EXACT_LEDGER_SCALE);
  assert.ok(afterDepositRace.float >= 0n);
  assert.equal(afterDepositRace.wallet, beforeDepositRace.wallet + wholeFloat * EXACT_LEDGER_SCALE);
  assertCounterDelta(beforeDepositRace, afterDepositRace, "DEPOSIT", wholeFloat);
  assert.equal(afterDepositRace.receipts, beforeDepositRace.receipts + 1);
  assert.equal(afterDepositRace.audits, beforeDepositRace.audits + 2);
  if (winner.status === "fulfilled") {
    assert.ok(
      winner.value !== null && typeof winner.value === "object" && !Array.isArray(winner.value),
    );
    await assertEvidence("deposits", winner.value as Record<string, unknown>);
  }

  const raceAuthorization = await authorize("1");
  const raceInput = withdrawalInput(
    `pilot-cash-token-race-${suffix}`,
    raceAuthorization.authorizationToken,
  );
  const beforeTokenRace = await snapshot();
  const tokenResults = await Promise.all(
    Array.from({ length: 100 }, () =>
      service.executeCashWithdrawalIdempotent(raceInput, actor.userId, raceInput.idempotencyKey),
    ),
  );
  for (const result of tokenResults) assert.deepEqual(result, tokenResults[0]);
  const afterTokenRace = await snapshot();
  assert.equal(afterTokenRace.withdrawals, beforeTokenRace.withdrawals + 1);
  assert.equal(afterTokenRace.wallet, beforeTokenRace.wallet - EXACT_LEDGER_SCALE);
  assert.equal(
    afterTokenRace.register.theoreticalAmount,
    beforeTokenRace.register.theoreticalAmount - 1n,
  );
  assert.equal(
    await prisma.cashWithdrawal.count({
      where: { authorizationId: raceAuthorization.authorizationId },
    }),
    1,
  );
  assertCounterDelta(beforeTokenRace, afterTokenRace, "WITHDRAWAL", 1n);
  assert.equal(afterTokenRace.receipts, beforeTokenRace.receipts + 1);
  assert.equal(afterTokenRace.audits, beforeTokenRace.audits + 2);

  const beforeDistinct = await snapshot();
  const wholeWallet = beforeDistinct.wallet / EXACT_LEDGER_SCALE;
  const amount =
    wholeWallet < beforeDistinct.register.theoreticalAmount
      ? wholeWallet
      : beforeDistinct.register.theoreticalAmount;
  assert.ok(amount > 0n);
  const authorizations = [];
  for (let index = 0; index < 100; index++) authorizations.push(await authorize(amount.toString()));
  const results = await Promise.allSettled(
    authorizations.map((item, index) => {
      const command = withdrawalInput(
        `pilot-cash-distinct-${suffix}-${index}`,
        item.authorizationToken,
      );
      return service.executeCashWithdrawalIdempotent(command, actor.userId, command.idempotencyKey);
    }),
  );
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  for (const result of results)
    if (result.status === "rejected")
      assert.ok(
        result.reason instanceof BadRequestException || result.reason instanceof ConflictException,
        String(result.reason),
      );
  const afterDistinct = await snapshot();
  assert.equal(afterDistinct.wallet, beforeDistinct.wallet - amount * EXACT_LEDGER_SCALE);
  assert.equal(
    afterDistinct.register.theoreticalAmount,
    beforeDistinct.register.theoreticalAmount - amount,
  );
  assert.equal(afterDistinct.float, beforeDistinct.float + amount * EXACT_LEDGER_SCALE);
  assertCounterDelta(beforeDistinct, afterDistinct, "WITHDRAWAL", amount);
  assert.equal(afterDistinct.receipts, beforeDistinct.receipts + 1);
  assert.ok(
    afterDistinct.wallet >= 0n &&
      afterDistinct.float >= 0n &&
      afterDistinct.register.theoreticalAmount >= 0n,
  );
  const authorizationIds = authorizations.map((item) => item.authorizationId);
  assert.equal(
    await prisma.cashWithdrawal.count({ where: { authorizationId: { in: authorizationIds } } }),
    1,
  );
  assert.equal(
    await prisma.cashWithdrawalAuthorization.count({
      where: { id: { in: authorizationIds }, status: "CONSUMED" },
    }),
    1,
  );
  assert.equal(
    await prisma.cashWithdrawalAuthorization.count({
      where: { id: { in: authorizationIds }, status: "ACTIVE" },
    }),
    99,
  );

  const expiredToken = "wdr_" + randomBytes(32).toString("base64url");
  await prisma.cashWithdrawalAuthorization.create({
    data: {
      ...context,
      cashAgentId: primary.agent.id,
      customerWalletId: wallet.id,
      customerUserId: other.userId,
      tokenHash: createHash("sha256").update(expiredToken).digest("hex"),
      amount: 1n,
      expiresAt: new Date(0),
    },
  });
  const expiredKey = `pilot-cash-expired-${suffix}`;
  await http("withdrawals", withdrawalInput(expiredKey, expiredToken), expiredKey, 400);
}
