import assert from "node:assert/strict";
import test from "node:test";
import { NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../src/database/prisma.service.js";
import { JiniService } from "../src/jini/jini.service.js";

function fixture(countryCode: string | null) {
  const audits: unknown[] = [];
  const prisma = {
    user: {
      findUnique: () => Promise.resolve(countryCode === null ? null : { countryCode }),
    },
    accessAudit: {
      create: (input: unknown) => {
        audits.push(input);
        return Promise.resolve();
      },
    },
  };
  return { audits, service: new JiniService(prisma as unknown as PrismaService) };
}

void test("Jini resolves a metadata-only, versioned context and audits no financial data", async () => {
  const { audits, service } = fixture("ML");
  const context = await service.resolveClientContext("user-id", {
    route: "ACTIVITY",
    language: "fr-FR",
    appVersion: "1.2.3",
    productKey: "wallet.activity",
  });

  assert.deepEqual(
    { ...context, resolvedAt: "redacted" },
    {
      schemaVersion: 1,
      surface: "CLIENT_MOBILE",
      route: "ACTIVITY",
      language: "fr-FR",
      countryCode: "ML",
      appVersion: "1.2.3",
      productKey: "wallet.activity",
      resolvedAt: "redacted",
    },
  );
  assert.deepEqual(audits, [
    {
      data: {
        actorUserId: "user-id",
        action: "jini.context.resolved",
        targetType: "JINI_CONTEXT",
        targetId: "user-id",
        newValue: {
          schemaVersion: 1,
          surface: "CLIENT_MOBILE",
          route: "ACTIVITY",
          language: "fr-FR",
          appVersion: "1.2.3",
          productKey: "wallet.activity",
        },
      },
    },
  ]);
});

void test("Jini cannot resolve a context for an unknown authenticated user", async () => {
  const { audits, service } = fixture(null);
  await assert.rejects(
    service.resolveClientContext("missing-user", {
      route: "HOME",
      language: "fr",
      appVersion: "1",
    }),
    NotFoundException,
  );
  assert.deepEqual(audits, []);
});
