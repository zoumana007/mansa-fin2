import assert from "node:assert/strict";
import test from "node:test";
import { NotFoundException } from "@nestjs/common";
import { FinancialDocumentService } from "../src/financial-document/financial-document.service.js";

void test("financial document reads are owner-scoped and never select artifact storage keys", async () => {
  const calls: unknown[] = [];
  const service = new FinancialDocumentService({
    financialDocument: {
      findMany: (input: unknown) => {
        calls.push(input);
        return Promise.resolve([]);
      },
      findFirst: (input: unknown) => {
        calls.push(input);
        return Promise.resolve(null);
      },
    },
  } as never);

  await service.listSelf("owner-a");
  await assert.rejects(
    service.getSelf("00000000-0000-4000-8000-000000000001", "owner-b"),
    NotFoundException,
  );

  assert.deepEqual(calls[0], expectOwnerQuery("owner-a"));
  assert.deepEqual((calls[1] as { where: unknown }).where, {
    id: "00000000-0000-4000-8000-000000000001",
    userId: "owner-b",
  });
  assert.equal(JSON.stringify(calls).includes("artifactStorageKey"), false);
});

function expectOwnerQuery(userId: string) {
  return {
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      publicReference: true,
      documentType: true,
      status: true,
      countryCode: true,
      currencyCode: true,
      periodStart: true,
      periodEnd: true,
      createdAt: true,
      issuedAt: true,
      voidedAt: true,
      subscriptionInvoice: { select: { publicReference: true } },
      versions: {
        orderBy: { versionNumber: "desc" },
        take: 1,
        select: {
          versionNumber: true,
          templateVersion: true,
          locale: true,
          contentHash: true,
          generatedAt: true,
        },
      },
    },
  };
}
