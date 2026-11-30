import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("a tontine draft snapshots validated share, death, and governance policies", async () => {
  let createInput: { data: Record<string, unknown> } | undefined;
  const database = {
    tontine: {
      create: (input: { data: Record<string, unknown> }) => {
        createInput = input;
        return Promise.resolve({
          publicReference: "tnt_reference",
          status: "DRAFT",
          createdAt: new Date(0),
        });
      },
    },
  };
  const prisma = {
    $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);

  await service.createDraft(
    {
      name: "Solidarité",
      type: "ROTATING_STANDARD",
      countryCode: "ML",
      currencyCode: "XOF",
      contributionAmount: "10000",
      frequency: "MONTHLY",
      memberTargetCount: 10,
      minMemberCount: 5,
      maxMemberCount: 10,
      startDate: "2030-01-01T10:00:00.000Z",
      contributionDueTime: "09:00",
      gracePeriodMinutes: 60,
      rotationMethod: "FIXED_ORDER",
      termsVersion: "v1",
      environment: "sandbox",
      sharePolicy: {
        multipleIndividualPartsAllowed: true,
        coOwnedPartsAllowed: true,
        maxPartsPerMember: 3,
      },
      deathPolicy: {
        policy: "SUCCESSION_RESPONSIBILITY",
        contributionAfterDeath: "REPLACEMENT",
        requireBeneficiary: true,
      },
    },
    "creator-id",
  );

  assert.ok(createInput);
  const data = createInput.data;
  assert.deepEqual(data.sharePolicy, {
    multipleIndividualPartsAllowed: true,
    coOwnedPartsAllowed: true,
    maxPartsPerMember: 3,
  });
  assert.deepEqual(data.deathPolicy, {
    policy: "SUCCESSION_RESPONSIBILITY",
    contributionAfterDeath: "REPLACEMENT",
    requireBeneficiary: true,
    settlement: "REQUIRES_REPORTED_INCIDENT_EVIDENCE_AND_COMPLIANCE_REVIEW",
  });
  assert.deepEqual(data.governancePolicy, {
    requireUnanimousAcceptance: true,
    creatorMayProposeChanges: true,
    memberApprovalRequiredForMaterialChanges: true,
  });
  const ruleVersions = data.ruleVersions as { create: { policySnapshot: Record<string, unknown> } };
  assert.deepEqual(ruleVersions.create.policySnapshot.sharePolicy, data.sharePolicy);
});

void test("an invalid maximum number of tontine parts is rejected before persistence", async () => {
  const service = new TontineService({} as never, {} as never, {} as never);
  await assert.rejects(
    service.createDraft(
      {
        name: "Solidarité",
        type: "ROTATING_STANDARD",
        countryCode: "ML",
        currencyCode: "XOF",
        contributionAmount: "10000",
        frequency: "MONTHLY",
        memberTargetCount: 10,
        minMemberCount: 5,
        maxMemberCount: 10,
        startDate: "2030-01-01T10:00:00.000Z",
        contributionDueTime: "09:00",
        gracePeriodMinutes: 60,
        rotationMethod: "FIXED_ORDER",
        termsVersion: "v1",
        environment: "sandbox",
        sharePolicy: { maxPartsPerMember: 11 },
      },
      "creator-id",
    ),
    /share rules are invalid/,
  );
});
