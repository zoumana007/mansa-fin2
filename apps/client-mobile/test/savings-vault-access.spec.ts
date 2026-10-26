import assert from "node:assert/strict";
import test from "node:test";
import { savingsVaultAccess } from "../src/utils/savings-vault-access";
import { parseSavingsVaults } from "../src/api/savings-contract";
import type { ClientSavingsVault } from "../src/api/savings";

const vault: ClientSavingsVault = {
  id: "vault",
  walletId: "wallet",
  title: "Projet",
  category: "voyage",
  imageUrl: null,
  targetAmount: null,
  targetDate: null,
  balance: "9007199254740993",
  status: "ACTIVE",
  visibility: "SHARED",
  withdrawalPolicy: "OWNER_APPROVAL",
  wallet: { id: "wallet", countryCode: "ML", currencyCode: "XOF", environment: "SANDBOX" },
};

void test("shared roles enable only their actual operations, never implicit ownership", () => {
  assert.deepEqual(savingsVaultAccess({ ...vault, accessRole: "OWNER" }), {
    owner: true,
    canFund: true,
    canWithdraw: true,
    label: "Votre coffre",
  });
  const contributor = savingsVaultAccess({ ...vault, accessRole: "CONTRIBUTOR" });
  assert.equal(contributor.owner, false);
  assert.equal(contributor.canFund, true);
  assert.equal(contributor.canWithdraw, true);
  for (const role of [undefined, "VIEWER"] as const) {
    const access = savingsVaultAccess(role === undefined ? vault : { ...vault, accessRole: role });
    assert.equal(access.owner, false);
    assert.equal(access.canFund, false);
    assert.equal(access.canWithdraw, false);
  }
  assert.equal(
    savingsVaultAccess({ ...vault, accessRole: "CONTRIBUTOR", withdrawalPolicy: "FREE" })
      .canWithdraw,
    false,
  );
  assert.equal(
    savingsVaultAccess({ ...vault, accessRole: "CONTRIBUTOR", visibility: "PRIVATE" }).canFund,
    false,
  );
  assert.equal(
    savingsVaultAccess({ ...vault, accessRole: "OWNER", status: "PAUSED" }).canFund,
    false,
  );
});

void test("role contract preserves exact money and refuses unknown authority values", () => {
  assert.equal(
    parseSavingsVaults([{ ...vault, accessRole: "CONTRIBUTOR" }])[0]?.accessRole,
    "CONTRIBUTOR",
  );
  assert.equal(
    parseSavingsVaults([{ ...vault, accessRole: "VIEWER" }])[0]?.balance,
    "9007199254740993",
  );
  assert.throws(() => parseSavingsVaults([{ ...vault, accessRole: "ADMIN" }]));
  const legacy = parseSavingsVaults([vault])[0];
  assert.ok(legacy);
  assert.equal(savingsVaultAccess(legacy).owner, false);
});
