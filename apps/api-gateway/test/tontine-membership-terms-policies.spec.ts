import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("membership terms disclose the versioned share, death, and governance policies", async () => {
  const policySnapshot = {
    sharePolicy: {
      multipleIndividualPartsAllowed: true,
      coOwnedPartsAllowed: true,
      maxPartsPerMember: 3,
    },
  };
  const prisma = {
    tontineMember: {
      findFirst: () =>
        Promise.resolve({
          termsVersionAccepted: null,
          termsAcceptedAt: null,
          tontine: {
            publicReference: "tnt_reference",
            name: "Solidarité",
            termsVersion: "v1",
            contributionAmount: 10000n,
            currencyCode: "XOF",
            frequency: "MONTHLY",
            startDate: new Date("2030-01-01T10:00:00.000Z"),
            rotationMethod: "FIXED_ORDER",
            sharePolicy: policySnapshot.sharePolicy,
            deathPolicy: { policy: "FAMILY_PROTECTION" },
            governancePolicy: { requireUnanimousAcceptance: true },
            ruleVersions: [
              {
                version: 1,
                effectiveAt: new Date(0),
                frequencyRule: { frequency: "MONTHLY" },
                gracePeriodMinutes: 60,
                latePolicyRef: null,
                replacementPolicyRef: null,
                payoutPolicyRef: null,
                policySnapshot,
              },
            ],
          },
        }),
    },
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);

  const result = await service.membershipTerms("member-id", "tnt_reference");

  assert.deepEqual(result.policies.share, policySnapshot.sharePolicy);
  assert.deepEqual(result.activeRule?.policySnapshot, policySnapshot);
});
