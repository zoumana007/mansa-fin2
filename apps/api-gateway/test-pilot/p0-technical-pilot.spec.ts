import "reflect-metadata";

import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";

import { ConflictException, NotFoundException, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "../src/app.module.js";
import { PrismaService } from "../src/database/prisma.service.js";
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

function jsonRequest(method: string, body: unknown, accessToken?: string): RequestInit {
  return {
    method,
    headers: {
      "content-type": "application/json",
      ...(accessToken === undefined ? {} : { authorization: `Bearer ${accessToken}` }),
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

  const application = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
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

    const register = (kind: "sender" | "recipient") =>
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
    // Model verified sessions in the disposable database, not in application code.
    const elevated = await prisma.userSession.updateMany({
      where: { userId: { in: [sender.userId, recipient.userId] }, status: "ACTIVE" },
      data: { authenticationAssurance: "MFA", mfaVerifiedAt: new Date() },
    });
    assert.equal(elevated.count, 2);

    const fundingAccount = await request<LedgerAccountResult>(
      baseUrl,
      "/v1/ledger/accounts",
      jsonRequest("POST", fundingInput, sender.accessToken),
      201,
    );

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

    await prisma.p2pLimitRule.create({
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
    const firstTransfer = await request<TransferResult>(
      baseUrl,
      "/v1/transfers/mansa",
      jsonRequest("POST", transferInput, sender.accessToken),
      201,
    );
    const replayedTransfer = await request<TransferResult>(
      baseUrl,
      "/v1/transfers/mansa",
      jsonRequest("POST", transferInput, sender.accessToken),
      201,
    );
    assert.equal(firstTransfer.id, replayedTransfer.id);
    assert.equal(firstTransfer.status, "COMPLETED");
    assert.equal(firstTransfer.amount, "250");

    await request<unknown>(
      baseUrl,
      "/v1/transfers/mansa",
      jsonRequest("POST", { ...transferInput, amount: "251" }, sender.accessToken),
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

    await prisma.merchantProfile.create({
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
    const attempts = await Promise.all([
      rawRequest(
        baseUrl,
        "/v1/payments/qr",
        jsonRequest("POST", qrPaymentInput(`pilot-qr-payment-a-${suffix}`), sender.accessToken),
      ),
      rawRequest(
        baseUrl,
        "/v1/payments/qr",
        jsonRequest("POST", qrPaymentInput(`pilot-qr-payment-b-${suffix}`), sender.accessToken),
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
      jsonRequest("POST", successfulInput, sender.accessToken),
      201,
    );
    assert.equal(replayedQrPayment.id, successfulPayload.id);
    assert.equal(replayedQrPayment.receiptReference, successfulPayload.receiptReference);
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
  } finally {
    await application.close();
  }
});
