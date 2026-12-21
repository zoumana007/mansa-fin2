import "reflect-metadata";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ValidationPipe,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "../src/app.module.js";
import { PrismaService } from "../src/database/prisma.service.js";
import { executeFinancialIdempotency } from "../src/database/financial-idempotency.js";
import { PaymentService } from "../src/payment/payment.service.js";
import { MerchantService } from "../src/merchant/merchant.service.js";
import { TransferService } from "../src/transfer/transfer.service.js";
import { SavingsService } from "../src/savings/savings.service.js";
import { TontineService } from "../src/tontine/tontine.service.js";
import { AgentService } from "../src/agent/agent.service.js";
import { LedgerService } from "../src/ledger/ledger.service.js";
import { exerciseAgentIdempotency } from "./support/agent-financial-idempotency.js";
import { exerciseExpenseCollectionIdempotency } from "./support/expense-share-idempotency.js";
import { exerciseFinancialCrash } from "./support/financial-crash.js";
import { verifyFinancialInvariants } from "./support/financial-invariants.js";
import { exerciseContributionIdempotency } from "./support/tontine-contribution-idempotency.js";
import { ledgerBalanceAtoms, ledgerBalanceSum } from "../src/ledger/ledger-balance.js";
import { EXACT_LEDGER_SCALE } from "../src/ledger/exact-ledger-precision.js";
import { consumeCashDailyLimit } from "../src/agent/cash-limit-counter.js";
import { SupportService } from "../src/support/support.service.js";
import type { Prisma } from "../src/generated/prisma/client.js";

interface AuthResult {
  accessToken: string;
  refreshToken: string;
  userId: string;
}

interface WalletResult {
  id: string;
  ledgerAccountId: string;
  type: string;
  status: string;
  currencyCode: string;
  countryCode: string;
  environment: string;
}

interface LedgerAccountResult {
  id: string;
}

interface TransferResult {
  id: string;
  amount: string;
  status: string;
}

interface BalanceResult {
  accountingBalance: string;
}

interface MerchantQrResult {
  qrReference: string;
  qrPayload: string;
}

interface QrPaymentResult {
  id: string;
  status: string;
  receiptReference: string;
}

async function request<T>(
  baseUrl: string,
  path: string,
  options: RequestInit = {},
  expectedStatus = 200,
): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, options);
  const body = await response.text();
  assert.equal(response.status, expectedStatus, `${options.method ?? "GET"} ${path}: ${body}`);
  const payload: unknown = JSON.parse(body);
  return payload as T;
}

async function rawRequest(baseUrl: string, path: string, options: RequestInit) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const payload: unknown = await response.json();
  return { status: response.status, payload };
}

function jsonRequest(
  method: string,
  body: unknown,
  accessToken?: string,
  idempotencyKey?: string,
): RequestInit {
  return {
    method,
    headers: {
      "content-type": "application/json",
      ...(accessToken === undefined ? {} : { authorization: `Bearer ${accessToken}` }),
      ...(idempotencyKey === undefined ? {} : { "idempotency-key": idempotencyKey }),
    },
    body: JSON.stringify(body),
  };
}

async function grantPermissions(
  prisma: PrismaService,
  userId: string,
  permissionCodes: readonly string[],
  suffix: string,
): Promise<void> {
  const role = await prisma.role.create({
    data: {
      code: `PILOT_${suffix}`,
      name: `Technical pilot ${suffix}`,
      description: "Ephemeral role for the isolated P0 technical pilot",
    },
  });
  for (const code of permissionCodes) {
    const permission = await prisma.permission.upsert({
      where: { code },
      create: { code, description: "Technical pilot permission" },
      update: {},
    });
    await prisma.rolePermission.create({ data: { roleId: role.id, permissionId: permission.id } });
  }
  await prisma.roleAssignment.create({
    data: {
      userId,
      roleId: role.id,
      scopeType: "GLOBAL",
      reason: "Isolated P0 technical pilot",
    },
  });
}

