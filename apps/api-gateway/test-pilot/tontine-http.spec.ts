import "reflect-metadata";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../src/app.module.js";
import { PrismaService } from "../src/database/prisma.service.js";
import { LedgerService } from "../src/ledger/ledger.service.js";
import { TokenService } from "../src/identity/token.service.js";
import { exerciseRefundReplanHttp } from "./support/tontine-reduced-http.js";
import { exerciseSharedCycleHttp } from "./support/tontine-shared-cycle-http.js";
import { exerciseSharedPayoutHttp } from "./support/tontine-shared-payout-http.js";
import { exerciseAutomaticRefund } from "./support/tontine-automatic-refund.js";
import { exerciseReplacementHttp } from "./support/tontine-replacement-http.js";
import { exerciseIncidentsHttp } from "./support/tontine-incidents-http.js";
import { startIncidentStorage } from "./support/tontine-storage-http.js";
import { exerciseDisputesHttp } from "./support/tontine-disputes-http.js";
import { exerciseCompletionHttp } from "./support/tontine-completion-http.js";
import { exerciseTerminalHttp } from "./support/tontine-terminal-http.js";
import { TontineCompletionService } from "../src/tontine/tontine-completion.service.js";
import { TontineRefundSettlementService } from "../src/tontine/tontine-refund-settlement.service.js";
import { TontineContributionProcessor } from "../src/tontine/tontine-contribution.processor.js";
import { exerciseSchedulerLifecycle } from "./support/tontine-scheduler-lifecycle.js";
import { exerciseExpiryLifecycle } from "./support/tontine-expiry-lifecycle.js";
import { TontineInvitationProcessor } from "../src/tontine/tontine-invitation.processor.js";
import { TontineDecisionProcessor } from "../src/tontine/tontine-decision.processor.js";
import { exerciseWalletStatementHttp } from "./support/wallet-statement-http.js";
import { WalletStatementService } from "../src/financial-document/wallet-statement.service.js";

