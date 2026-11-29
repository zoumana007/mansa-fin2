import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { ConflictException } from "@nestjs/common";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import { SubscriptionGovernanceService } from "../src/subscription/subscription-governance.service.js";

const url = process.env.SUBSCRIPTION_TEST_DATABASE_URL;

void test("invoice issuance is atomic on PostgreSQL", { skip: url === undefined }, async (t) => {
  assert.ok(url);
  const target = new URL(url);
  assert.ok(["localhost", "127.0.0.1"].includes(target.hostname));
  assert.equal(target.pathname, "/mansa_invoice_test");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  t.after(async () => {
    await prisma.$disconnect();
  });
  const issuer = randomUUID();
  await prisma.subscriptionLegalEntity.create({
    data: {
      ownerType: "MANSA",
      ownerReference: issuer,
      countryCode: "ML",
      legalName: "Test invoice issuer",
      address: { city: "Bamako" },
      active: true,
    },
  });
  const user = await prisma.user.create({ data: { email: `${issuer}@example.test` } });
  const plan = await prisma.subscriptionPlan.create({
    data: {
      publicReference: issuer,
      ownerType: "MANSA",
      ownerReference: issuer,
      internalCode: issuer,
      name: "Invoice concurrency test",
      type: "FIXED_RECURRING",
    },
  });
  const version = await prisma.subscriptionPlanVersion.create({
    data: {
      planId: plan.id,
      versionNumber: 1,
      effectiveAt: new Date(),
      currencyCode: "XOF",
      baseAmount: 1000n,
      billingInterval: "MONTH",
      termsVersion: "test",
    },
  });
  const subscription = await prisma.subscription.create({
    data: {
      publicReference: randomUUID(),
      subscriberUserId: user.id,
      planVersionId: version.id,
      currencyCode: "XOF",
      startedAt: new Date(),
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(),
      countryCode: "ML",
      environment: "test",
    },
  });
  async function draft(day: number) {
    return prisma.subscriptionInvoice.create({
      data: {
        publicReference: randomUUID(),
        subscriptionId: subscription.id,
        currencyCode: "XOF",
        subtotalAmount: 1000n,
        totalAmount: 1000n,
        periodStart: new Date(Date.UTC(2026, 0, day)),
        periodEnd: new Date(Date.UTC(2026, 0, day + 1)),
      },
    });
  }
  const service = new SubscriptionGovernanceService(prisma as PrismaService);

  await t.test("concurrent requests for one draft create one number and document", async () => {
    const invoice = await draft(1);
    const outcomes = await Promise.allSettled(
      Array.from({ length: 4 }, () => service.issueInvoice(invoice.publicReference)),
    );
    assert.equal(outcomes.filter((outcome) => outcome.status === "fulfilled").length, 1);
    for (const outcome of outcomes) {
      if (outcome.status === "rejected") assert.ok(outcome.reason instanceof ConflictException);
    }
    assert.equal(await prisma.financialDocument.count({ where: { userId: user.id } }), 1);
    const sequence = await prisma.subscriptionInvoiceNumberSequence.findFirstOrThrow({
      where: { issuerReference: issuer },
    });
    assert.equal(sequence.nextValue, 2);
  });

  await t.test("different invoices share a gap-free series under concurrency", async () => {
    const invoices = await Promise.all([2, 3, 4].map(draft));
    const issued = await Promise.all(
      invoices.map((invoice) => service.issueInvoice(invoice.publicReference)),
    );
    assert.deepEqual(
      issued.map((invoice) => Number(invoice.legalNumber?.split("-").at(-1))).sort(),
      [2, 3, 4],
    );
  });

  await t.test("document failure rolls back both counter and invoice", async () => {
    const invoice = await draft(5);
    const failing = new SubscriptionGovernanceService({
      $transaction: (run: (database: Prisma.TransactionClient) => Promise<unknown>) =>
        prisma.$transaction((database) => {
          return run(
            new Proxy(database, {
              get(target, key) {
                if (key === "financialDocument")
                  return {
                    create: () => {
                      throw new Error("Injected document failure");
                    },
                  };
                const value: unknown = Reflect.get(target, key);
                return value;
              },
            }),
          );
        }),
    } as PrismaService);
    await assert.rejects(
      failing.issueInvoice(invoice.publicReference),
      /Injected document failure/,
    );
    const unchanged = await prisma.subscriptionInvoice.findUniqueOrThrow({
      where: { id: invoice.id },
    });
    assert.equal(unchanged.status, "DRAFT");
    assert.equal(unchanged.legalNumber, null);
    const sequence = await prisma.subscriptionInvoiceNumberSequence.findFirstOrThrow({
      where: { issuerReference: issuer },
    });
    assert.equal(sequence.nextValue, 5);
    const retried = await service.issueInvoice(invoice.publicReference);
    assert.ok(retried.legalNumber?.endsWith("00000005"));
  });
});