// The node:test runner owns and awaits the registered test lifecycle.
// eslint-disable-next-line @typescript-eslint/no-floating-promises
test("P0 technical pilot preserves access, idempotency and Ledger invariants", async () => {
  assert.equal(process.env.PILOT_ENVIRONMENT, "test");
  const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(databaseUrl.pathname, "/mansa_pilot");

  const application = await NestFactory.create(AppModule, {
    logger: process.env.PILOT_DIAGNOSTICS === "1" ? ["error"] : false,
    abortOnError: false,
  });
  application.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  await application.listen(0, "127.0.0.1");

  const baseUrl = await application.getUrl();
  const prisma = application.get(PrismaService);
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);

  try {
    const health = await request<{ status: string }>(baseUrl, "/health");
    assert.equal(health.status, "ok");

    const register = (kind: "sender" | "recipient" | "observer") =>
      request<AuthResult>(
        baseUrl,
        "/v1/auth/register",
        jsonRequest("POST", {
          email: `${kind}.${suffix}@pilot.mansa.invalid`,
          password: "PilotPassword123",
          countryCode: "ML",
          currencyCode: "XOF",
          environment: "test",
          locale: "fr-ML",
          legalConsents: [
            { purpose: "TERMS_OF_SERVICE", policyVersion: "mansa-terms-v1" },
            { purpose: "PRIVACY_POLICY", policyVersion: "mansa-privacy-v1" },
          ],
          device: {
            identifier: `pilot-${kind}-${suffix}`,
            name: `Pilot ${kind}`,
            operatingSystem: "CI",
            applicationVersion: "0.0.0-pilot",
          },
        }),
        201,
      );

    const [sender, recipient] = await Promise.all([register("sender"), register("recipient")]);

    const idempotencyContext = {
      userId: sender.userId,
      route: "POST /pilot/financial-idempotency",
      key: `pilot-idempotency-${suffix}`,
      request: { amount: "10", currencyCode: "XOF", environment: "test" },
    };
    const idempotencyTarget = randomUUID();
    const writeEffect = async (database: Prisma.TransactionClient) => {
      const event = await database.accessAudit.create({
        data: {
          actorUserId: sender.userId,
          action: "pilot.idempotency",
          targetType: "pilot",
          targetId: idempotencyTarget,
        },
      });
      return { status: 201, body: { id: event.id, amount: "10" } };
    };
    const repeated = await Promise.all(
      Array.from({ length: 5 }, () =>
        executeFinancialIdempotency(prisma, idempotencyContext, writeEffect),
      ),
    );
    for (const response of repeated) assert.deepEqual(response, repeated[0]);
    const effectWhere = { action: "pilot.idempotency", targetId: idempotencyTarget };
    assert.equal(await prisma.accessAudit.count({ where: effectWhere }), 1);
    await assert.rejects(
      executeFinancialIdempotency(
        prisma,
        {
          ...idempotencyContext,
          request: { ...idempotencyContext.request, amount: "11" },
        },
        writeEffect,
      ),
      ConflictException,
    );
    assert.equal(await prisma.accessAudit.count({ where: effectWhere }), 1);
    const rollbackContext = { ...idempotencyContext, key: `rollback-${suffix}` };
    await assert.rejects(
      executeFinancialIdempotency(prisma, rollbackContext, async (database) => {
        await writeEffect(database);
        throw new Error("Synthetic interruption before commit");
      }),
      /Synthetic interruption before commit/,
    );
    assert.equal(await prisma.accessAudit.count({ where: effectWhere }), 1);
    await executeFinancialIdempotency(prisma, rollbackContext, writeEffect);
    assert.equal(await prisma.accessAudit.count({ where: effectWhere }), 2);
    const terminalContext = { ...idempotencyContext, key: `terminal-conflict-${suffix}` };
    const terminalOperation = async (database: Prisma.TransactionClient) => {
      await writeEffect(database);
      return { status: 409, body: { message: "Synthetic terminal business outcome" } };
    };
    await assert.rejects(
      executeFinancialIdempotency(prisma, terminalContext, terminalOperation),
      BadRequestException,
    );
    assert.equal(await prisma.accessAudit.count({ where: effectWhere }), 2);
    const terminalResponse = await executeFinancialIdempotency(
      prisma,
      terminalContext,
      terminalOperation,
      "Serializable",
      true,
    );
    assert.equal(terminalResponse.status, 409);
    assert.equal(await prisma.accessAudit.count({ where: effectWhere }), 3);
    const terminalReplay = await executeFinancialIdempotency(
      prisma,
      terminalContext,
      async () => {
        throw new Error("Must not execute again");
      },
      "Serializable",
      true,
    );
    assert.deepEqual(terminalReplay, terminalResponse);
    assert.equal(await prisma.accessAudit.count({ where: effectWhere }), 3);

    const notification = await prisma.notification.create({
      data: {
        publicReference: `pilot-notification-${suffix}`,
        recipientUserId: recipient.userId,
        type: "pilot.access",
        category: "SECURITY",
        title: "Pilot notification",
        body: "Synthetic fixture",
        locale: "fr-ML",
        countryCode: "ML",
        environment: "test",
        idempotencyKey: `pilot-notification-${suffix}`,
        requestHash: "0".repeat(64),
        source: "pilot",
      },
    });
    const notificationPath = `/v1/notifications/me/${notification.id}`;
    const senderHeaders = { authorization: `Bearer ${sender.accessToken}` };
    const recipientHeaders = { authorization: `Bearer ${recipient.accessToken}` };
    await Promise.all(
      [sender, recipient].map((actor, index) =>
        grantPermissions(
          prisma,
          actor.userId,
          ["notification.self.read", "notification.self.update"],
          `NOTIFICATION_${index}_${suffix}`,
        ),
      ),
    );
    await request(baseUrl, notificationPath, { headers: recipientHeaders });
    await request(baseUrl, notificationPath, { headers: senderHeaders }, 404);
    for (const action of ["read", "archive"] as const) {
      await request(
        baseUrl,
        `${notificationPath}/${action}`,
        { method: "POST", headers: senderHeaders },
        404,
      );
    }
    const unchanged = await prisma.notification.findUniqueOrThrow({
      where: { id: notification.id },
    });
    assert.equal(unchanged.status, "CREATED");
    assert.equal(unchanged.readAt, null);
    assert.equal(
      await prisma.notificationAudit.count({ where: { notificationId: notification.id } }),
      0,
    );
    await request(baseUrl, "/v1/notifications", { headers: senderHeaders }, 403);
    await request(baseUrl, "/v1/notifications/audit", { headers: senderHeaders }, 403);
    await request(baseUrl, "/v1/notifications", jsonRequest("POST", {}, sender.accessToken), 404);
    await request(
      baseUrl,
      `${notificationPath}/read`,
      { method: "POST", headers: recipientHeaders },
      201,
    );
    await request(
      baseUrl,
      `${notificationPath}/archive`,
      { method: "POST", headers: recipientHeaders },
      201,
    );
    const archived = await prisma.notification.findUniqueOrThrow({
      where: { id: notification.id },
    });
    assert.equal(archived.status, "ARCHIVED");
    assert.equal(archived.readAt, null);
    assert.deepEqual(
      (
        await prisma.notificationAudit.findMany({
          where: { notificationId: notification.id },
          select: { action: true },
        })
      )
        .map(({ action }) => action)
        .sort(),
      ["notification.archive", "notification.read"],
    );

    // Registration grants self-service and provisions the main wallet atomically.
    await request<unknown>(
      baseUrl,
      "/v1/wallets/me",
      jsonRequest(
        "POST",
        { type: "MAIN", currencyCode: "XOF", countryCode: "ML", environment: "test" },
        sender.accessToken,
      ),
      409,
    );

    const selfPermissions = [
      "profile.self.read",
      "profile.self.write",
      "profile.recipient.resolve",
      "wallet.self.create",
      "wallet.self.read",
      "payment.self.create",
      "payment.self.read",
      "transfer.self.create",
      "transfer.self.read",
    ] as const;
    await Promise.all([
      grantPermissions(
        prisma,
        sender.userId,
        [
          ...selfPermissions,
          "ledger.account.create",
          "ledger.account.read",
          "ledger.transaction.create",
          "ledger.transaction.read",
        ],
        `SENDER_${suffix}`,
      ),
      grantPermissions(
        prisma,
        recipient.userId,
        [...selfPermissions, "merchant.qr.create", "merchant.qr.read", "merchant.qr.cancel"],
        `RECIPIENT_${suffix}`,
      ),
    ]);

    await Promise.all([
      request(
        baseUrl,
        "/v1/profiles/me",
        jsonRequest(
          "PUT",
          { username: `sender_${suffix}`, firstName: "Pilot", lastName: "Sender" },
          sender.accessToken,
        ),
      ),
      request(
        baseUrl,
        "/v1/profiles/me",
        jsonRequest(
          "PUT",
          { username: `recipient_${suffix}`, firstName: "Pilot", lastName: "Recipient" },
          recipient.accessToken,
        ),
      ),
    ]);

    const registrationWallet = async (accessToken: string): Promise<WalletResult> => {
      const wallets = await request<WalletResult[]>(baseUrl, "/v1/wallets/me", {
        headers: { authorization: `Bearer ${accessToken}` },
      });
      assert.equal(wallets.length, 1);
      const wallet = wallets[0];
      assert.ok(wallet !== undefined);
      assert.equal(wallet.type, "MAIN");
      assert.equal(wallet.status, "PENDING");
      assert.equal(wallet.currencyCode, "XOF");
      assert.equal(wallet.countryCode, "ML");
      assert.equal(wallet.environment, "test");
      return wallet;
    };
    const [senderWallet, recipientWallet] = await Promise.all([
      registrationWallet(sender.accessToken),
      registrationWallet(recipient.accessToken),
    ]);

    await prisma.$transaction([
      prisma.wallet.update({
        where: { id: senderWallet.id },
        data: { status: "ACTIVE", verificationLevel: "VERIFIED" },
      }),
      prisma.wallet.update({
        where: { id: recipientWallet.id },
        data: { status: "ACTIVE", verificationLevel: "VERIFIED" },
      }),
      prisma.kycProfile.create({
        data: {
          userId: sender.userId,
          countryCode: "ML",
          level: "LEVEL_1",
          requestedLevel: "LEVEL_1",
          status: "APPROVED",
        },
      }),
      prisma.kycProfile.create({
        data: {
          userId: recipient.userId,
          countryCode: "ML",
          level: "LEVEL_1",
          requestedLevel: "LEVEL_1",
          status: "APPROVED",
        },
      }),
    ]);

    for (const [wallet, owner, other] of [
      [senderWallet, sender, recipient],
      [recipientWallet, recipient, sender],
    ] as const) {
      const path = `/v1/client/cash/wallets/${wallet.id}/agents`;
      const own = await request<{ wallet: { id: string } }>(baseUrl, path, {
        headers: { authorization: `Bearer ${owner.accessToken}` },
      });
      assert.equal(own.wallet.id, wallet.id);
      await request(
        baseUrl,
        path,
        { headers: { authorization: `Bearer ${other.accessToken}` } },
        404,
      );
    }

    await prisma.capabilityDefinition.create({
      data: {
        key: "budgets",
        domain: "budget",
        description: "Isolated HTTP ownership pilot",
        criticality: "LOW",
        status: "PUBLISHED",
        defaultMode: "ENABLED",
        defaultBackendEnabled: true,
        defaultVisible: true,
        defaultServicingEnabled: true,
      },
    });
    const exportBudgets: { id: string; owner: AuthResult; other: AuthResult }[] = [];
    for (const [owner, other] of [
      [sender, recipient],
      [recipient, sender],
    ] as const) {
      const budget = await prisma.clientBudget.create({
        data: {
          ownerUserId: owner.userId,
          walletId: owner.userId === sender.userId ? senderWallet.id : recipientWallet.id,
          title: `Pilot budget ${suffix}`,
          scope: "PERIOD",
          currencyCode: "XOF",
          limitAmount: 1000n,
          periodStart: new Date("2026-01-01T00:00:00Z"),
          periodEnd: new Date("2026-01-31T23:59:59Z"),
        },
      });
      exportBudgets.push({ id: budget.id, owner, other });
      for (const [view, unavailableMessage] of [
        ["settings", "Budget is not available"],
        ["history", "Budget is not available"],
        ["expenses", "Budget is not available"],
        ["forecast", "Budget forecast is not available"],
        ["comparison", "Budget comparison is not available"],
        ["alerts", "Budget is not available"],
      ] as const) {
        const path = `/v1/budgets/${budget.id}/${view}`;
        await request(baseUrl, path, {
          headers: { authorization: `Bearer ${owner.accessToken}` },
        });
        const denial = await request<{ message: string }>(
          baseUrl,
          path,
          { headers: { authorization: `Bearer ${other.accessToken}` } },
          409,
        );
        assert.equal(denial.message, unavailableMessage);
      }
      const settingsPath = `/v1/budgets/${budget.id}/settings`;
      const change = {
        expectedRevision: budget.settingsRevision,
        title: `Updated budget ${suffix}`,
        limitAmount: "1250",
      };
      const denial = await request<{ message: string }>(
        baseUrl,
        settingsPath,
        jsonRequest("POST", change, other.accessToken),
        409,
      );
      assert.equal(denial.message, "Budget is not available");
      const unchanged = await prisma.clientBudget.findUniqueOrThrow({ where: { id: budget.id } });
      assert.equal(unchanged.title, budget.title);
      assert.equal(unchanged.limitAmount, budget.limitAmount);
      assert.equal(unchanged.settingsRevision, budget.settingsRevision);

      const updated = await request<{ title: string; limitAmount: string; revision: number }>(
        baseUrl,
        settingsPath,
        jsonRequest("POST", change, owner.accessToken),
        201,
      );
      assert.equal(updated.title, change.title);
      assert.equal(updated.limitAmount, change.limitAmount);
      assert.equal(updated.revision, budget.settingsRevision + 1);
      const alertsPath = `/v1/budgets/${budget.id}/alerts`;
      const alertState = () =>
        prisma.clientBudget.findUniqueOrThrow({
          where: { id: budget.id },
          select: { alertThresholds: true, alertOnExceeded: true, alertRevision: true },
        });
      const originalAlerts = await alertState();
      const alertChange = {
        expectedRevision: originalAlerts.alertRevision,
        thresholds: [60, 90],
        exceeded: false,
      };
      const alertDenial = await request<{ message: string }>(
        baseUrl,
        alertsPath,
        jsonRequest("POST", alertChange, other.accessToken),
        409,
      );
      assert.equal(alertDenial.message, "Budget is not available");
      assert.deepEqual(await alertState(), originalAlerts);
      await request(baseUrl, alertsPath, jsonRequest("POST", alertChange, owner.accessToken), 201);
      const changedAlerts = await alertState();
      assert.deepEqual(changedAlerts, {
        alertThresholds: [60, 90],
        alertOnExceeded: false,
        alertRevision: originalAlerts.alertRevision + 1,
      });
      await request(baseUrl, alertsPath, jsonRequest("POST", alertChange, owner.accessToken), 201);
      assert.deepEqual(await alertState(), changedAlerts);
      const statusPath = `/v1/budgets/${budget.id}/status`;
      const auditWhere = {
        targetType: "client_budget",
        targetId: budget.id,
        action: "budget.status.changed",
      };
      const auditCount = await prisma.accessAudit.count({ where: auditWhere });
      const beforeStatus = await prisma.clientBudget.findUniqueOrThrow({
        where: { id: budget.id },
      });
      const deniedStatus = await request<{ message: string }>(
        baseUrl,
        statusPath,
        jsonRequest("POST", { status: "PAUSED" }, other.accessToken),
        409,
      );
      assert.equal(deniedStatus.message, "Budget status cannot transition");
      assert.deepEqual(
        await prisma.clientBudget.findUniqueOrThrow({ where: { id: budget.id } }),
        beforeStatus,
      );
      assert.equal(await prisma.accessAudit.count({ where: auditWhere }), auditCount);
      const pause = () =>
        request<{ status: string }>(
          baseUrl,
          statusPath,
          jsonRequest("POST", { status: "PAUSED" }, owner.accessToken),
          201,
        );
      assert.equal((await pause()).status, "PAUSED");
      const paused = await prisma.clientBudget.findUniqueOrThrow({ where: { id: budget.id } });
      assert.equal((await pause()).status, "PAUSED");
      assert.deepEqual(
        await prisma.clientBudget.findUniqueOrThrow({ where: { id: budget.id } }),
        paused,
      );
      assert.equal(await prisma.accessAudit.count({ where: auditWhere }), auditCount + 1);
      await request(
        baseUrl,
        statusPath,
        jsonRequest("POST", { status: "ACTIVE" }, owner.accessToken),
        201,
      );
    }

    const cashLimitRule = await prisma.cashLimitRule.create({
      data: {
        publicReference: `lim_pilot_${suffix}`,
        operationType: "DEPOSIT",
        status: "ACTIVE",
        countryCode: "ML",
        currencyCode: "XOF",
        environment: "test",
        ruleVersion: 1,
        minimumAmount: 1n,
        maximumAmount: 100n,
        dailyAmountLimit: 100n,
        dailyCountLimit: 2,
        timeZone: "Africa/Bamako",
        effectiveFrom: new Date(Date.now() - 60_000),
        reason: "Isolated concurrency test",
        createdByUserId: sender.userId,
        approvedByUserId: recipient.userId,
        approvedAt: new Date(),
      },
    });
    const concurrentConsumptions = await Promise.allSettled([
      prisma.$transaction((database) =>
        consumeCashDailyLimit(database, cashLimitRule, senderWallet.id, 80n),
      ),
      prisma.$transaction((database) =>
        consumeCashDailyLimit(database, cashLimitRule, senderWallet.id, 80n),
      ),
    ]);
    assert.equal(
      concurrentConsumptions.filter((result) => result.status === "fulfilled").length,
      1,
    );
    assert.equal(concurrentConsumptions.filter((result) => result.status === "rejected").length, 1);
    const dailyCounter = await prisma.cashLimitCounter.findFirstOrThrow({
      where: { walletId: senderWallet.id, operationType: "DEPOSIT" },
    });
    assert.equal(dailyCounter.consumedAmount, 80n);
    assert.equal(dailyCounter.consumedCount, 1);

    await assert.rejects(
      prisma.$transaction(async (database) => {
        await consumeCashDailyLimit(database, cashLimitRule, senderWallet.id, 10n);
        throw new Error("Simulated downstream Ledger failure");
      }),
      /Simulated downstream Ledger failure/,
    );
    const counterAfterRollback = await prisma.cashLimitCounter.findUniqueOrThrow({
      where: {
        walletId_operationType_countryCode_currencyCode_environment_windowDate: {
          walletId: senderWallet.id,
          operationType: "DEPOSIT",
          countryCode: "ML",
          currencyCode: "XOF",
          environment: "test",
          windowDate: dailyCounter.windowDate,
        },
      },
    });
    assert.equal(counterAfterRollback.consumedAmount, 80n);
    assert.equal(counterAfterRollback.consumedCount, 1);

    const pilotCashAgent = await prisma.cashAgent.create({
      data: {
        publicReference: `agt_pilot_${suffix}`,
        ownerUserId: recipient.userId,
        status: "ACTIVE",
        countryCode: "ML",
        environment: "test",
        activatedAt: new Date(),
      },
    });
    const withdrawalAuthorization = await prisma.cashWithdrawalAuthorization.create({
      data: {
        cashAgentId: pilotCashAgent.id,
        customerWalletId: senderWallet.id,
        customerUserId: sender.userId,
        tokenHash: randomUUID().replaceAll("-", "").padEnd(64, "0"),
        amount: 10n,
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const withdrawalAuthorizationPath = `/v1/client/cash/withdrawal-authorizations/${withdrawalAuthorization.id}`;
    const ownedAuthorization = await request<{ authorizationId: string; amount: string }>(
      baseUrl,
      withdrawalAuthorizationPath,
      { headers: senderHeaders },
    );
    assert.equal(ownedAuthorization.authorizationId, withdrawalAuthorization.id);
    assert.equal(ownedAuthorization.amount, withdrawalAuthorization.amount.toString());
    const foreignAuthorization = await request<{ message: string }>(
      baseUrl,
      withdrawalAuthorizationPath,
      { headers: recipientHeaders },
      404,
    );
    assert.equal(foreignAuthorization.message, "Withdrawal authorization not found");

    const authorizationClaims = await Promise.all([
      prisma.$transaction((database) =>
        database.cashWithdrawalAuthorization.updateMany({
          where: { id: withdrawalAuthorization.id, status: "ACTIVE" },
          data: { status: "CONSUMED", consumedAt: new Date() },
        }),
      ),
      prisma.$transaction((database) =>
        database.cashWithdrawalAuthorization.updateMany({
          where: { id: withdrawalAuthorization.id, status: "ACTIVE" },
          data: { status: "CONSUMED", consumedAt: new Date() },
        }),
      ),
    ]);
    assert.deepEqual(authorizationClaims.map((claim) => claim.count).sort(), [0, 1]);
    assert.equal(
      await prisma.cashWithdrawalAuthorization.count({
        where: { id: withdrawalAuthorization.id, status: "CONSUMED" },
      }),
      1,
    );

    const fundingInput = {
      publicReference: `led_acc_pilot_${suffix}`,
      ownerType: "MANSA",
      ownerId: "PILOT",
      type: "ASSET",
      subtype: "PILOT_FUNDING",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      normalBalance: "DEBIT",
      reason: "Isolated technical pilot funding",
    };
    await request(
      baseUrl,
      "/v1/ledger/accounts",
      jsonRequest("POST", fundingInput, sender.accessToken),
      403,
    );
    const bindingPath = "/v1/transfers/pricing/internal-transfer/ledger-binding";
    await grantPermissions(
      prisma,
      sender.userId,
      ["transfer.pricing.manage"],
      `PRICING_MFA_${suffix}`,
    );
    const beforeMfa = await rawRequest(
      baseUrl,
      bindingPath,
      jsonRequest("POST", {}, sender.accessToken),
    );
    assert.equal(beforeMfa.status, 403);
    assert.match(JSON.stringify(beforeMfa.payload), /Multi-factor authentication is required/u);
    // Model verified sessions in the disposable database, not in application code.
    const elevated = await prisma.userSession.updateMany({
      where: { userId: { in: [sender.userId, recipient.userId] }, status: "ACTIVE" },
      data: { authenticationAssurance: "MFA", mfaVerifiedAt: new Date() },
    });
    assert.equal(elevated.count, 2);
    // Intentionally invalid body: prove the guards allow this actor, without writing a binding.
    await request(baseUrl, bindingPath, jsonRequest("POST", {}, sender.accessToken), 400);

    await Promise.all(
      [sender, recipient].map((actor, index) =>
        grantPermissions(
          prisma,
          actor.userId,
          ["budget.export.self"],
          `BUDGET_EXPORT_${index}_${suffix}`,
        ),
      ),
    );
    for (const budget of exportBudgets) {
      const where = { action: "budget.exported", targetType: "client_budget", targetId: budget.id };
      for (const [format, contentType] of [
        ["csv", "text/csv"],
        ["pdf", "application/pdf"],
      ] as const) {
        const path = `/v1/budgets/${budget.id}/${format}`;
        const before = await prisma.accessAudit.count({ where });
        const denied = await request<{ message: string }>(
          baseUrl,
          path,
          { headers: { authorization: `Bearer ${budget.other.accessToken}` } },
          409,
        );
        assert.equal(denied.message, "Budget export source is not available");
        assert.equal(await prisma.accessAudit.count({ where }), before);
        const response = await fetch(`${baseUrl}${path}`, {
          headers: { authorization: `Bearer ${budget.owner.accessToken}` },
        });
        assert.equal(
          response.status,
          200,
          `GET ${path}: ${response.status === 200 ? "OK" : await response.text()}`,
        );
        assert.ok(response.headers.get("content-type")?.startsWith(contentType));
        assert.match(response.headers.get("content-disposition") ?? "", /^attachment;/);
        const bytes = Buffer.from(await response.arrayBuffer());
        assert.ok(bytes.length > 0);
        if (format === "pdf") assert.equal(bytes.subarray(0, 5).toString("ascii"), "%PDF-");
        assert.equal(await prisma.accessAudit.count({ where }), before + 1);
      }
    }

    const cashRegister = await prisma.cashAgentCashRegister.create({
      data: {
        publicReference: `reg_pilot_${suffix}`,
        cashAgentId: pilotCashAgent.id,
        currencyCode: "XOF",
        openingAmount: 0n,
        theoreticalAmount: 0n,
        openedByUserId: recipient.userId,
      },
    });
    const deposit = await prisma.cashDeposit.create({
      data: {
        publicReference: `dep_pilot_${suffix}`,
        cashAgentId: pilotCashAgent.id,
        cashRegisterId: cashRegister.id,
        customerWalletId: senderWallet.id,
        initiatedByUserId: recipient.userId,
        amount: 10n,
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
        idempotencyKey: `pilot-deposit-${suffix}`,
        requestHash: "0".repeat(64),
        description: "Synthetic deposit for Cash ownership checks",
      },
    });
    const receipt = await prisma.cashReceipt.create({
      data: {
        publicReference: `receipt_pilot_${suffix}`,
        verificationCode: randomBytes(32).toString("base64url"),
        operationType: "DEPOSIT",
        cashAgentId: pilotCashAgent.id,
        customerUserId: sender.userId,
        cashDepositId: deposit.id,
        amount: 10n,
        feeAmount: 0n,
        agentCommissionAmount: 0n,
        customerAmount: 10n,
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
      },
    });
    const receiptPath = `/v1/client/cash/receipts/${receipt.id}`;
    const ownedReceipt = await request<{ id: string; amount: string }>(baseUrl, receiptPath, {
      headers: senderHeaders,
    });
    assert.equal(ownedReceipt.id, receipt.id);
    assert.equal(ownedReceipt.amount, "10");
    const publicCashReceipt = await fetch(
      `${baseUrl}/v1/cash-receipts/verify/${receipt.verificationCode}`,
    );
    assert.equal(publicCashReceipt.status, 200);
    assert.equal(publicCashReceipt.headers.get("cache-control"), "private, no-store");
    await publicCashReceipt.arrayBuffer();
    const receiptDenial = await request<{ message: string }>(
      baseUrl,
      receiptPath,
      { headers: recipientHeaders },
      404,
    );
    assert.equal(receiptDenial.message, "Cash receipt not found");

    const withdrawal = await prisma.cashWithdrawal.create({
      data: {
        authorizationId: withdrawalAuthorization.id,
        publicReference: `wdr_pilot_${suffix}`,
        cashAgentId: pilotCashAgent.id,
        cashRegisterId: cashRegister.id,
        customerWalletId: senderWallet.id,
        initiatedByUserId: recipient.userId,
        amount: 10n,
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
        idempotencyKey: `pilot-withdrawal-${suffix}`,
        requestHash: "0".repeat(64),
        description: "Synthetic withdrawal for Cash ownership checks",
      },
    });
    for (const [operation, categoryCode] of [
      [deposit, "cash_deposit_dispute"],
      [withdrawal, "cash_withdrawal_dispute"],
    ] as const) {
      const disputePath = `/v1/client/cash/transactions/${operation.id}/disputes`;
      const dispute = { reason: "Synthetic dispute for Cash ownership checks" };
      const where = { correlationId: operation.publicReference };
      const denied = await request<{ message: string }>(
        baseUrl,
        disputePath,
        jsonRequest("POST", dispute, recipient.accessToken),
        404,
      );
      assert.equal(denied.message, "Cash transaction not found");
      assert.equal(await prisma.supportTicket.count({ where }), 0);
      const open = () =>
        request<{ id: string }>(
          baseUrl,
          disputePath,
          jsonRequest("POST", dispute, sender.accessToken),
          201,
        );
      const owned = await open();
      const ticket = await prisma.supportTicket.findUniqueOrThrow({ where: { id: owned.id } });
      assert.equal(ticket.requesterUserId, sender.userId);
      assert.equal(ticket.correlationId, operation.publicReference);
      assert.equal(ticket.categoryCode, categoryCode);
      assert.equal((await open()).id, owned.id);
      assert.equal(await prisma.supportTicket.count({ where }), 1);
    }

    const cancellableAuthorization = await prisma.cashWithdrawalAuthorization.create({
      data: {
        cashAgentId: pilotCashAgent.id,
        customerWalletId: senderWallet.id,
        customerUserId: sender.userId,
        tokenHash: randomUUID().replaceAll("-", "").padEnd(64, "0"),
        amount: 10n,
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
        expiresAt: new Date(Date.now() + 300_000),
      },
    });
    const cancelPath = `/v1/client/cash/withdrawal-authorizations/${cancellableAuthorization.id}/cancel`;
    const deniedCancellation = await request<{ message: string }>(
      baseUrl,
      cancelPath,
      jsonRequest("POST", {}, recipient.accessToken),
      404,
    );
    assert.equal(deniedCancellation.message, "Withdrawal authorization not found");
    const readCancellationStatus = async () =>
      (
        await prisma.cashWithdrawalAuthorization.findUniqueOrThrow({
          where: { id: cancellableAuthorization.id },
          select: { status: true },
        })
      ).status;
    assert.equal(await readCancellationStatus(), "ACTIVE");
    const cancelled = await request<{ authorizationId: string; status: string }>(
      baseUrl,
      cancelPath,
      jsonRequest("POST", {}, sender.accessToken),
      201,
    );
    assert.equal(cancelled.authorizationId, cancellableAuthorization.id);
    assert.equal(cancelled.status, "CANCELLED");
    assert.equal(await readCancellationStatus(), "CANCELLED");

    const fundingAccount = await request<LedgerAccountResult>(
      baseUrl,
      "/v1/ledger/accounts",
      jsonRequest("POST", fundingInput, sender.accessToken),
      201,
    );
    // Both sessions now satisfy MFA; these denials must come from authorization.
    const ledgerAccountPath = `/v1/ledger/accounts/${fundingAccount.id}`;
    await request(baseUrl, ledgerAccountPath, { headers: senderHeaders });
    for (const path of [
      "/v1/ledger/accounts",
      ledgerAccountPath,
      `${ledgerAccountPath}/balance`,
      `${ledgerAccountPath}/entries`,
      `/v1/ledger/transactions/${randomUUID()}`,
      "/v1/ledger/audit",
    ]) {
      await request(baseUrl, path, { headers: recipientHeaders }, 403);
    }
    for (const [path, body] of [
      ["/v1/ledger/accounts", fundingInput],
      ["/v1/ledger/transactions", {}],
      ["/v1/transfers/pricing/internal-transfer/ledger-binding", {}],
      ["/v1/merchant/orders/stock-reservations/expire-due", { limit: 1 }],
    ] as const) {
      await request(baseUrl, path, jsonRequest("POST", body, recipient.accessToken), 403);
    }

    await request(
      baseUrl,
      "/v1/ledger/transactions",
      jsonRequest(
        "POST",
        {
          journalCode: "GENERAL",
          type: "PILOT_FUNDING",
          businessReference: `pilot-funding-${suffix}`,
          idempotencyKey: `pilot-funding-${suffix}`,
          currencyCode: "XOF",
          countryCode: "ML",
          environment: "test",
          description: "Isolated technical pilot funding",
          source: "p0-technical-pilot",
          effectiveAt: new Date().toISOString(),
          entries: [
            {
              accountId: fundingAccount.id,
              direction: "DEBIT",
              amount: "1000",
              label: "Pilot funding source",
            },
            {
              accountId: senderWallet.ledgerAccountId,
              direction: "CREDIT",
              amount: "1000",
              label: "Pilot sender funding",
            },
          ],
        },
        sender.accessToken,
      ),
      201,
    );

    const pilotContext = { countryCode: "ML", currencyCode: "XOF", environment: "test" };
    const organization = await prisma.organization.create({
      data: {
        publicReference: `org_pilot_${suffix}`,
        legalName: "Isolated technical pilot",
        displayName: "Isolated technical pilot",
        countryCode: "ML",
        defaultCurrency: "XOF",
        environment: "test",
      },
    });
    const operating = await prisma.payOperatingContext.create({
      data: {
        ...pilotContext,
        organizationId: organization.id,
        mansaLegalEntityId: "pilot_mansa",
        merchantLegalEntityId: "pilot_merchant",
        allowedPaymentMethods: ["MANSA_INTERNAL_TRANSFER"],
        status: "ACTIVE",
        policyVersion: 1,
        effectiveFrom: new Date(0),
        createdByUserId: sender.userId,
        approvedByUserId: recipient.userId,
        activatedByUserId: recipient.userId,
        lastChangeReason: "Isolated pilot configuration",
      },
    });
    const feeAccount = await prisma.ledgerAccount.create({
      data: {
        ...pilotContext,
        publicReference: `led_pilot_fees_${suffix}`,
        ownerType: "MANSA",
        ownerId: "PILOT",
        type: "REVENUE",
        subtype: "PILOT_FEES",
        normalBalance: "CREDIT",
      },
    });
    await prisma.payMethodCapability.create({
      data: {
        organizationId: organization.id,
        operatingContextId: operating.id,
        environment: "test",
        method: "MANSA_INTERNAL_TRANSFER",
        enabled: true,
        countryReady: true,
        legalReady: true,
        complianceReady: true,
        riskReady: true,
        pricingReady: true,
        providerReady: true,
        requiredTerminalCapabilities: [],
        configurationReference: "isolated_pilot",
        configurationVersion: 1,
      },
    });
    await prisma.payPricingRule.create({
      data: {
        organizationId: organization.id,
        operatingContextId: operating.id,
        environment: "test",
        method: "MANSA_INTERNAL_TRANSFER",
        status: "ACTIVE",
        version: 1,
        fixedFeeAmount: 0n,
        effectiveFrom: new Date(0),
        idempotencyKey: `pilot-pricing-${suffix}`,
        requestHash: "a".repeat(64),
        reason: "Isolated pilot pricing",
        createdByUserId: sender.userId,
        approvedByUserId: recipient.userId,
        activatedByUserId: recipient.userId,
      },
    });
    await prisma.mansaTransferPricingLedgerBinding.create({
      data: {
        operatingContextId: operating.id,
        feeRevenueLedgerAccountId: feeAccount.id,
        createdByUserId: sender.userId,
      },
    });

    const pilotP2pRule = await prisma.p2pLimitRule.create({
      data: {
        ...pilotContext,
        minimumKycLevel: "LEVEL_1",
        maximumAmount: 1000n,
        status: "ACTIVE",
        version: 1,
        effectiveFrom: new Date(0),
      },
    });

    const failedTransferKey = `pilot-transfer-rollback-${suffix}`;
    const failedPaymentKey = `transfer:${failedTransferKey}`;
    const failedLedgerKey = `payment:${failedPaymentKey}`;
    const failureFunction = `pilot_fail_transfer_${suffix}`;
    const failureTrigger = `pilot_fail_transfer_insert_${suffix}`;
    assert.match(suffix, /^[a-f0-9]{12}$/);
    await prisma.$executeRawUnsafe(`CREATE FUNCTION ${failureFunction}() RETURNS trigger AS $$
      BEGIN
        IF NEW.idempotency_key = '${failedTransferKey}' AND NEW.status = 'COMPLETED' THEN
          RAISE EXCEPTION 'pilot injected failure after Payment and Ledger posting';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql`);
    try {
      await prisma.$executeRawUnsafe(`CREATE TRIGGER ${failureTrigger}
        BEFORE INSERT ON transfers
        FOR EACH ROW EXECUTE FUNCTION ${failureFunction}()`);
      try {
        await request<unknown>(
          baseUrl,
          "/v1/transfers/mansa",
          jsonRequest(
            "POST",
            {
              senderWalletId: senderWallet.id,
              recipientHandle: `recipient_${suffix}`,
              amount: "125",
              currencyCode: "XOF",
              countryCode: "ML",
              environment: "test",
              idempotencyKey: failedTransferKey,
              message: "Injected PostgreSQL rollback pilot",
            },
            sender.accessToken,
            failedTransferKey,
          ),
          500,
        );
      } finally {
        await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS ${failureTrigger} ON transfers`);
      }
    } finally {
      await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${failureFunction}()`);
    }

    const rolledBackPayments = await prisma.payment.findMany({
      where: { environment: "test", idempotencyKey: failedPaymentKey },
      select: { id: true },
    });
    const rolledBackLedgerTransactions = await prisma.ledgerTransaction.findMany({
      where: { environment: "test", idempotencyKey: failedLedgerKey },
      select: { id: true },
    });
    assert.equal(
      await prisma.transfer.count({
        where: { environment: "test", idempotencyKey: failedTransferKey },
      }),
      0,
    );
    assert.equal(rolledBackPayments.length, 0);
    assert.equal(rolledBackLedgerTransactions.length, 0);
    const failedTransferKeyHash = createHash("sha256").update(failedTransferKey).digest("hex");
    const rollbackReservations = await prisma.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM financial_idempotency_records
      WHERE user_id = ${sender.userId}::uuid AND route = 'POST /v1/transfers/mansa'
        AND key_hash = ${failedTransferKeyHash}
    `;
    assert.equal(rollbackReservations[0]?.count, 0);
    assert.equal(
      await prisma.ledgerEntry.count({
        where: { transaction: { environment: "test", idempotencyKey: failedLedgerKey } },
      }),
      0,
    );
    assert.equal(
      await prisma.ledgerAudit.count({
        where: { transaction: { environment: "test", idempotencyKey: failedLedgerKey } },
      }),
      0,
    );
    assert.equal(
      await prisma.paymentAudit.count({
        where: { payment: { environment: "test", idempotencyKey: failedPaymentKey } },
      }),
      0,
    );
    assert.equal(
      await prisma.transferAudit.count({
        where: { transfer: { environment: "test", idempotencyKey: failedTransferKey } },
      }),
      0,
    );
    const [senderBalanceAfterRollback, recipientBalanceAfterRollback] = await Promise.all([
      request<BalanceResult>(baseUrl, `/v1/wallets/me/${senderWallet.id}/balance`, {
        headers: { authorization: `Bearer ${sender.accessToken}` },
      }),
      request<BalanceResult>(baseUrl, `/v1/wallets/me/${recipientWallet.id}/balance`, {
        headers: { authorization: `Bearer ${recipient.accessToken}` },
      }),
    ]);
    assert.equal(senderBalanceAfterRollback.accountingBalance, "1000");
    assert.equal(recipientBalanceAfterRollback.accountingBalance, "0");

    const transferInput = {
      senderWalletId: senderWallet.id,
      recipientHandle: `recipient_${suffix}`,
      amount: "250",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      idempotencyKey: `pilot-transfer-${suffix}`,
      message: "P0 technical pilot",
    };
    await request(
      baseUrl,
      "/v1/transfers/mansa",
      jsonRequest("POST", transferInput, sender.accessToken),
      400,
    );
    const firstTransfer = await request<TransferResult>(
      baseUrl,
      "/v1/transfers/mansa",
      jsonRequest("POST", transferInput, sender.accessToken, transferInput.idempotencyKey),
      201,
    );
    const replayedTransfer = await request<TransferResult>(
      baseUrl,
      "/v1/transfers/mansa",
      jsonRequest("POST", transferInput, sender.accessToken, transferInput.idempotencyKey),
      201,
    );
    assert.equal(firstTransfer.id, replayedTransfer.id);
    assert.equal(firstTransfer.status, "COMPLETED");
    assert.equal(firstTransfer.amount, "250");
    for (let replay = 0; replay < 5; replay++) {
      assert.deepEqual(
        await request(
          baseUrl,
          "/v1/transfers/mansa",
          jsonRequest("POST", transferInput, sender.accessToken, transferInput.idempotencyKey),
          201,
        ),
        firstTransfer,
      );
    }

    await request<unknown>(
      baseUrl,
      "/v1/transfers/mansa",
      jsonRequest(
        "POST",
        { ...transferInput, amount: "251" },
        sender.accessToken,
        transferInput.idempotencyKey,
      ),
      409,
    );

    const [senderBalance, recipientBalance] = await Promise.all([
      request<BalanceResult>(baseUrl, `/v1/wallets/me/${senderWallet.id}/balance`, {
        headers: { authorization: `Bearer ${sender.accessToken}` },
      }),
      request<BalanceResult>(baseUrl, `/v1/wallets/me/${recipientWallet.id}/balance`, {
        headers: { authorization: `Bearer ${recipient.accessToken}` },
      }),
    ]);
    assert.equal(senderBalance.accountingBalance, "750");
    assert.equal(recipientBalance.accountingBalance, "250");
    const recoverTransferInput = {
      ...transferInput,
      amount: "125",
      idempotencyKey: failedTransferKey,
      message: "Injected PostgreSQL rollback pilot",
    };
    const recoverTransfer = () =>
      request<TransferResult>(
        baseUrl,
        "/v1/transfers/mansa",
        jsonRequest("POST", recoverTransferInput, sender.accessToken, failedTransferKey),
        201,
      );
    const recoveredTransfer = await recoverTransfer();
    assert.equal(recoveredTransfer.status, "COMPLETED");
    assert.equal(recoveredTransfer.amount, "125");
    for (let replay = 0; replay < 5; replay++)
      assert.deepEqual(await recoverTransfer(), recoveredTransfer);
    const [recoveredSenderBalance, recoveredRecipientBalance] = await Promise.all([
      request<BalanceResult>(baseUrl, `/v1/wallets/me/${senderWallet.id}/balance`, {
        headers: senderHeaders,
      }),
      request<BalanceResult>(baseUrl, `/v1/wallets/me/${recipientWallet.id}/balance`, {
        headers: recipientHeaders,
      }),
    ]);
    assert.equal(
      BigInt(recoveredSenderBalance.accountingBalance),
      BigInt(senderBalance.accountingBalance) - 125n,
    );
    assert.equal(
      BigInt(recoveredRecipientBalance.accountingBalance),
      BigInt(recipientBalance.accountingBalance) + 125n,
    );
    const recoveredSnapshot = await request<{ transfer: { id: string; status: string } }>(
      baseUrl,
      "/v1/transfers/mansa/reconcile",
      jsonRequest("POST", recoverTransferInput, sender.accessToken),
      201,
    );
    assert.equal(recoveredSnapshot.transfer.id, recoveredTransfer.id);
    assert.equal(recoveredSnapshot.transfer.status, "COMPLETED");
    assert.equal(
      await prisma.transfer.count({
        where: {
          environment: "test",
          initiatedByUserId: sender.userId,
          idempotencyKey: failedTransferKey,
        },
      }),
      1,
    );
    assert.equal(
      await prisma.payment.count({
        where: {
          environment: "test",
          initiatedByUserId: sender.userId,
          idempotencyKey: failedPaymentKey,
        },
      }),
      1,
    );
    assert.equal(
      await prisma.ledgerTransaction.count({
        where: {
          environment: "test",
          createdByUserId: sender.userId,
          idempotencyKey: failedLedgerKey,
        },
      }),
      1,
    );

    const recipientMerchant = await prisma.merchantProfile.create({
      data: {
        publicReference: `mrc_pilot_${suffix}`,
        ownerUserId: recipient.userId,
        settlementWalletId: recipientWallet.id,
        status: "ACTIVE",
        kybStatus: "APPROVED",
        tradeName: "Commerce Pilote",
        legalName: "Commerce Pilote Mansa",
        categoryCode: "PILOT",
        countryCode: "ML",
        currencyCode: "XOF",
        environment: "test",
        activatedAt: new Date(),
      },
    });
    const senderMerchant = await prisma.merchantProfile.create({
      data: {
        publicReference: `mrc_expiry_${suffix}`,
        ownerUserId: sender.userId,
        settlementWalletId: senderWallet.id,
        status: "ACTIVE",
        kybStatus: "APPROVED",
        tradeName: "Pilot Expiry A",
        legalName: "Pilot Expiry A",
        categoryCode: "PILOT",
        countryCode: "ML",
        currencyCode: "XOF",
        environment: "test",
        activatedAt: new Date(),
      },
    });
    const [reservationA, reservationB] = await Promise.all(
      [
        [sender, senderMerchant],
        [recipient, recipientMerchant],
      ].map(async ([actor, merchant], index) => {
        if (!actor || !merchant || !("userId" in actor) || !("id" in merchant))
          throw new Error("Missing pilot merchant fixture");
        const reference = `expiry_${index}_${suffix}`;
        await grantPermissions(prisma, actor.userId, ["merchant.inventory.manage"], reference);
        const organization = await prisma.organization.create({
          data: {
            publicReference: reference,
            merchantProfileId: merchant.id,
            legalName: reference,
            displayName: reference,
            countryCode: "ML",
            defaultCurrency: "XOF",
            environment: "test",
          },
        });
        const location = await prisma.inventoryLocation.create({
          data: {
            publicReference: reference,
            merchantProfileId: merchant.id,
            type: "STORE",
            name: reference,
            code: reference,
          },
        });
        const order = await prisma.merchantOrder.create({
          data: {
            publicReference: reference,
            merchantProfileId: merchant.id,
            organizationId: organization.id,
            locationId: location.id,
            idempotencyKeyHash: "0".repeat(64),
            requestHash: "0".repeat(64),
            type: "COUNTER",
            channel: "POS",
            fulfillmentMode: "IN_STORE",
            environment: "test",
            currencyCode: "XOF",
            subtotalAmount: 0n,
            totalAmount: 0n,
            createdByUserId: actor.userId,
          },
        });
        return prisma.inventoryReservation.create({
          data: {
            publicReference: reference,
            merchantProfileId: merchant.id,
            orderId: order.id,
            locationId: location.id,
            idempotencyKeyHash: "0".repeat(64),
            requestHash: "0".repeat(64),
            createdByUserId: actor.userId,
            expiresAt: new Date(Date.now() - 60_000),
          },
        });
      }),
    );
    assert.ok(reservationA && reservationB);
    const expire = (actor: AuthResult) =>
      request<{ expiredReferences: string[] }>(
        baseUrl,
        "/v1/merchant/orders/stock-reservations/expire-due",
        {
          ...jsonRequest("POST", { limit: 10 }, actor.accessToken),
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${actor.accessToken}`,
            "idempotency-key": `expiry-${suffix}`,
          },
        },
        201,
      );
    const expiryA = await expire(sender);
    assert.deepEqual(expiryA.expiredReferences, [reservationA.publicReference]);
    assert.deepEqual(await expire(sender), expiryA);
    const untouchedB = await prisma.inventoryReservation.findUniqueOrThrow({
      where: { id: reservationB.id },
    });
    assert.equal(untouchedB.status, "ACTIVE");
    assert.equal(untouchedB.version, reservationB.version);
    assert.deepEqual((await expire(recipient)).expiredReferences, [reservationB.publicReference]);

    const qr = await request<MerchantQrResult>(
      baseUrl,
      "/v1/merchants/me/qr/dynamic",
      jsonRequest(
        "POST",
        {
          amount: "100",
          transactionReference: `pilot-qr-${suffix}`,
          expirationSeconds: 300,
        },
        recipient.accessToken,
      ),
      201,
    );
    const qrPaymentInput = (idempotencyKey: string) => ({
      payerWalletId: senderWallet.id,
      qrPayload: qr.qrPayload,
      idempotencyKey,
      description: "Concurrent pilot QR payment",
    });
    const qrOptions = (body: ReturnType<typeof qrPaymentInput>) => ({
      ...jsonRequest("POST", body, sender.accessToken),
      headers: {
        ...senderHeaders,
        "content-type": "application/json",
        "idempotency-key": body.idempotencyKey,
      },
    });
    await request(
      baseUrl,
      "/v1/payments/qr",
      jsonRequest("POST", qrPaymentInput(`missing-header-${suffix}`), sender.accessToken),
      400,
    );
    const attempts = await Promise.all([
      rawRequest(
        baseUrl,
        "/v1/payments/qr",
        qrOptions(qrPaymentInput(`pilot-qr-payment-a-${suffix}`)),
      ),
      rawRequest(
        baseUrl,
        "/v1/payments/qr",
        qrOptions(qrPaymentInput(`pilot-qr-payment-b-${suffix}`)),
      ),
    ]);
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 409]);
    const successful = attempts.find(({ status }) => status === 201);
    if (successful === undefined) assert.fail("One QR payment must succeed");
    const successfulPayload = successful.payload as QrPaymentResult;
    const successfulInput = qrPaymentInput(
      successful === attempts[0] ? `pilot-qr-payment-a-${suffix}` : `pilot-qr-payment-b-${suffix}`,
    );
    const replayedQrPayment = await request<QrPaymentResult>(
      baseUrl,
      "/v1/payments/qr",
      qrOptions(successfulInput),
      201,
    );
    assert.equal(replayedQrPayment.id, successfulPayload.id);
    assert.equal(replayedQrPayment.receiptReference, successfulPayload.receiptReference);
    for (let replay = 0; replay < 5; replay++) {
      assert.deepEqual(
        await request(baseUrl, "/v1/payments/qr", qrOptions(successfulInput), 201),
        successfulPayload,
      );
    }
    await request(
      baseUrl,
      "/v1/payments/qr",
      qrOptions({ ...successfulInput, description: "Different description" }),
      409,
    );
    const persistedQr = await prisma.merchantQrCode.findUniqueOrThrow({
      where: { publicReference: qr.qrReference },
      include: { payment: { include: { receipt: true } } },
    });
    assert.equal(persistedQr.status, "CONSUMED");
    const persistedPayment = persistedQr.payment;
    if (persistedPayment === null) assert.fail("Consumed QR must reference a payment");
    const persistedReceipt = persistedPayment.receipt;
    if (persistedReceipt === null) assert.fail("QR payment must reference a receipt");
    assert.equal(persistedPayment.status, "COMPLETED");
    assert.equal(persistedReceipt.publicReference, successfulPayload.receiptReference);
    const publicReceiptPath = "/v1/payments/qr-receipts/verify";
    for (const code of ["invalid-code", randomBytes(32).toString("base64url")]) {
      const missing = await request<{ message: string }>(
        baseUrl,
        `${publicReceiptPath}/${code}`,
        {},
        404,
      );
      assert.equal(missing.message, "Payment receipt not found");
    }
    const publicResponse = await fetch(
      `${baseUrl}${publicReceiptPath}/${persistedReceipt.verificationCode}`,
    );
    assert.equal(publicResponse.status, 200);
    assert.equal(publicResponse.headers.get("cache-control"), "private, no-store");
    const publicVerification = (await publicResponse.json()) as {
      verification: string;
      receipt: Record<string, unknown>;
    };
    assert.equal(publicVerification.verification, "VALID");
    assert.equal(publicVerification.receipt.reference, persistedReceipt.publicReference);
    assert.deepEqual(
      Object.keys(publicVerification.receipt).sort(),
      [
        "amount",
        "countryCode",
        "currencyCode",
        "environment",
        "feeAmount",
        "id",
        "issuedAt",
        "merchant",
        "payerMasked",
        "paymentReference",
        "paymentStatus",
        "paymentType",
        "reference",
        "status",
        "supportReference",
        "totalAmount",
        "verificationPayload",
      ].sort(),
    );
    assert.deepEqual(Object.keys(publicVerification.receipt.merchant as object).sort(), [
      "reference",
      "tradeName",
    ]);
    const observer = await register("observer");
    await Promise.all(
      [sender, recipient, observer].map((actor, index) =>
        grantPermissions(
          prisma,
          actor.userId,
          ["payment.self.read"],
          `PAYMENT_RECEIPT_${index}_${suffix}`,
        ),
      ),
    );
    const privateReceiptPath = `/v1/payments/me/receipts/${persistedReceipt.id}`;
    const observerOptions = { headers: { authorization: `Bearer ${observer.accessToken}` } };
    const paymentPath = `/v1/payments/me/${persistedPayment.id}`;
    const ownPayment = await request<{ id: string }>(baseUrl, paymentPath, {
      headers: senderHeaders,
    });
    assert.equal(ownPayment.id, persistedPayment.id);
    for (const options of [{ headers: recipientHeaders }, observerOptions]) {
      const refusal = await request<{ message: string }>(baseUrl, paymentPath, options, 404);
      assert.equal(refusal.message, "Payment not found");
    }
    for (const actor of [sender, recipient, observer]) {
      const options = { headers: { authorization: `Bearer ${actor.accessToken}` } };
      const payments = await request<{ id: string }[]>(baseUrl, "/v1/payments/me", options);
      const receipts = await request<{ id: string }[]>(
        baseUrl,
        "/v1/payments/me/receipts",
        options,
      );
      assert.equal(
        payments.some(({ id }) => id === persistedPayment.id),
        actor === sender,
      );
      assert.equal(
        receipts.some(({ id }) => id === persistedReceipt.id),
        actor !== observer,
      );
    }
    for (const path of ["/v1/payments", "/v1/payments/audit"]) {
      for (const headers of [senderHeaders, recipientHeaders]) {
        const denied = await request<{ message: string }>(baseUrl, path, { headers }, 403);
        assert.doesNotMatch(denied.message, /Multi-factor authentication is required/u);
      }
    }
    for (const path of [privateReceiptPath, `${privateReceiptPath}/pdf`]) {
      const refusal = await request<{ message: string }>(baseUrl, path, observerOptions, 404);
      assert.equal(refusal.message, "Payment receipt not found");
    }
    for (const actor of [sender, recipient]) {
      const options = { headers: { authorization: `Bearer ${actor.accessToken}` } };
      await request(baseUrl, privateReceiptPath, options);
      const pdf = await fetch(`${baseUrl}${privateReceiptPath}/pdf`, options);
      assert.equal(pdf.status, 200);
      assert.match(pdf.headers.get("content-type") ?? "", /^application\/pdf\b/);
      assert.equal(
        Buffer.from(await pdf.arrayBuffer())
          .subarray(0, 5)
          .toString("ascii"),
        "%PDF-",
      );
    }
    assert.equal(
      await prisma.payment.count({
        where: { type: "QR", merchantQrCode: { publicReference: qr.qrReference } },
      }),
      1,
    );
    assert.equal(
      await prisma.notification.count({
        where: { correlationId: persistedQr.paymentId, source: "payment-service" },
      }),
      2,
    );
    await request<unknown>(
      baseUrl,
      "/v1/merchants/me/qr",
      { headers: { authorization: `Bearer ${sender.accessToken}` } },
      403,
    );
    const merchantHistory = await request<{ status: string; paymentReference: string }[]>(
      baseUrl,
      "/v1/merchants/me/qr",
      { headers: { authorization: `Bearer ${recipient.accessToken}` } },
    );
    const historyItem = merchantHistory[0];
    if (historyItem === undefined) assert.fail("Merchant QR history must not be empty");
    assert.equal(historyItem.status, "CONSUMED");
    assert.equal(historyItem.paymentReference, persistedPayment.publicReference);
    await request<unknown>(
      baseUrl,
      `/v1/merchants/me/qr/${persistedQr.id}/cancel`,
      jsonRequest("PATCH", { reason: "Must reject consumed QR" }, recipient.accessToken),
      409,
    );

    const persistedTransfer = await prisma.transfer.findUniqueOrThrow({
      where: { id: firstTransfer.id },
      select: {
        auditEntries: { select: { action: true } },
        payment: {
          select: {
            ledgerTransactionId: true,
            auditEntries: { select: { action: true } },
            ledgerTransaction: { select: { auditEntries: { select: { action: true } } } },
          },
        },
      },
    });
    const transferPayment = persistedTransfer.payment;
    if (transferPayment === null) assert.fail("Transfer must reference its payment");
    const ledgerTransaction = transferPayment.ledgerTransaction;
    if (ledgerTransaction === null) assert.fail("Transfer payment must reference the Ledger");
    const ledgerTransactionId = transferPayment.ledgerTransactionId;
    if (ledgerTransactionId === null) assert.fail("Transfer payment must reference the Ledger");
    assert.deepEqual(
      persistedTransfer.auditEntries.map(({ action }) => action),
      ["transfer.mansa.complete"],
    );
    assert.deepEqual(
      transferPayment.auditEntries.map(({ action }) => action),
      ["payment.internal.complete"],
    );
    assert.deepEqual(
      ledgerTransaction.auditEntries.map(({ action }) => action),
      ["ledger.transaction.post"],
    );
    const entries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { transactionId: ledgerTransactionId },
      _sum: { amount: true },
    });
    const total = (direction: "DEBIT" | "CREDIT") => {
      const entry = entries.find((candidate) => candidate.direction === direction);
      return entry === undefined ? 0n : (entry._sum.amount ?? 0n);
    };
    assert.equal(total("DEBIT"), 250n);
    assert.equal(total("CREDIT"), 250n);

    const support = application.get(SupportService);
    const ticket = await support.createSelf(
      {
        productCode: "mansa.client",
        categoryCode: "assistance",
        subject: "Pilot support concurrency",
        description: "Isolated support concurrency verification",
        priority: "NORMAL",
      },
      sender.userId,
    );
    const replies = await Promise.allSettled([
      support.addSelfMessage(ticket.id, { body: "First reply", expectedVersion: 1 }, sender.userId),
      support.addSelfMessage(
        ticket.id,
        { body: "Second reply", expectedVersion: 1 },
        sender.userId,
      ),
    ]);
    assert.equal(replies.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(replies.filter((result) => result.status === "rejected").length, 1);
    for (const result of replies) {
      if (result.status === "rejected") assert.ok(result.reason instanceof ConflictException);
    }
    const afterReplies = await support.getSelf(ticket.id, sender.userId);
    assert.equal(afterReplies.version, 2);
    assert.equal(afterReplies.messages.length, 2);
    assert.equal(await prisma.supportAudit.count({ where: { ticketId: ticket.id } }), 2);

    // Keep real PostgreSQL writes, but inject an audit failure inside the same transaction.
    const auditFailure = new Error("Pilot injected support audit failure");
    type SupportDatabase = Pick<
      Prisma.TransactionClient,
      "supportTicket" | "supportMessage" | "supportAudit"
    >;
    const failingAuditClient = {
      $transaction(work: (database: SupportDatabase) => Promise<unknown>) {
        return prisma.$transaction((database) =>
          work({
            supportTicket: database.supportTicket,
            supportMessage: database.supportMessage,
            supportAudit: {
              ...database.supportAudit,
              create: () => {
                throw auditFailure;
              },
            },
          }),
        );
      },
    };
    const failingSupport = new SupportService(failingAuditClient as unknown as PrismaService);
    await assert.rejects(
      failingSupport.addSelfMessage(
        ticket.id,
        { body: "This reply must roll back", expectedVersion: 2 },
        sender.userId,
      ),
      (error: unknown) => error === auditFailure,
    );
    const afterAuditFailure = await support.getSelf(ticket.id, sender.userId);
    assert.equal(afterAuditFailure.version, 2);
    assert.deepEqual(afterAuditFailure.messages, afterReplies.messages);
    assert.equal(await prisma.supportAudit.count({ where: { ticketId: ticket.id } }), 2);

    await assert.rejects(support.getSelf(ticket.id, recipient.userId), NotFoundException);
    await assert.rejects(
      support.addSelfMessage(
        ticket.id,
        {
          body: "Another user's reply",
          expectedVersion: 2,
        },
        recipient.userId,
      ),
      ConflictException,
    );
    await prisma.supportTicket.update({ where: { id: ticket.id }, data: { status: "CLOSED" } });
    await assert.rejects(
      support.addSelfMessage(
        ticket.id,
        {
          body: "Reply after closure",
          expectedVersion: 2,
        },
        sender.userId,
      ),
      ConflictException,
    );
    const closedTicket = await support.getSelf(ticket.id, sender.userId);
    assert.equal(closedTicket.version, 2);
    assert.equal(closedTicket.messages.length, 2);
    assert.equal(await prisma.supportAudit.count({ where: { ticketId: ticket.id } }), 2);

    const operatorTicket = await support.createSelf(
      {
        productCode: "mansa.client",
        categoryCode: "assistance",
        subject: "Operator assistance",
        description: "A customer requests operator assistance",
        priority: "NORMAL",
      },
      sender.userId,
    );
    const operatorPath = `/v1/support/tickets/operations/${operatorTicket.id}`;
    const operatorHeaders = { authorization: `Bearer ${recipient.accessToken}` };
    await request<unknown>(baseUrl, operatorPath, { headers: operatorHeaders }, 403);
    await request<unknown>(
      baseUrl,
      `${operatorPath}/messages`,
      jsonRequest(
        "POST",
        { body: "Unauthorized reply", expectedVersion: 1 },
        recipient.accessToken,
      ),
      403,
    );
    await grantPermissions(
      prisma,
      recipient.userId,
      ["support.operator.read", "support.operator.reply"],
      `SUPPORT_${suffix}`,
    );
    await request<unknown>(baseUrl, operatorPath, { headers: operatorHeaders });
    await request<unknown>(
      baseUrl,
      `${operatorPath}/messages`,
      jsonRequest("POST", { body: "Operator response", expectedVersion: 1 }, recipient.accessToken),
      201,
    );
    const customerView = await support.getSelf(operatorTicket.id, sender.userId);
    assert.equal(customerView.version, 2);
    assert.equal(customerView.messages.length, 2);
    assert.ok(
      customerView.messages.some(
        (message) =>
          message.body === "Operator response" && message.authorUserId === recipient.userId,
      ),
    );
    const recoveryQr = await request<MerchantQrResult>(
      baseUrl,
      "/v1/merchants/me/qr/dynamic",
      jsonRequest(
        "POST",
        {
          amount: "1",
          transactionReference: `pilot-qr-recovery-${suffix}`,
          expirationSeconds: 300,
        },
        recipient.accessToken,
      ),
      201,
    );
    const recoveryCommand = {
      ...qrPaymentInput(`pilot-qr-recovery-key-${suffix}`),
      qrPayload: recoveryQr.qrPayload,
    };
    const recoveryHash = createHash("sha256").update(recoveryCommand.idempotencyKey).digest("hex");
    const qrFailureFunction = `pilot_qr_failure_${suffix}`;
    const qrFailureTrigger = `pilot_qr_trigger_${suffix}`;
    const qrBalance = async () => {
      const groups = await prisma.ledgerEntry.groupBy({
        by: ["direction"],
        where: { accountId: senderWallet.ledgerAccountId, status: "POSTED" },
        _sum: ledgerBalanceSum,
      });
      return ledgerBalanceAtoms(groups);
    };
    const beforeQrFailure = await qrBalance();
    await prisma.$executeRawUnsafe(`CREATE FUNCTION ${qrFailureFunction}() RETURNS trigger AS $$
      BEGIN
        IF NEW.key_hash = '${recoveryHash}' AND NEW.state = 'COMPLETED' THEN
          RAISE EXCEPTION 'pilot injected QR response commit failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql`);
    try {
      await prisma.$executeRawUnsafe(`CREATE TRIGGER ${qrFailureTrigger}
        BEFORE UPDATE ON financial_idempotency_records
        FOR EACH ROW EXECUTE FUNCTION ${qrFailureFunction}()`);
      try {
        await request(baseUrl, "/v1/payments/qr", qrOptions(recoveryCommand), 500);
        assert.equal(await qrBalance(), beforeQrFailure);
        const rolledBackQr = await prisma.merchantQrCode.findUniqueOrThrow({
          where: { publicReference: recoveryQr.qrReference },
          include: { payment: true },
        });
        assert.equal(rolledBackQr.status, "ACTIVE");
        assert.equal(rolledBackQr.payment, null);
        assert.equal(rolledBackQr.consumedAt, null);
        assert.equal(
          await prisma.ledgerTransaction.count({
            where: { idempotencyKey: `payment:${recoveryCommand.idempotencyKey}` },
          }),
          0,
        );
        assert.equal(
          await prisma.payment.count({
            where: {
              initiatedByUserId: sender.userId,
              idempotencyKey: recoveryCommand.idempotencyKey,
            },
          }),
          0,
        );
        const reservations = await prisma.$queryRaw<{ count: number }[]>`
          SELECT COUNT(*)::int AS count FROM financial_idempotency_records
          WHERE user_id = ${sender.userId}::uuid AND key_hash = ${recoveryHash}
        `;
        assert.equal(reservations[0]?.count, 0);
      } finally {
        await prisma.$executeRawUnsafe(
          `DROP TRIGGER IF EXISTS ${qrFailureTrigger} ON financial_idempotency_records`,
        );
      }
    } finally {
      await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${qrFailureFunction}()`);
    }
    const recoveredQrPayment = await request<QrPaymentResult>(
      baseUrl,
      "/v1/payments/qr",
      qrOptions(recoveryCommand),
      201,
    );
    const consumedRecoveryQr = await prisma.merchantQrCode.findUniqueOrThrow({
      where: { publicReference: recoveryQr.qrReference },
      include: { payment: { include: { receipt: true } } },
    });
    assert.equal(consumedRecoveryQr.status, "CONSUMED");
    assert.equal(consumedRecoveryQr.payment?.id, recoveredQrPayment.id);
    assert.equal(
      consumedRecoveryQr.payment?.receipt?.publicReference,
      recoveredQrPayment.receiptReference,
    );
    assert.equal(await qrBalance(), beforeQrFailure - EXACT_LEDGER_SCALE);
    assert.deepEqual(
      await request(baseUrl, "/v1/payments/qr", qrOptions(recoveryCommand), 201),
      recoveredQrPayment,
    );
    assert.equal(await qrBalance(), beforeQrFailure - EXACT_LEDGER_SCALE);

    const raceQr = await request<MerchantQrResult>(
      baseUrl,
      "/v1/merchants/me/qr/dynamic",
      jsonRequest(
        "POST",
        {
          amount: "1",
          transactionReference: `pilot-qr-race100-${suffix}`,
          expirationSeconds: 300,
        },
        recipient.accessToken,
      ),
      201,
    );
    const qrService = application.get(PaymentService);
    const beforeQrRace = await qrBalance();
    const qrRacePrefix = `pilot-qr-race100-${suffix}-`;
    const qrRace = await Promise.allSettled(
      Array.from({ length: 100 }, (_, index) => {
        const command = {
          ...qrPaymentInput(`${qrRacePrefix}${index}`),
          qrPayload: raceQr.qrPayload,
        };
        return qrService.createQrIdempotent(command, sender.userId, command.idempotencyKey);
      }),
    );
    assert.equal(qrRace.filter((result) => result.status === "fulfilled").length, 1);
    for (const result of qrRace) {
      if (result.status === "rejected")
        assert.ok(result.reason instanceof ConflictException, String(result.reason));
    }
    const qrRacePayments = await prisma.payment.findMany({
      where: { initiatedByUserId: sender.userId, idempotencyKey: { startsWith: qrRacePrefix } },
      include: { receipt: true },
    });
    assert.equal(qrRacePayments.length, 1);
    const qrRacePayment = qrRacePayments[0];
    assert.ok(qrRacePayment?.ledgerTransactionId);
    assert.equal(qrRacePayment.status, "COMPLETED");
    assert.ok(qrRacePayment.receipt);
    const raceQrState = await prisma.merchantQrCode.findUniqueOrThrow({
      where: { publicReference: raceQr.qrReference },
    });
    assert.equal(raceQrState.status, "CONSUMED");
    assert.equal(raceQrState.paymentId, qrRacePayment.id);
    assert.equal(await qrBalance(), beforeQrRace - EXACT_LEDGER_SCALE);
    const qrRaceEntries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { transactionId: qrRacePayment.ledgerTransactionId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    assert.equal(qrRaceEntries.length, 2);
    assert.equal(ledgerBalanceAtoms(qrRaceEntries), 0n);
    const replayRace = {
      ...qrPaymentInput(qrRacePayment.idempotencyKey),
      qrPayload: raceQr.qrPayload,
    };
    const raceReplay = await qrService.createQrIdempotent(
      replayRace,
      sender.userId,
      replayRace.idempotencyKey,
    );
    const winner = qrRace.find((result) => result.status === "fulfilled");
    assert.ok(winner?.status === "fulfilled");
    assert.deepEqual(raceReplay, winner.value);
    assert.equal(await qrBalance(), beforeQrRace - EXACT_LEDGER_SCALE);

    const internalInput = {
      payerWalletId: senderWallet.id,
      payeeWalletId: recipientWallet.id,
      amount: "10",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      idempotencyKey: `pilot-internal-header-${suffix}`,
      description: "P2 internal payment",
    };
    const internalPath = "/v1/payments/internal";
    await request(
      baseUrl,
      internalPath,
      jsonRequest("POST", internalInput, sender.accessToken),
      400,
    );
    const internalOptions = (body: typeof internalInput) => ({
      ...jsonRequest("POST", body, sender.accessToken),
      headers: {
        ...senderHeaders,
        "content-type": "application/json",
        "idempotency-key": body.idempotencyKey,
      },
    });
    const firstInternal = await request<Record<string, unknown>>(
      baseUrl,
      internalPath,
      internalOptions(internalInput),
      201,
    );
    for (let replay = 0; replay < 5; replay++) {
      assert.deepEqual(
        await request(baseUrl, internalPath, internalOptions(internalInput), 201),
        firstInternal,
      );
    }
    await request(baseUrl, internalPath, internalOptions({ ...internalInput, amount: "11" }), 409);
    assert.equal(
      await prisma.payment.count({
        where: { initiatedByUserId: sender.userId, idempotencyKey: internalInput.idempotencyKey },
      }),
      1,
    );
    const internalPayment = await prisma.payment.findUniqueOrThrow({
      where: { id: firstInternal.id as string },
    });
    assert.equal(internalPayment.status, "COMPLETED");
    assert.ok(internalPayment.ledgerTransactionId);
    assert.equal(
      await prisma.paymentAudit.count({
        where: { paymentId: internalPayment.id, action: "payment.internal.complete" },
      }),
      1,
    );
    const balanceAtoms = async () => {
      const groups = await prisma.ledgerEntry.groupBy({
        by: ["direction"],
        where: { accountId: senderWallet.ledgerAccountId, status: "POSTED" },
        _sum: ledgerBalanceSum,
      });
      return ledgerBalanceAtoms(groups);
    };
    const interruptedInput = { ...internalInput, idempotencyKey: `pilot-interrupted-${suffix}` };
    const interruptedHash = createHash("sha256")
      .update(interruptedInput.idempotencyKey)
      .digest("hex");
    const snapshotBeforeInterruption = await balanceAtoms();
    const interruptFunction = `pilot_response_failure_${suffix}`;
    const interruptTrigger = `pilot_response_trigger_${suffix}`;
    await prisma.$executeRawUnsafe(`CREATE FUNCTION ${interruptFunction}() RETURNS trigger AS $$
      BEGIN
        IF NEW.key_hash = '${interruptedHash}' AND NEW.state = 'COMPLETED' THEN
          RAISE EXCEPTION 'pilot injected failure before response commit';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql`);
    try {
      await prisma.$executeRawUnsafe(`CREATE TRIGGER ${interruptTrigger}
        BEFORE UPDATE ON financial_idempotency_records
        FOR EACH ROW EXECUTE FUNCTION ${interruptFunction}()`);
      try {
        await request(baseUrl, internalPath, internalOptions(interruptedInput), 500);
        assert.equal(await balanceAtoms(), snapshotBeforeInterruption);
        assert.equal(
          await prisma.payment.count({
            where: {
              initiatedByUserId: sender.userId,
              idempotencyKey: interruptedInput.idempotencyKey,
            },
          }),
          0,
        );
        assert.equal(
          await prisma.ledgerTransaction.count({
            where: { idempotencyKey: `payment:${interruptedInput.idempotencyKey}` },
          }),
          0,
        );
        const reservations = await prisma.$queryRaw<{ count: number }[]>`
          SELECT COUNT(*)::int AS count FROM financial_idempotency_records
          WHERE user_id = ${sender.userId}::uuid AND key_hash = ${interruptedHash}
        `;
        assert.equal(reservations[0]?.count, 0);
      } finally {
        await prisma.$executeRawUnsafe(
          `DROP TRIGGER IF EXISTS ${interruptTrigger} ON financial_idempotency_records`,
        );
      }
    } finally {
      await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${interruptFunction}()`);
    }
    const recovered = await request<Record<string, unknown>>(
      baseUrl,
      internalPath,
      internalOptions(interruptedInput),
      201,
    );
    assert.equal(await balanceAtoms(), snapshotBeforeInterruption - 10n * EXACT_LEDGER_SCALE);
    // Model a response lost after commit: retry the exact request, without a second debit.
    assert.deepEqual(
      await request(baseUrl, internalPath, internalOptions(interruptedInput), 201),
      recovered,
    );
    assert.equal(await balanceAtoms(), snapshotBeforeInterruption - 10n * EXACT_LEDGER_SCALE);
    const beforeConcurrent = await balanceAtoms();
    const wholeBalance = beforeConcurrent / EXACT_LEDGER_SCALE;
    assert.ok(wholeBalance > 0n);
    const paymentService = application.get(PaymentService);
    const concurrencyPrefix = `pilot-internal-race-${suffix}-`;
    const concurrentPayments = await Promise.allSettled(
      Array.from({ length: 100 }, (_, index) => {
        const body = {
          ...internalInput,
          amount: wholeBalance.toString(),
          idempotencyKey: `${concurrencyPrefix}${index}`,
        };
        return paymentService.createInternalIdempotent(body, sender.userId, body.idempotencyKey);
      }),
    );
    assert.equal(concurrentPayments.filter((result) => result.status === "fulfilled").length, 1);
    for (const result of concurrentPayments) {
      if (result.status === "rejected") {
        assert.ok(
          result.reason instanceof ConflictException ||
            result.reason instanceof BadRequestException,
          String(result.reason),
        );
      }
    }
    const afterConcurrent = await balanceAtoms();
    assert.ok(afterConcurrent >= 0n);
    assert.equal(afterConcurrent, beforeConcurrent - wholeBalance * EXACT_LEDGER_SCALE);
    const committed = await prisma.payment.findMany({
      where: {
        initiatedByUserId: sender.userId,
        idempotencyKey: { startsWith: concurrencyPrefix },
      },
    });
    assert.equal(committed.length, 1);
    assert.equal(committed[0]?.status, "COMPLETED");
    const raceEntries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { transactionId: committed[0]!.ledgerTransactionId!, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    assert.equal(ledgerBalanceAtoms(raceEntries), 0n);
    // Distinct QR codes compete for the same payer funds, independently of
    // each code's single-use constraint. Reverse payer/payee after the prior race.
    const recipientBalanceAtoms = async () => {
      const groups = await prisma.ledgerEntry.groupBy({
        by: ["direction"],
        where: { accountId: recipientWallet.ledgerAccountId, status: "POSTED" },
        _sum: ledgerBalanceSum,
      });
      return ledgerBalanceAtoms(groups);
    };
    const recipientBeforeQrRace = await recipientBalanceAtoms();
    const senderBeforeQrRace = await balanceAtoms();
    const distinctQrAmount = recipientBeforeQrRace / EXACT_LEDGER_SCALE;
    assert.ok(distinctQrAmount > 0n);
    const merchantService = application.get(MerchantService);
    const distinctQrCommands = [];
    const distinctQrReferences: string[] = [];
    const distinctPrefix = `pilot-distinct-qr-${suffix}-`;
    for (let index = 0; index < 100; index++) {
      const code = await merchantService.createDynamicQr(
        {
          amount: distinctQrAmount.toString(),
          transactionReference: `${distinctPrefix}${index}`,
          expirationSeconds: 300,
        },
        sender.userId,
      );
      distinctQrReferences.push(code.qrReference);
      distinctQrCommands.push({
        payerWalletId: recipientWallet.id,
        qrPayload: code.qrPayload,
        idempotencyKey: `${distinctPrefix}${index}`,
        description: "Distinct QR balance race",
      });
    }
    const distinctQrResults = await Promise.allSettled(
      distinctQrCommands.map((command) =>
        qrService.createQrIdempotent(command, recipient.userId, command.idempotencyKey),
      ),
    );
    assert.equal(distinctQrResults.filter((result) => result.status === "fulfilled").length, 1);
    for (const result of distinctQrResults) {
      if (result.status !== "rejected") continue;
      if (result.reason instanceof BadRequestException)
        assert.equal(result.reason.message, "Insufficient available balance");
      else assert.ok(result.reason instanceof ConflictException, String(result.reason));
    }
    const recipientAfterQrRace = await recipientBalanceAtoms();
    assert.ok(recipientAfterQrRace >= 0n);
    assert.equal(
      recipientAfterQrRace,
      recipientBeforeQrRace - distinctQrAmount * EXACT_LEDGER_SCALE,
    );
    assert.equal(await balanceAtoms(), senderBeforeQrRace + distinctQrAmount * EXACT_LEDGER_SCALE);
    const distinctPayments = await prisma.payment.findMany({
      where: {
        initiatedByUserId: recipient.userId,
        idempotencyKey: { startsWith: distinctPrefix },
      },
      include: { receipt: true },
    });
    assert.equal(distinctPayments.length, 1);
    const distinctPayment = distinctPayments[0];
    assert.ok(distinctPayment?.ledgerTransactionId);
    assert.equal(distinctPayment.status, "COMPLETED");
    assert.ok(distinctPayment.receipt);
    assert.equal(
      await prisma.merchantQrCode.count({
        where: { publicReference: { in: distinctQrReferences }, status: "CONSUMED" },
      }),
      1,
    );
    assert.equal(
      await prisma.merchantQrCode.count({
        where: { publicReference: { in: distinctQrReferences }, status: "ACTIVE" },
      }),
      99,
    );
    const distinctEntries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { transactionId: distinctPayment.ledgerTransactionId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    assert.equal(distinctEntries.length, 2);
    assert.equal(ledgerBalanceAtoms(distinctEntries), 0n);
    const transfers = application.get(TransferService);
    const beforeTransferRace = await balanceAtoms();
    const recipientBeforeTransferRace = await recipientBalanceAtoms();
    const raceTransferAmount = beforeTransferRace / EXACT_LEDGER_SCALE;
    assert.ok(raceTransferAmount > 0n);
    const transferRacePrefix = `pilot-transfer-race100-${suffix}-`;
    const raceTransferInput = {
      ...transferInput,
      amount: raceTransferAmount.toString(),
      idempotencyKey: `${transferRacePrefix}0`,
    };
    const raceQuote = await transfers.quoteMansa(raceTransferInput, sender.userId);
    assert.equal(raceQuote.canProceed, true);
    assert.equal(raceQuote.totalDebit, raceTransferAmount.toString());
    const transferRace = await Promise.allSettled(
      Array.from({ length: 100 }, (_, index) => {
        const command = { ...raceTransferInput, idempotencyKey: `${transferRacePrefix}${index}` };
        return transfers.createMansaIdempotent(command, sender.userId, command.idempotencyKey);
      }),
    );
    assert.equal(transferRace.filter((result) => result.status === "fulfilled").length, 1);
    for (const result of transferRace) {
      if (result.status !== "rejected") continue;
      if (result.reason instanceof BadRequestException)
        assert.equal(result.reason.message, "Insufficient available balance");
      else assert.ok(result.reason instanceof ConflictException, String(result.reason));
    }
    const raceTransfers = await prisma.transfer.findMany({
      where: {
        initiatedByUserId: sender.userId,
        idempotencyKey: { startsWith: transferRacePrefix },
      },
      include: { receipt: true, payment: { include: { auditEntries: true } } },
    });
    assert.equal(raceTransfers.length, 1);
    const completedRaceTransfer = raceTransfers[0];
    assert.ok(completedRaceTransfer?.payment?.ledgerTransactionId);
    assert.equal(completedRaceTransfer.status, "COMPLETED");
    assert.ok(completedRaceTransfer.receipt);
    assert.equal(completedRaceTransfer.payment.auditEntries.length, 1);
    const transferRaceAfter = await balanceAtoms();
    assert.ok(transferRaceAfter >= 0n);
    assert.equal(transferRaceAfter, beforeTransferRace - raceTransferAmount * EXACT_LEDGER_SCALE);
    assert.equal(
      await recipientBalanceAtoms(),
      recipientBeforeTransferRace + raceTransferAmount * EXACT_LEDGER_SCALE,
    );
    const transferRaceEntries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { transactionId: completedRaceTransfer.payment.ledgerTransactionId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    assert.equal(transferRaceEntries.length, 2);
    assert.equal(ledgerBalanceAtoms(transferRaceEntries), 0n);
    const winningCommand = {
      ...raceTransferInput,
      idempotencyKey: completedRaceTransfer.idempotencyKey,
    };
    const winnerResult = transferRace.find((result) => result.status === "fulfilled");
    assert.ok(winnerResult?.status === "fulfilled");
    assert.deepEqual(
      await transfers.createMansaIdempotent(
        winningCommand,
        sender.userId,
        winningCommand.idempotencyKey,
      ),
      winnerResult.value,
    );
    assert.equal(await balanceAtoms(), transferRaceAfter);
    const reviewInput = {
      ...transferInput,
      amount: "1",
      idempotencyKey: `pilot-review-cache-${suffix}`,
    };
    const beforeReviewBalance = await balanceAtoms();
    const beforeReviewRecipientBalance = await recipientBalanceAtoms();
    await prisma.p2pLimitRule.update({
      where: { id: pilotP2pRule.id },
      data: { minimumKycLevel: "LEVEL_2" },
    });
    try {
      const createReview = () =>
        request<{ id: string; status: string }>(
          baseUrl,
          "/v1/transfers/mansa",
          jsonRequest("POST", reviewInput, sender.accessToken, reviewInput.idempotencyKey),
          201,
        );
      const held = await createReview();
      assert.equal(held.status, "UNDER_REVIEW");
      for (let replay = 0; replay < 5; replay++) assert.deepEqual(await createReview(), held);
      assert.equal(
        await prisma.transfer.count({
          where: { initiatedByUserId: sender.userId, idempotencyKey: reviewInput.idempotencyKey },
        }),
        1,
      );
      await request(
        baseUrl,
        `/v1/transfers/${held.id}/review`,
        jsonRequest(
          "POST",
          { decision: "APPROVE", reason: "Isolated P2 review" },
          sender.accessToken,
        ),
        403,
      );
      await grantPermissions(
        prisma,
        observer.userId,
        ["transfer.review.manage"],
        `REVIEW_${suffix}`,
      );
      const reviewSession = await prisma.userSession.updateMany({
        where: { userId: observer.userId, status: "ACTIVE" },
        data: { authenticationAssurance: "MFA", mfaVerifiedAt: new Date() },
      });
      assert.equal(reviewSession.count, 1);
      const approved = await request<{ id: string; status: string }>(
        baseUrl,
        `/v1/transfers/${held.id}/review`,
        jsonRequest(
          "POST",
          { decision: "APPROVE", reason: "Isolated P2 review" },
          observer.accessToken,
        ),
        201,
      );
      assert.equal(approved.id, held.id);
      assert.equal(approved.status, "PENDING_CONFIRMATION");
      assert.deepEqual(await createReview(), held);
      const reconciledReview = await request<{ transfer: { id: string; status: string } }>(
        baseUrl,
        "/v1/transfers/mansa/reconcile",
        jsonRequest("POST", reviewInput, sender.accessToken),
        201,
      );
      assert.equal(reconciledReview.transfer.id, held.id);
      assert.equal(reconciledReview.transfer.status, "PENDING_CONFIRMATION");
      const reviewRecord = await prisma.transfer.findUniqueOrThrow({
        where: { id: held.id },
        include: { receipt: true, payment: true },
      });
      assert.equal(reviewRecord.payment, null);
      assert.equal(reviewRecord.receipt, null);
      assert.equal(await balanceAtoms(), beforeReviewBalance);
      assert.equal(await recipientBalanceAtoms(), beforeReviewRecipientBalance);
      assert.equal(
        await prisma.transferAudit.count({
          where: { transferId: held.id, action: "transfer.mansa.under_review" },
        }),
        1,
      );
      assert.equal(
        await prisma.transferAudit.count({
          where: { transferId: held.id, action: "transfer.review.approve" },
        }),
        1,
      );
    } finally {
      await prisma.p2pLimitRule.update({
        where: { id: pilotP2pRule.id },
        data: { minimumKycLevel: pilotP2pRule.minimumKycLevel },
      });
    }
    const makeAcceptanceFixture = (label: string, expired: boolean) =>
      prisma.clientPaymentRequest.create({
        data: {
          publicReference: `cpr_${randomUUID().replaceAll("-", "")}`,
          requesterUserId: sender.userId,
          recipientUserId: recipient.userId,
          amount: 10n,
          currencyCode: "XOF",
          countryCode: "ML",
          environment: "test",
          reason: "P2 acceptance fixture",
          idempotencyKey: `pilot-request-${label}-${suffix}`,
          requestHash: "a".repeat(64),
          createdAt: new Date(Date.now() - 120_000),
          expiresAt: new Date(Date.now() + (expired ? -60_000 : 300_000)),
        },
      });
    const payable = await makeAcceptanceFixture("payable", false);
    const acceptanceQuote = await transfers.quoteClientPaymentRequest(
      payable.publicReference,
      {},
      recipient.userId,
    );
    assert.equal(typeof acceptanceQuote.pricingRuleId, "string");
    const acceptanceInput = {
      payerWalletId: recipientWallet.id,
      idempotencyKey: `pilot-accept-${suffix}`,
      pricingRuleId: acceptanceQuote.pricingRuleId!,
      expectedTotalDebit: acceptanceQuote.totalDebit,
    };
    const acceptancePath = `/v1/transfers/payment-requests/${payable.publicReference}/accept`;
    const beforeAcceptance = await recipientBalanceAtoms();
    const beforeRequestCredit = await balanceAtoms();
    await request(
      baseUrl,
      acceptancePath,
      jsonRequest("POST", acceptanceInput, recipient.accessToken),
      400,
    );
    const accept = () =>
      request<{ status: string }>(
        baseUrl,
        acceptancePath,
        jsonRequest("POST", acceptanceInput, recipient.accessToken, acceptanceInput.idempotencyKey),
        201,
      );
    const acceptance = await accept();
    assert.equal(acceptance.status, "ACCEPTED");
    for (let replay = 0; replay < 5; replay++) assert.deepEqual(await accept(), acceptance);
    await request(
      baseUrl,
      acceptancePath,
      jsonRequest(
        "POST",
        { ...acceptanceInput, expectedTotalDebit: "11" },
        recipient.accessToken,
        acceptanceInput.idempotencyKey,
      ),
      409,
    );
    assert.equal(await recipientBalanceAtoms(), beforeAcceptance - 10n * EXACT_LEDGER_SCALE);
    assert.equal(await balanceAtoms(), beforeRequestCredit + 10n * EXACT_LEDGER_SCALE);
    const acceptedRequest = await prisma.clientPaymentRequest.findUniqueOrThrow({
      where: { id: payable.id },
      include: { acceptedPayment: true },
    });
    assert.equal(acceptedRequest.status, "ACCEPTED");
    assert.equal(acceptedRequest.acceptedPayment?.status, "COMPLETED");
    assert.equal(
      await prisma.payment.count({
        where: {
          idempotencyKey: `client-payment-request:${payable.id}:${acceptanceInput.idempotencyKey}`,
        },
      }),
      1,
    );
    const otherPayable = await makeAcceptanceFixture("other-payable", false);
    const otherAcceptancePath = `/v1/transfers/payment-requests/${otherPayable.publicReference}/accept`;
    const scopeBalance = await recipientBalanceAtoms();
    const scopeCredit = await balanceAtoms();
    const scopeConflict = await request<{ message: string }>(
      baseUrl,
      otherAcceptancePath,
      jsonRequest("POST", acceptanceInput, recipient.accessToken, acceptanceInput.idempotencyKey),
      409,
    );
    assert.equal(scopeConflict.message, "Idempotency key was already used with another request");
    const untouchedRequest = await prisma.clientPaymentRequest.findUniqueOrThrow({
      where: { id: otherPayable.id },
    });
    assert.equal(untouchedRequest.status, "ACTIVE");
    assert.equal(untouchedRequest.acceptedPaymentId, null);
    await grantPermissions(
      prisma,
      observer.userId,
      ["transfer.self.create"],
      `ACCEPT_SCOPE_${suffix}`,
    );
    const foreignActive = await request<{ message: string }>(
      baseUrl,
      otherAcceptancePath,
      jsonRequest("POST", acceptanceInput, observer.accessToken, acceptanceInput.idempotencyKey),
      403,
    );
    assert.equal(foreignActive.message, "This payment request is not addressed to you");
    const foreignReplay = await request<{ message: string }>(
      baseUrl,
      acceptancePath,
      jsonRequest("POST", acceptanceInput, observer.accessToken, acceptanceInput.idempotencyKey),
      409,
    );
    assert.equal(foreignReplay.message, "Payment request is no longer active");
    assert.equal(await recipientBalanceAtoms(), scopeBalance);
    assert.equal(await balanceAtoms(), scopeCredit);
    const scopedHash = createHash("sha256").update(acceptanceInput.idempotencyKey).digest("hex");
    const foreignReservations = await prisma.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM financial_idempotency_records
      WHERE user_id = ${observer.userId}::uuid
        AND route = 'POST /v1/transfers/payment-requests/:publicReference/accept'
        AND key_hash = ${scopedHash}
    `;
    assert.equal(foreignReservations[0]?.count, 0);
    assert.equal(
      await prisma.payment.count({
        where: {
          idempotencyKey: `client-payment-request:${otherPayable.id}:${acceptanceInput.idempotencyKey}`,
        },
      }),
      0,
    );
    const contestedRequest = await makeAcceptanceFixture("race100", false);
    const beforeAcceptanceRace = await recipientBalanceAtoms();
    const beforeAcceptanceRaceCredit = await balanceAtoms();
    const acceptanceRacePrefix = `pilot-accept-race100-${suffix}-`;
    const acceptanceRaceCommands = Array.from({ length: 100 }, (_, index) => ({
      ...acceptanceInput,
      idempotencyKey: `${acceptanceRacePrefix}${index}`,
    }));
    const acceptanceRace = await Promise.allSettled(
      acceptanceRaceCommands.map((command) =>
        transfers.acceptClientPaymentRequestIdempotent(
          contestedRequest.publicReference,
          command,
          recipient.userId,
          command.idempotencyKey,
        ),
      ),
    );
    assert.equal(acceptanceRace.filter((result) => result.status === "fulfilled").length, 1);
    for (const result of acceptanceRace) {
      if (result.status === "rejected")
        assert.ok(result.reason instanceof ConflictException, String(result.reason));
    }
    const contestedState = await prisma.clientPaymentRequest.findUniqueOrThrow({
      where: { id: contestedRequest.id },
      include: { acceptedPayment: true },
    });
    assert.equal(contestedState.status, "ACCEPTED");
    const contestedPayment = contestedState.acceptedPayment;
    assert.ok(contestedPayment?.ledgerTransactionId);
    assert.equal(contestedPayment.status, "COMPLETED");
    assert.equal(
      await prisma.payment.count({
        where: {
          initiatedByUserId: recipient.userId,
          idempotencyKey: {
            startsWith: `client-payment-request:${contestedRequest.id}:${acceptanceRacePrefix}`,
          },
        },
      }),
      1,
    );
    assert.equal(
      await prisma.clientPaymentRequestAudit.count({
        where: {
          clientPaymentRequestId: contestedRequest.id,
          action: "client.payment_request.accept",
        },
      }),
      1,
    );
    assert.equal(await recipientBalanceAtoms(), beforeAcceptanceRace - 10n * EXACT_LEDGER_SCALE);
    assert.equal(await balanceAtoms(), beforeAcceptanceRaceCredit + 10n * EXACT_LEDGER_SCALE);
    const acceptanceRaceEntries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { transactionId: contestedPayment.ledgerTransactionId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    assert.equal(acceptanceRaceEntries.length, 2);
    assert.equal(ledgerBalanceAtoms(acceptanceRaceEntries), 0n);
    const winnerIndex = acceptanceRace.findIndex((result) => result.status === "fulfilled");
    const winningAcceptance = acceptanceRaceCommands[winnerIndex];
    const winningAcceptanceResult = acceptanceRace[winnerIndex];
    assert.ok(winningAcceptance && winningAcceptanceResult?.status === "fulfilled");
    const repeatedAcceptances = await Promise.all(
      Array.from({ length: 100 }, () =>
        transfers.acceptClientPaymentRequestIdempotent(
          contestedRequest.publicReference,
          winningAcceptance,
          recipient.userId,
          winningAcceptance.idempotencyKey,
        ),
      ),
    );
    for (const repeated of repeatedAcceptances)
      assert.deepEqual(repeated, winningAcceptanceResult.value);
    assert.equal(await recipientBalanceAtoms(), beforeAcceptanceRace - 10n * EXACT_LEDGER_SCALE);
    assert.equal(
      await prisma.clientPaymentRequestAudit.count({
        where: {
          clientPaymentRequestId: contestedRequest.id,
          action: "client.payment_request.accept",
        },
      }),
      1,
    );
    const expiredRequest = await makeAcceptanceFixture("expired", true);
    const expirationInput = {
      ...acceptanceInput,
      idempotencyKey: `pilot-expired-accept-${suffix}`,
    };
    const expiredPath = `/v1/transfers/payment-requests/${expiredRequest.publicReference}/accept`;
    const balanceBeforeExpiry = await recipientBalanceAtoms();
    const expireAcceptance = () =>
      request<{ message: string }>(
        baseUrl,
        expiredPath,
        jsonRequest("POST", expirationInput, recipient.accessToken, expirationInput.idempotencyKey),
        409,
      );
    assert.equal((await expireAcceptance()).message, "Payment request has expired");
    assert.equal((await expireAcceptance()).message, "Payment request has expired");
    const expiredState = await prisma.clientPaymentRequest.findUniqueOrThrow({
      where: { id: expiredRequest.id },
    });
    assert.equal(expiredState.status, "EXPIRED");
    assert.equal(expiredState.acceptedPaymentId, null);
    assert.equal(await recipientBalanceAtoms(), balanceBeforeExpiry);
    assert.equal(
      await prisma.clientPaymentRequestAudit.count({
        where: {
          clientPaymentRequestId: expiredRequest.id,
          action: "client.payment_request.expire",
        },
      }),
      1,
    );
    // P2 grouped acceptance checks: rollback/recovery, then distinct requests
    // competing for the remaining payer balance.
    const interruptedAcceptance = await makeAcceptanceFixture("interrupted", false);
    const interruptedAcceptInput = {
      ...acceptanceInput,
      idempotencyKey: `pilot-accept-failure-${suffix}`,
    };
    const interruptedAcceptPath = `/v1/transfers/payment-requests/${interruptedAcceptance.publicReference}/accept`;
    const interruptedAcceptHash = createHash("sha256")
      .update(interruptedAcceptInput.idempotencyKey)
      .digest("hex");
    const beforeAcceptFailure = await recipientBalanceAtoms();
    const beforeAcceptFailureCredit = await balanceAtoms();
    const acceptFailureFunction = `pilot_accept_failure_${suffix}`;
    const acceptFailureTrigger = `pilot_accept_trigger_${suffix}`;
    const interruptedBusinessKey = `client-payment-request:${interruptedAcceptance.id}:${interruptedAcceptInput.idempotencyKey}`;
    await prisma.$executeRawUnsafe(`CREATE FUNCTION ${acceptFailureFunction}() RETURNS trigger AS $$
      BEGIN
        IF NEW.key_hash = '${interruptedAcceptHash}' AND NEW.state = 'COMPLETED' THEN
          RAISE EXCEPTION 'pilot injected acceptance response commit failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql`);
    try {
      await prisma.$executeRawUnsafe(`CREATE TRIGGER ${acceptFailureTrigger}
        BEFORE UPDATE ON financial_idempotency_records
        FOR EACH ROW EXECUTE FUNCTION ${acceptFailureFunction}()`);
      try {
        await request(
          baseUrl,
          interruptedAcceptPath,
          jsonRequest(
            "POST",
            interruptedAcceptInput,
            recipient.accessToken,
            interruptedAcceptInput.idempotencyKey,
          ),
          500,
        );
        const rolledBackRequest = await prisma.clientPaymentRequest.findUniqueOrThrow({
          where: { id: interruptedAcceptance.id },
        });
        assert.equal(rolledBackRequest.status, "ACTIVE");
        assert.equal(rolledBackRequest.acceptedPaymentId, null);
        assert.equal(await recipientBalanceAtoms(), beforeAcceptFailure);
        assert.equal(await balanceAtoms(), beforeAcceptFailureCredit);
        assert.equal(
          await prisma.payment.count({ where: { idempotencyKey: interruptedBusinessKey } }),
          0,
        );
        assert.equal(
          await prisma.ledgerTransaction.count({
            where: { idempotencyKey: `payment:${interruptedBusinessKey}` },
          }),
          0,
        );
        assert.equal(
          await prisma.clientPaymentRequestAudit.count({
            where: {
              clientPaymentRequestId: interruptedAcceptance.id,
              action: "client.payment_request.accept",
            },
          }),
          0,
        );
        const reservations = await prisma.$queryRaw<{ count: number }[]>`
          SELECT COUNT(*)::int AS count FROM financial_idempotency_records
          WHERE user_id = ${recipient.userId}::uuid AND key_hash = ${interruptedAcceptHash}
        `;
        assert.equal(reservations[0]?.count, 0);
      } finally {
        await prisma.$executeRawUnsafe(
          `DROP TRIGGER IF EXISTS ${acceptFailureTrigger} ON financial_idempotency_records`,
        );
      }
    } finally {
      await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${acceptFailureFunction}()`);
    }
    const recoverAcceptance = () =>
      request<{ status: string }>(
        baseUrl,
        interruptedAcceptPath,
        jsonRequest(
          "POST",
          interruptedAcceptInput,
          recipient.accessToken,
          interruptedAcceptInput.idempotencyKey,
        ),
        201,
      );
    const recoveredAcceptance = await recoverAcceptance();
    assert.equal(recoveredAcceptance.status, "ACCEPTED");
    for (let replay = 0; replay < 5; replay++)
      assert.deepEqual(await recoverAcceptance(), recoveredAcceptance);
    assert.equal(await recipientBalanceAtoms(), beforeAcceptFailure - 10n * EXACT_LEDGER_SCALE);
    assert.equal(await balanceAtoms(), beforeAcceptFailureCredit + 10n * EXACT_LEDGER_SCALE);
    assert.equal(
      await prisma.payment.count({ where: { idempotencyKey: interruptedBusinessKey } }),
      1,
    );
    assert.equal(
      await prisma.ledgerTransaction.count({
        where: { idempotencyKey: `payment:${interruptedBusinessKey}` },
      }),
      1,
    );
    assert.equal(
      await prisma.clientPaymentRequestAudit.count({
        where: {
          clientPaymentRequestId: interruptedAcceptance.id,
          action: "client.payment_request.accept",
        },
      }),
      1,
    );

    const distinctAcceptanceBalance = await recipientBalanceAtoms();
    const distinctAcceptanceCredit = await balanceAtoms();
    const distinctAcceptanceAmount = distinctAcceptanceBalance / EXACT_LEDGER_SCALE;
    assert.ok(distinctAcceptanceAmount > 0n);
    const distinctAcceptRequests = [];
    for (let index = 0; index < 100; index++) {
      const fixture = await makeAcceptanceFixture(`distinct-${index}`, false);
      distinctAcceptRequests.push(
        await prisma.clientPaymentRequest.update({
          where: { id: fixture.id },
          data: { amount: distinctAcceptanceAmount },
        }),
      );
    }
    const distinctAcceptResults = await Promise.allSettled(
      distinctAcceptRequests.map((item, index) => {
        const command = {
          ...acceptanceInput,
          expectedTotalDebit: distinctAcceptanceAmount.toString(),
          idempotencyKey: `pilot-accept-distinct-${suffix}-${index}`,
        };
        return transfers.acceptClientPaymentRequestIdempotent(
          item.publicReference,
          command,
          recipient.userId,
          command.idempotencyKey,
        );
      }),
    );
    assert.equal(distinctAcceptResults.filter((result) => result.status === "fulfilled").length, 1);
    for (const result of distinctAcceptResults) {
      if (result.status !== "rejected") continue;
      if (result.reason instanceof BadRequestException)
        assert.equal(result.reason.message, "Insufficient available balance");
      else assert.ok(result.reason instanceof ConflictException, String(result.reason));
    }
    const distinctRequestIds = distinctAcceptRequests.map((item) => item.id);
    assert.equal(
      await prisma.clientPaymentRequest.count({
        where: { id: { in: distinctRequestIds }, status: "ACCEPTED" },
      }),
      1,
    );
    assert.equal(
      await prisma.clientPaymentRequest.count({
        where: { id: { in: distinctRequestIds }, status: "ACTIVE", acceptedPaymentId: null },
      }),
      99,
    );
    assert.equal(
      await prisma.clientPaymentRequestAudit.count({
        where: {
          clientPaymentRequestId: { in: distinctRequestIds },
          action: "client.payment_request.accept",
        },
      }),
      1,
    );
    const finalAcceptanceBalance = await recipientBalanceAtoms();
    assert.ok(finalAcceptanceBalance >= 0n);
    assert.equal(
      finalAcceptanceBalance,
      distinctAcceptanceBalance - distinctAcceptanceAmount * EXACT_LEDGER_SCALE,
    );
    assert.equal(
      await balanceAtoms(),
      distinctAcceptanceCredit + distinctAcceptanceAmount * EXACT_LEDGER_SCALE,
    );
    const distinctWinner = await prisma.clientPaymentRequest.findFirstOrThrow({
      where: { id: { in: distinctRequestIds }, status: "ACCEPTED" },
      include: { acceptedPayment: true },
    });
    assert.ok(distinctWinner.acceptedPayment?.ledgerTransactionId);
    const finalAcceptanceEntries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: {
        transactionId: distinctWinner.acceptedPayment.ledgerTransactionId,
        status: "POSTED",
      },
      _sum: ledgerBalanceSum,
    });
    assert.equal(finalAcceptanceEntries.length, 2);
    assert.equal(ledgerBalanceAtoms(finalAcceptanceEntries), 0n);

    // P2 savings: exercise the real HTTP contract and Serializable postings.
    await prisma.capabilityDefinition.create({
      data: {
        key: "savingsVaults",
        domain: "savings",
        description: "Isolated savings P2 pilot",
        criticality: "LOW",
        status: "PUBLISHED",
        defaultMode: "ENABLED",
        defaultBackendEnabled: true,
        defaultVisible: true,
        defaultNewOperationsEnabled: true,
        defaultServicingEnabled: true,
      },
    });
    const savings = application.get(SavingsService);
    const savingsVault = await request<{ id: string; walletId: string }>(
      baseUrl,
      "/v1/savings",
      jsonRequest(
        "POST",
        {
          sourceWalletId: senderWallet.id,
          title: "P2 coffre",
          category: "urgence",
          idempotencyKey: `pilot-vault-${suffix}`,
        },
        sender.accessToken,
      ),
      201,
    );
    const savingsWallet = await prisma.wallet.findUniqueOrThrow({
      where: { id: savingsVault.walletId },
    });
    const vaultAtoms = async () => {
      const entries = await prisma.ledgerEntry.groupBy({
        by: ["direction"],
        where: { accountId: savingsWallet.ledgerAccountId, status: "POSTED" },
        _sum: ledgerBalanceSum,
      });
      return ledgerBalanceAtoms(entries);
    };
    for (const direction of ["fund", "withdraw"] as const) {
      const path = `/v1/savings/${savingsVault.id}/${direction}`;
      const command = {
        walletId: senderWallet.id,
        amount: "10",
        idempotencyKey: `pilot-${direction}-${suffix}`,
      };
      const beforeMain = await balanceAtoms();
      const beforeVault = await vaultAtoms();
      await request(baseUrl, path, jsonRequest("POST", command, sender.accessToken), 400);
      const response = await request<{ id: string; status: string }>(
        baseUrl,
        path,
        jsonRequest("POST", command, sender.accessToken, command.idempotencyKey),
        201,
      );
      assert.equal(response.status, "POSTED");
      for (let replay = 0; replay < 5; replay++)
        assert.deepEqual(
          await request(
            baseUrl,
            path,
            jsonRequest("POST", command, sender.accessToken, command.idempotencyKey),
            201,
          ),
          response,
        );
      await request(
        baseUrl,
        path,
        jsonRequest(
          "POST",
          { ...command, amount: "11" },
          sender.accessToken,
          command.idempotencyKey,
        ),
        409,
      );
      await request(
        baseUrl,
        path,
        jsonRequest("POST", command, recipient.accessToken, command.idempotencyKey),
        404,
      );
      const delta = 10n * EXACT_LEDGER_SCALE * (direction === "fund" ? -1n : 1n);
      assert.equal(await balanceAtoms(), beforeMain + delta);
      assert.equal(await vaultAtoms(), beforeVault - delta);
      const entries = await prisma.ledgerEntry.groupBy({
        by: ["direction"],
        where: { transactionId: response.id, status: "POSTED" },
        _sum: ledgerBalanceSum,
      });
      assert.equal(entries.length, 2);
      assert.equal(ledgerBalanceAtoms(entries), 0n);
    }
    // Simulate failure after posting, before the response is committed, in both directions.
    for (const withdraw of [false, true]) {
      const direction = withdraw ? "withdraw" : "fund";
      if (withdraw)
        await savings.movementIdempotent(
          sender.userId,
          savingsVault.id,
          { walletId: senderWallet.id, amount: "20", idempotencyKey: `pilot-seed-${suffix}` },
          `pilot-seed-${suffix}`,
          false,
        );
      const command = {
        walletId: senderWallet.id,
        amount: "10",
        idempotencyKey: `pilot-fail-${direction}-${suffix}`,
      };
      const keyHash = createHash("sha256").update(command.idempotencyKey).digest("hex");
      const failureFunction = `pilot_savings_${direction}_${suffix}`;
      const failureTrigger = `pilot_savings_trigger_${direction}_${suffix}`;
      const beforeMain = await balanceAtoms();
      const beforeVault = await vaultAtoms();
      await prisma.$executeRawUnsafe(`CREATE FUNCTION ${failureFunction}() RETURNS trigger AS $$
        BEGIN
          IF NEW.key_hash = '${keyHash}' AND NEW.state = 'COMPLETED' THEN
            RAISE EXCEPTION 'pilot injected savings response commit failure';
          END IF;
          RETURN NEW;
        END; $$ LANGUAGE plpgsql`);
      try {
        await prisma.$executeRawUnsafe(`CREATE TRIGGER ${failureTrigger}
          BEFORE UPDATE ON financial_idempotency_records
          FOR EACH ROW EXECUTE FUNCTION ${failureFunction}()`);
        try {
          await assert.rejects(
            savings.movementIdempotent(
              sender.userId,
              savingsVault.id,
              command,
              command.idempotencyKey,
              withdraw,
            ),
          );
          assert.equal(await balanceAtoms(), beforeMain);
          assert.equal(await vaultAtoms(), beforeVault);
          assert.equal(
            await prisma.ledgerTransaction.count({
              where: {
                idempotencyKey: `savings:${direction}:${savingsVault.id}:${command.idempotencyKey}`,
              },
            }),
            0,
          );
          const records = await prisma.$queryRaw<{ count: number }[]>`
            SELECT COUNT(*)::int AS count FROM financial_idempotency_records
            WHERE user_id = ${sender.userId}::uuid AND key_hash = ${keyHash}`;
          assert.equal(records[0]?.count, 0);
        } finally {
          await prisma.$executeRawUnsafe(
            `DROP TRIGGER IF EXISTS ${failureTrigger} ON financial_idempotency_records`,
          );
        }
      } finally {
        await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${failureFunction}()`);
      }
      const recovered = await savings.movementIdempotent(
        sender.userId,
        savingsVault.id,
        command,
        command.idempotencyKey,
        withdraw,
      );
      for (let replay = 0; replay < 5; replay++)
        assert.deepEqual(
          await savings.movementIdempotent(
            sender.userId,
            savingsVault.id,
            command,
            command.idempotencyKey,
            withdraw,
          ),
          recovered,
        );
      const delta = 10n * EXACT_LEDGER_SCALE * (withdraw ? 1n : -1n);
      assert.equal(await balanceAtoms(), beforeMain + delta);
      assert.equal(await vaultAtoms(), beforeVault - delta);
    }
    for (const withdraw of [false, true]) {
      const available = withdraw ? await vaultAtoms() : await balanceAtoms();
      const beforeTotal = (await balanceAtoms()) + (await vaultAtoms());
      const amount = available / EXACT_LEDGER_SCALE;
      assert.ok(amount > 0n);
      const commands = Array.from({ length: 100 }, (_, index) => ({
        walletId: senderWallet.id,
        amount: amount.toString(),
        idempotencyKey: `pilot-race-${withdraw ? "withdraw" : "fund"}-${suffix}-${index}`,
      }));
      const results = await Promise.allSettled(
        commands.map((command) =>
          savings.movementIdempotent(
            sender.userId,
            savingsVault.id,
            command,
            command.idempotencyKey,
            withdraw,
          ),
        ),
      );
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      for (const result of results)
        if (result.status === "rejected")
          assert.ok(
            result.reason instanceof BadRequestException ||
              result.reason instanceof ConflictException,
            String(result.reason),
          );
      assert.ok((await balanceAtoms()) >= 0n);
      assert.ok((await vaultAtoms()) >= 0n);
      assert.equal((await balanceAtoms()) + (await vaultAtoms()), beforeTotal);
      const winnerIndex = results.findIndex((result) => result.status === "fulfilled");
      const winner = results[winnerIndex]!;
      assert.equal(winner.status, "fulfilled");
      const command = commands[winnerIndex]!;
      const replays = await Promise.all(
        Array.from({ length: 100 }, () =>
          savings.movementIdempotent(
            sender.userId,
            savingsVault.id,
            command,
            command.idempotencyKey,
            withdraw,
          ),
        ),
      );
      for (const replay of replays)
        if (winner.status === "fulfilled") assert.deepEqual(replay, winner.value);
      const postings = await prisma.ledgerTransaction.findMany({
        where: {
          businessReference: savingsVault.id,
          idempotencyKey: {
            in: commands.map(
              (item) =>
                `savings:${withdraw ? "withdraw" : "fund"}:${savingsVault.id}:${item.idempotencyKey}`,
            ),
          },
        },
      });
      assert.equal(postings.length, 1);
      const entries = await prisma.ledgerEntry.groupBy({
        by: ["direction"],
        where: { transactionId: postings[0]!.id, status: "POSTED" },
        _sum: ledgerBalanceSum,
      });
      assert.equal(entries.length, 2);
      assert.equal(ledgerBalanceAtoms(entries), 0n);
    }
    await exerciseContributionIdempotency({
      prisma,
      service: application.get(TontineService),
      baseUrl,
      actor: sender,
      other: recipient,
      wallet: senderWallet,
      operatingId: operating.id,
      suffix,
    });
    await exerciseAgentIdempotency({
      prisma,
      service: application.get(AgentService),
      ledger: application.get(LedgerService),
      baseUrl,
      actor: recipient,
      other: sender,
      client: observer,
      wallet: senderWallet,
      fundingAccountId: fundingAccount.id,
      suffix,
      grant: (userId, codes, label) => grantPermissions(prisma, userId, codes, label),
    });
    await exerciseExpenseCollectionIdempotency({
      prisma,
      service: application.get(TransferService),
      baseUrl,
      owner: sender,
      recipient,
      suffix,
    });
    await exerciseFinancialCrash({
      prisma,
      ledger: application.get(LedgerService),
      userId: sender.userId,
      payer: senderWallet,
      payee: recipientWallet,
      fundingAccountId: fundingAccount.id,
      suffix,
    });
    await verifyFinancialInvariants(
      prisma,
      sender.userId,
      [senderWallet.ledgerAccountId, recipientWallet.ledgerAccountId],
      suffix,
    );
  } finally {
    await application.close();
  }
});