void test(
  "authenticated HTTP and automatic worker Tontine flows preserve consent and accounting",
  {
    skip: process.env.RUN_TONTINE_HTTP_INTEGRATION !== "1",
    timeout: 60_000,
  },
  async (t) => {
    const url = new URL(process.env.DATABASE_URL ?? "");
    assert.equal(url.protocol, "postgresql:");
    assert.equal(url.hostname, "localhost");
    assert.equal(url.pathname, "/postgres");
    assert.match(url.searchParams.get("host") ?? "", /\/mansa-tontine-pg-[A-Za-z0-9]+$/);
    const storage = await startIncidentStorage(t);
    const app = await NestFactory.create(AppModule, { logger: ["error"], abortOnError: false });
    t.after(async () => {
      await app.close();
    });
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.listen(0, "127.0.0.1");
    const base = await app.getUrl();
    const prisma = app.get(PrismaService),
      tokens = app.get(TokenService),
      ledger = app.get(LedgerService);
    const timezone = await prisma.$queryRaw<
      { zone: string }[]
    >`SELECT current_setting('TimeZone') AS zone`;
    assert.deepEqual(timezone, [{ zone: "UTC" }]);
    const now = new Date(),
      past = new Date(now.getTime() - 60_000);
    const context = { countryCode: "ML", currencyCode: "XOF", environment: "SANDBOX" };
    async function actor(name: string, codes: string[] = [], mfa = true) {
      const user = await prisma.user.create({
        data: { email: `${name}@http.mansa.invalid`, status: "ACTIVE" },
      });
      const device = await prisma.userDevice.create({
        data: { userId: user.id, deviceIdentifierHash: randomBytes(32).toString("hex") },
      });
      const session = await prisma.userSession.create({
        data: {
          userId: user.id,
          deviceId: device.id,
          refreshTokenHash: randomBytes(32).toString("hex"),
          authenticationAssurance: mfa ? "MFA" : "PASSWORD",
          mfaVerifiedAt: mfa ? past : null,
          expiresAt: new Date(now.getTime() + 600_000),
        },
      });
      const role = await prisma.role.create({
        data: { code: `HTTP_${name}`, name: `HTTP test ${name}` },
      });
      for (const code of codes) {
        const permission = await prisma.permission.upsert({
          where: { code },
          create: { code, description: "Isolated HTTP fixture" },
          update: {},
        });
        await prisma.rolePermission.create({
          data: { roleId: role.id, permissionId: permission.id },
        });
      }
      const assignment = await prisma.roleAssignment.create({
        data: {
          userId: user.id,
          roleId: role.id,
          scopeType: "GLOBAL",
          reason: "Isolated HTTP fixture",
        },
      });
      return {
        user,
        session,
        assignment,
        token: await tokens.createAccessToken(user.id, session.id),
      };
    }
    const creator = await actor("creator", ["tontine.compliance.review"]);
    const member = await actor("member");
    const compliance = await actor("compliance", ["tontine.compliance.review"]);
    const fraud = await actor("fraud", ["tontine.fraud.review"]);
    const passwordOnly = await actor("password", ["tontine.compliance.review"], false);
    const stranger = await actor("stranger");
    async function request(path: string, token: string | null, expected: number, body?: unknown) {
      const contributionKey =
        path.endsWith("/initiate") &&
        typeof body === "object" &&
        body !== null &&
        "idempotencyKey" in body
          ? String(body.idempotencyKey)
          : /^\/v1\/tontines\/contributions\/[^/]+\/settle$/.test(path)
            ? `tontine-settle:${path.split("/")[4]}`
            : undefined;
      const response = await fetch(base + path, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          ...(contributionKey === undefined ? {} : { "Idempotency-Key": contributionKey }),
          ...(token === null ? {} : { authorization: `Bearer ${token}` }),
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await response.text();
      assert.equal(response.status, expected, `${path}: ${text}`);
      const payload: unknown = JSON.parse(text);
      assert.ok(payload !== null && typeof payload === "object");
      return { response, payload: payload as Record<string, unknown> };
    }
    const account = (reference: string, ownerId?: string) =>
      prisma.ledgerAccount.create({
        data: {
          publicReference: `http_${reference}`,
          ...context,
          ownerType: ownerId === undefined ? "MANSA" : "USER",
          ownerId: ownerId ?? null,
          type: "LIABILITY",
          normalBalance: "CREDIT",
        },
      });
    const [sourceA, sourceB, fees, commissionAccount, tax, funding] = await Promise.all([
      account("source_a", creator.user.id),
      account("source_b", member.user.id),
      account("fees"),
      account("commission"),
      account("tax"),
      account("funding"),
    ]);
    const wallet = (userId: string, accountId: string, reference: string) =>
      prisma.wallet.create({
        data: {
          publicReference: reference,
          ownerType: "USER",
          ownerId: userId,
          ownerUserId: userId,
          type: "MAIN",
          status: "ACTIVE",
          ledgerAccountId: accountId,
          ...context,
        },
      });
    const [walletA, walletB] = await Promise.all([
      wallet(creator.user.id, sourceA.id, "wal_http_a"),
      wallet(member.user.id, sourceB.id, "wal_http_b"),
    ]);
    for (const user of [creator.user, member.user])
      await prisma.kycProfile.create({
        data: { userId: user.id, countryCode: "ML", level: "LEVEL_1", status: "APPROVED" },
      });
    const groupId = randomUUID();
    const collection = await prisma.ledgerAccount.create({
      data: {
        publicReference: "http_collection",
        ownerType: "TECHNICAL",
        ownerId: groupId,
        subtype: "TONTINE_COLLECTION",
        type: "LIABILITY",
        normalBalance: "CREDIT",
        ...context,
      },
    });
    const organization = await prisma.organization.create({
      data: {
        publicReference: "org_http",
        legalName: "HTTP fixture",
        displayName: "HTTP fixture",
        countryCode: "ML",
        defaultCurrency: "XOF",
        environment: "SANDBOX",
      },
    });
    const operating = await prisma.payOperatingContext.create({
      data: {
        organizationId: organization.id,
        ...context,
        mansaLegalEntityId: "isolated_mansa",
        merchantLegalEntityId: "isolated_merchant",
        allowedPaymentMethods: ["MANSA_INTERNAL_TRANSFER"],
        status: "ACTIVE",
        policyVersion: 1,
        effectiveFrom: past,
        createdByUserId: creator.user.id,
        approvedByUserId: compliance.user.id,
        activatedByUserId: fraud.user.id,
        lastChangeReason: "Isolated test configuration",
      },
    });
    await prisma.payMethodCapability.create({
      data: {
        organizationId: organization.id,
        operatingContextId: operating.id,
        environment: "SANDBOX",
        method: "MANSA_INTERNAL_TRANSFER",
        enabled: true,
        countryReady: true,
        legalReady: true,
        complianceReady: true,
        riskReady: true,
        pricingReady: true,
        providerReady: true,
        requiredTerminalCapabilities: [],
        configurationReference: "isolated_http",
        configurationVersion: 1,
      },
    });
    const pricing = await prisma.payPricingRule.create({
      data: {
        organizationId: organization.id,
        operatingContextId: operating.id,
        environment: "SANDBOX",
        method: "MANSA_INTERNAL_TRANSFER",
        status: "ACTIVE",
        version: 1,
        fixedFeeAmount: 400n,
        taxBps: 1000,
        mansaCommissionBps: 2500,
        effectiveFrom: past,
        idempotencyKey: "http-pricing",
        requestHash: "a".repeat(64),
        reason: "Isolated HTTP pricing",
        createdByUserId: creator.user.id,
        approvedByUserId: compliance.user.id,
        activatedByUserId: fraud.user.id,
      },
    });
    await prisma.mansaTransferPricingLedgerBinding.create({
      data: {
        operatingContextId: operating.id,
        feeRevenueLedgerAccountId: fees.id,
        taxLedgerAccountId: tax.id,
        commissionLedgerAccountId: commissionAccount.id,
        createdByUserId: compliance.user.id,
      },
    });
    const group = await prisma.tontine.create({
      data: {
        id: groupId,
        publicReference: "tnt_http",
        name: "HTTP fixture",
        type: "ROTATING_STANDARD",
        status: "ACTIVE",
        creatorUserId: creator.user.id,
        collectionLedgerAccountId: collection.id,
        ...context,
        contributionAmount: 10000n,
        frequency: "MONTHLY",
        memberTargetCount: 2,
        minMemberCount: 2,
        maxMemberCount: 20,
        termsVersion: "http_v1",
      },
    });
    await prisma.tontineRuleVersion.create({
      data: {
        tontineId: group.id,
        version: 1,
        effectiveAt: past,
        contributionAmount: 10000n,
        frequencyRule: { frequency: "MONTHLY" },
        termsHash: "a".repeat(64),
        createdByUserId: creator.user.id,
        payoutPolicyRef: pricing.id,
      },
    });
    const [memberA, memberB] = await Promise.all(
      [creator.user, member.user].map((user, i) =>
        prisma.tontineMember.create({
          data: {
            tontineId: group.id,
            userId: user.id,
            status: "ACTIVE",
            rotationPosition: i + 1,
            role: i === 0 ? "CREATOR" : "MEMBER",
            termsVersionAccepted: "http_v1",
            termsAcceptedAt: past,
            joinedAt: past,
          },
        }),
      ),
    );
    assert.ok(memberA && memberB);
    const round = await prisma.tontineRound.create({
      data: {
        tontineId: group.id,
        roundNumber: 1,
        beneficiaryMemberId: memberA.id,
        opensAt: past,
        dueAt: past,
        expectedGrossAmount: 20000n,
        confirmedGrossAmount: 20000n,
        payoutStatus: "PENDING_REVIEW",
      },
    });
    await prisma.tontineRound.create({
      data: {
        tontineId: group.id,
        roundNumber: 2,
        beneficiaryMemberId: memberB.id,
        opensAt: new Date(now.getTime() + 86400000),
        dueAt: new Date(now.getTime() + 172800000),
        expectedGrossAmount: 20000n,
      },
    });
    await prisma.ledgerJournal.upsert({
      where: { code: "GENERAL" },
      create: { code: "GENERAL", name: "General test" },
      update: {},
    });
    const posting = {
      journalCode: "GENERAL",
      ...context,
      effectiveAt: past.toISOString(),
      source: "isolated-http",
      description: "Isolated fixture funds",
    };
    await ledger.postTransaction(
      {
        ...posting,
        type: "TEST_FUNDING",
        idempotencyKey: "http-funding",
        entries: [
          {
            accountId: funding.id,
            direction: "DEBIT",
            amount: "20000",
            label: "Synthetic funding",
          },
          {
            accountId: sourceA.id,
            direction: "CREDIT",
            amount: "10000",
            label: "Synthetic wallet",
          },
          {
            accountId: sourceB.id,
            direction: "CREDIT",
            amount: "10000",
            label: "Synthetic wallet",
          },
        ],
      },
      creator.user.id,
    );
    for (const [m, w] of [
      [memberA, walletA],
      [memberB, walletB],
    ] as const) {
      const reference = `tnc_${m.id.replaceAll("-", "")}`;
      const collected = await ledger.postTransaction(
        {
          ...posting,
          type: "TONTINE_CONTRIBUTION",
          businessReference: reference,
          idempotencyKey: `http-${m.id}`,
          entries: [
            {
              accountId: w.ledgerAccountId,
              direction: "DEBIT",
              amount: "10000",
              label: "Contribution",
            },
            { accountId: collection.id, direction: "CREDIT", amount: "10000", label: "Collection" },
          ],
        },
        m.userId,
      );
      assert.ok(collected);
      await prisma.tontineContribution.create({
        data: {
          publicReference: reference,
          tontineId: group.id,
          roundId: round.id,
          memberId: m.id,
          sourceWalletId: w.id,
          amountBase: 10000n,
          amountDue: 10000n,
          status: "CONFIRMED",
          ledgerTransactionId: collected.id,
          dueAt: past,
          confirmedAt: past,
        },
      });
    }
    const path = "/v1/tontines/tnt_http/rounds/1/";
    const review = { choice: "APPROVE", note: "Independent HTTP review" };
    await request(path + "payout-prepare", null, 401, {});
    await request(path + "payout-prepare", passwordOnly.token, 403, {});
    await request(path + "payout-compliance-review", stranger.token, 403, review);
    await request(path + "payout-prepare", stranger.token, 401, {});
    const prepared = await request(path + "payout-prepare", creator.token, 201, {});
    const payoutReference = prepared.payload.publicReference;
    assert.ok(typeof payoutReference === "string");
    assert.equal(prepared.payload.status, "PENDING_REVIEW");
    assert.equal((await ledger.getBalance(collection.id)).balance, "20000");
    await request(path + "payout-execute", creator.token, 409, {});
    await request(path + "payout-fraud-review", fraud.token, 409, review);
    await request(path + "payout-compliance-review", creator.token, 401, review);
    await request(path + "payout-compliance-review", compliance.token, 400, {
      ...review,
      amount: "1",
    });
    const first = await request(path + "payout-compliance-review", compliance.token, 201, review);
    assert.equal(first.payload.status, "PENDING_REVIEW");
    await prisma.roleAssignment.update({
      where: { id: fraud.assignment.id },
      data: { revokedAt: now },
    });
    await request(path + "payout-fraud-review", fraud.token, 403, review);
    await prisma.roleAssignment.update({
      where: { id: fraud.assignment.id },
      data: { revokedAt: null },
    });
    const second = await request(path + "payout-fraud-review", fraud.token, 201, review);
    assert.equal(second.payload.status, "APPROVED");
    assert.equal((await ledger.getBalance(collection.id)).balance, "20000");
    await prisma.payMethodCapability.update({
      where: {
        id: (
          await prisma.payMethodCapability.findFirstOrThrow({
            where: { operatingContextId: operating.id },
          })
        ).id,
      },
      data: { enabled: false },
    });
    await request(path + "payout-execute", creator.token, 409, {});
    assert.equal(
      await prisma.ledgerTransaction.count({
        where: { type: "TONTINE_PAYOUT", businessReference: payoutReference },
      }),
      0,
    );
    await prisma.payMethodCapability.updateMany({
      where: { operatingContextId: operating.id },
      data: { enabled: true },
    });
    const paid = await request(path + "payout-execute", creator.token, 201, {});
    assert.equal(paid.payload.status, "PAID");
    const replay = await request(path + "payout-execute", creator.token, 201, {});
    assert.equal(replay.payload.ledgerTransactionId, paid.payload.ledgerTransactionId);
    assert.equal(
      await prisma.ledgerTransaction.count({
        where: { type: "TONTINE_PAYOUT", businessReference: payoutReference },
      }),
      1,
    );
    assert.equal(await prisma.financialDocument.count({ where: { userId: creator.user.id } }), 1);
    assert.equal(await prisma.notification.count({ where: { type: "tontine.payout.paid" } }), 1);
    assert.equal((await ledger.getBalance(collection.id)).balance, "0");
    assert.equal((await ledger.getBalance(sourceA.id)).balance, "19560");
    assert.equal((await ledger.getBalance(fees.id)).balance, "300");
    assert.equal((await ledger.getBalance(commissionAccount.id)).balance, "100");
    assert.equal((await ledger.getBalance(tax.id)).balance, "40");
    const receipt = await request(path + "payout-receipt", creator.token, 200);
    assert.equal(receipt.response.headers.get("cache-control"), "private, no-store");
    const otherReceipt = await request(path + "payout-receipt", member.token, 409);
    const foreignReceipt = await request(path + "payout-receipt", stranger.token, 409);
    assert.equal(otherReceipt.payload.message, "Distribution receipt is unavailable");
    assert.equal(foreignReceipt.payload.message, otherReceipt.payload.message);
    const pdf = await fetch(base + path + "payout-receipt/pdf", {
      headers: { authorization: `Bearer ${creator.token}` },
    });
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers.get("content-type") ?? "", /application\/pdf/);
    assert.equal(pdf.headers.get("x-content-type-options"), "nosniff");
    assert.match(pdf.headers.get("content-disposition") ?? "", /attachment/);
    assert.equal(
      Buffer.from(await pdf.arrayBuffer())
        .subarray(0, 5)
        .toString(),
      "%PDF-",
    );
    await exerciseRefundReplanHttp(
      {
        prisma,
        ledger,
        base,
        creator,
        member,
        compliance,
        fraud,
        stranger,
        walletA,
        walletB,
        pricingId: pricing.id,
        fundingId: funding.id,
        actor,
        request,
      },
      "REDUCED_PAYOUT",
      true,
    );
    await exerciseRefundReplanHttp(
      {
        prisma,
        ledger,
        base,
        creator,
        member,
        compliance,
        fraud,
        stranger,
        walletA,
        walletB,
        pricingId: pricing.id,
        fundingId: funding.id,
        actor,
        request,
      },
      "DEFER",
    );
    await exerciseRefundReplanHttp(
      {
        prisma,
        ledger,
        base,
        creator,
        member,
        compliance,
        fraud,
        stranger,
        walletA,
        walletB,
        pricingId: pricing.id,
        fundingId: funding.id,
        actor,
        request,
      },
      "REDUCED_PAYOUT",
      false,
      true,
    );
    const cycle = await exerciseSharedCycleHttp({
      prisma,
      ledger,
      base,
      creator,
      member,
      compliance,
      fraud,
      stranger,
      walletA,
      walletB,
      pricingId: pricing.id,
      fundingId: funding.id,
      actor,
      request,
    });
    for (const [suffix, mode] of [
      ["shared_three", "THREE"],
      ["shared_indivisible", "INDIVISIBLE"],
      ["shared_exact", "EXACT"],
    ] as const) {
      await exerciseSharedPayoutHttp(
        {
          prisma,
          ledger,
          base,
          creator,
          member,
          compliance,
          fraud,
          stranger,
          walletA,
          walletB,
          pricingId: pricing.id,
          fundingId: funding.id,
          actor,
          request,
        },
        suffix,
        mode,
      );
    }
    await exerciseSharedPayoutHttp({
      prisma,
      ledger,
      base,
      creator,
      member,
      compliance,
      fraud,
      stranger,
      walletA,
      walletB,
      pricingId: pricing.id,
      fundingId: funding.id,
      actor,
      request,
    });
    await exerciseAutomaticRefund(
      {
        prisma,
        ledger,
        base,
        creator,
        member,
        compliance,
        fraud,
        stranger,
        walletA,
        walletB,
        pricingId: pricing.id,
        fundingId: funding.id,
        actor,
        request,
      },
      cycle.reference,
      app.get(TontineRefundSettlementService),
    );
    await exerciseReplacementHttp({
      prisma,
      ledger,
      base,
      creator,
      member,
      compliance,
      fraud,
      stranger,
      walletA,
      walletB,
      pricingId: pricing.id,
      fundingId: funding.id,
      actor,
      request,
    });
    await exerciseIncidentsHttp({
      prisma,
      ledger,
      base,
      creator,
      member,
      compliance,
      fraud,
      stranger,
      walletA,
      walletB,
      pricingId: pricing.id,
      fundingId: funding.id,
      actor,
      request,
    });
    await exerciseDisputesHttp({
      prisma,
      ledger,
      base,
      creator,
      member,
      compliance,
      fraud,
      stranger,
      walletA,
      walletB,
      pricingId: pricing.id,
      fundingId: funding.id,
      actor,
      request,
    });
    await exerciseCompletionHttp(
      {
        prisma,
        ledger,
        base,
        creator,
        member,
        compliance,
        fraud,
        stranger,
        walletA,
        walletB,
        pricingId: pricing.id,
        fundingId: funding.id,
        actor,
        request,
      },
      app.get(TontineCompletionService),
    );
    await exerciseTerminalHttp({
      prisma,
      ledger,
      base,
      creator,
      member,
      compliance,
      fraud,
      stranger,
      walletA,
      walletB,
      pricingId: pricing.id,
      fundingId: funding.id,
      actor,
      request,
    });
    await exerciseSchedulerLifecycle(
      {
        prisma,
        ledger,
        base,
        creator,
        member,
        compliance,
        fraud,
        stranger,
        walletA,
        walletB,
        pricingId: pricing.id,
        fundingId: funding.id,
        actor,
        request,
      },
      app.get(TontineContributionProcessor),
    );
    await exerciseExpiryLifecycle(
      {
        prisma,
        ledger,
        base,
        creator,
        member,
        compliance,
        fraud,
        stranger,
        walletA,
        walletB,
        pricingId: pricing.id,
        fundingId: funding.id,
        actor,
        request,
      },
      app.get(TontineInvitationProcessor),
      app.get(TontineDecisionProcessor),
    );
    await exerciseRefundReplanHttp(
      {
        prisma,
        ledger,
        base,
        creator,
        member,
        compliance,
        fraud,
        stranger,
        walletA,
        walletB,
        pricingId: pricing.id,
        fundingId: funding.id,
        actor,
        request,
      },
      "REDUCED_PAYOUT",
      false,
      true,
      true,
    );
    await exerciseWalletStatementHttp(
      {
        prisma,
        ledger,
        base,
        creator,
        member,
        compliance,
        fraud,
        stranger,
        walletA,
        walletB,
        pricingId: pricing.id,
        fundingId: funding.id,
        actor,
        request,
      },
      storage.objects,
      app.get(WalletStatementService),
    );
    await prisma.userSession.update({
      where: { id: creator.session.id },
      data: { revokedAt: new Date(), status: "REVOKED" },
    });
    await request(path + "payout-receipt", creator.token, 401);
  },
);
