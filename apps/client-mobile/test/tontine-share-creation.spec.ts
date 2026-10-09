import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createClientTontineParticipationShare,
  type ClientTontineDetail,
  type ClientTontineParticipationShare,
} from "../src/api/tontines";
import {
  prepareTontineShare,
  tontinePercentageBps,
  tontineShareCandidates,
} from "../src/services/tontine-share-creation";

const detail: ClientTontineDetail = {
  publicReference: "tnt_test",
  name: "Test",
  description: null,
  type: "ROTATING",
  status: "DRAFT",
  countryCode: "ML",
  currencyCode: "XOF",
  contributionAmount: "10000",
  frequency: "MONTHLY",
  memberTargetCount: 3,
  minMemberCount: 2,
  startDate: null,
  visibility: "PRIVATE",
  rotationMethod: "FIXED_ORDER",
  sharePolicy: {
    multipleIndividualPartsAllowed: true,
    coOwnedPartsAllowed: true,
    maxPartsPerMember: 3,
  },
  deathPolicy: null,
  governancePolicy: null,
  members: ["amina", "fatou", "moussa"].map((mansaIdentifier) => ({
    status: "ACTIVE",
    role: "MEMBER",
    rotationPosition: null,
    user: { profile: { firstName: null, mansaIdentifier } },
  })),
};
void test("parses percentages without floating-point rounding", () => {
  assert.equal(tontinePercentageBps("33,34"), 3334);
  assert.equal(tontinePercentageBps("100"), 10000);
  for (const value of ["0", "-1", "100.01", "1.001", "NaN", "1e2", "", ".5"])
    assert.throws(() => tontinePercentageBps(value));
});
void test("individual, two-holder and three-holder parts preserve exact allocations", () => {
  assert.deepEqual(prepareTontineShare(detail, [], "INDIVIDUAL", ["amina"], []).amounts, ["10000"]);
  assert.deepEqual(
    prepareTontineShare(detail, [], "SHARED", ["amina", "fatou"], ["75", "25"]).amounts,
    ["7500", "2500"],
  );
  const part = prepareTontineShare(
    detail,
    [],
    "SHARED",
    ["amina", "fatou", "moussa"],
    ["33.33", "33.33", "33.34"],
  );
  assert.deepEqual(part.input.allocationBps, [3333, 3333, 3334]);
  assert.deepEqual(part.amounts, ["3333", "3333", "3334"]);
});
void test("incomplete, duplicate and external holders cannot reach submission", () => {
  for (const handles of [[], ["amina"], ["amina", "amina"], ["amina", "unknown"]])
    assert.throws(() => prepareTontineShare(detail, [], "SHARED", handles, ["50", "50"]));
  assert.throws(() =>
    prepareTontineShare(detail, [], "SHARED", ["amina", "fatou"], ["33.33", "33.33"]),
  );
});
void test("frozen state, disabled shared parts and indivisible money fail closed", () => {
  for (const changed of [
    { ...detail, status: "ACTIVE" },
    { ...detail, contributionAmount: "1" },
    { ...detail, sharePolicy: null },
  ])
    assert.throws(() =>
      prepareTontineShare(changed, [], "SHARED", ["amina", "fatou"], ["50", "50"]),
    );
});
void test("all proposed holdings count toward limits, but cancelled parts do not", () => {
  const share: ClientTontineParticipationShare = {
    publicReference: "tns_test",
    shareNumber: 1,
    payoutMode: "INDIVIDUAL",
    status: "PENDING_ACCEPTANCE",
    holders: [
      {
        allocationBps: 10000,
        acceptedAt: null,
        member: { user: { profile: { firstName: null, mansaIdentifier: "amina" } } },
      },
    ],
  };
  const limited = {
    ...detail,
    sharePolicy: {
      multipleIndividualPartsAllowed: false,
      coOwnedPartsAllowed: true,
      maxPartsPerMember: 1,
    },
  };
  assert.throws(() => prepareTontineShare(limited, [share], "INDIVIDUAL", ["amina"], []));
  assert.throws(() =>
    prepareTontineShare(limited, [share], "SHARED", ["amina", "fatou"], ["50", "50"]),
  );
  assert.equal(
    prepareTontineShare(limited, [{ ...share, status: "CANCELLED" }], "INDIVIDUAL", ["amina"], [])
      .amounts[0],
    "10000",
  );
});
void test("removed or suspended members cannot be selected", () => {
  const changed = {
    ...detail,
    members: detail.members.map((member) => ({ ...member, status: "REMOVED" })),
  };
  assert.deepEqual(tontineShareCandidates(changed), []);
});
void test("large integer amounts retain exact units", () => {
  const large = { ...detail, contributionAmount: "90071992547410000" };
  assert.deepEqual(
    prepareTontineShare(large, [], "SHARED", ["amina", "fatou"], ["75", "25"]).amounts,
    ["67553994410557500", "22517998136852500"],
  );
});

void test("authenticated part creation sends the stable key and preserves holder order", async () => {
  const input = {
    ...prepareTontineShare(detail, [], "SHARED", ["fatou", "amina"], ["25", "75"]).input,
    idempotencyKey: "share-stable-key",
  };
  const session = {
    apiBaseUrl: "https://api.example.test",
    accessToken: "test-token",
    payerWalletId: "wallet",
  };
  const fetcher: typeof fetch = (url, init) => {
    assert.equal(
      typeof url === "string" ? url : "",
      "https://api.example.test/v1/tontines/tnt_test/participation-shares",
    );
    assert.equal(init?.method, "POST");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer test-token");
    assert.equal(typeof init.body, "string");
    assert.deepEqual(JSON.parse(init.body as string), input);
    return Promise.resolve(
      new Response(
        JSON.stringify({
          publicReference: "tns_test",
          shareNumber: 1,
          status: "PENDING_ACCEPTANCE",
          payoutMode: "SHARED",
        }),
      ),
    );
  };
  const result = await createClientTontineParticipationShare(
    session,
    detail.publicReference,
    input,
    fetcher,
  );
  assert.equal(result.status, "PENDING_ACCEPTANCE");
});
