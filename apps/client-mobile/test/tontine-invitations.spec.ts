import assert from "node:assert/strict";
import { test } from "node:test";
import { tontineInvitationInput } from "../src/services/tontine-invitations";

void test("normalizes a Mansa handle and preserves expiration", () => {
  const date = new Date("2027-01-01T23:59:59Z");
  assert.deepEqual(tontineInvitationInput(" @Mansa_User ", date, 0), {
    recipientHandle: "mansa_user",
    expiresAt: date.toISOString(),
  });
});
void test("rejects invalid handles and invalid or expired invitations", () => {
  for (const handle of ["", "ab", "a b c", "@@mansa", "a".repeat(31)])
    assert.throws(() => tontineInvitationInput(handle, new Date(1000), 0));
  for (const date of [new Date(NaN), new Date(0), new Date(1000)])
    assert.throws(() => tontineInvitationInput("mansa", date, 1000));
});

void test("accepts dots and hyphens supported by the server contract", () => {
  assert.equal(tontineInvitationInput("@ama.do-u", new Date(1000), 0).recipientHandle, "ama.do-u");
});
