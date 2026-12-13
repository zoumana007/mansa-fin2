import assert from "node:assert/strict";
import test from "node:test";
import { parsePersonalTransferLink } from "../src/api/personal-transfer-link";

test("personal QR links expose only a recipient, never payment instructions", () => {
  assert.equal(parsePersonalTransferLink("mansa://transfer/awa.traore"), "awa.traore");
  for (const value of ["https://mansa.test/transfer/awa", "mansa://transfer/awa?amount=10", "mansa://transfer/awa/10", "mansa://transfer/awa%2F10", "mansa://request/awa"]) {
    assert.equal(parsePersonalTransferLink(value), null);
  }
});
