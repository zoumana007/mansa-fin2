import assert from "node:assert/strict";
import test from "node:test";
import { walletStatementPdfFileName, walletStatementPdfUrl } from "../src/api/wallet-statement-pdf";

const reference = `fnd_${"a".repeat(40)}`;
const session = {
  apiBaseUrl: "https://api.mansa.test/",
  accessToken: "test",
  payerWalletId: "wallet",
};
void test("Wallet PDF uses a bounded opaque reference, authenticated route and stable filename without credentials in URL", () => {
  assert.equal(
    walletStatementPdfUrl(session, reference),
    `https://api.mansa.test/v1/financial-documents/me/wallet-statements/${reference}/pdf`,
  );
  assert.equal(walletStatementPdfFileName(reference), `mansa-wallet-${reference}.pdf`);
  assert.ok(
    walletStatementPdfUrl(
      { ...session, apiBaseUrl: "http://127.0.0.1:3000" },
      reference,
    ).startsWith("http://127.0.0.1:3000/"),
  );
  for (const invalid of ["../private", `${reference}?token=secret`, "fnd_", "x".repeat(500)]) {
    assert.throws(() => walletStatementPdfUrl(session, invalid));
    assert.throws(() => walletStatementPdfFileName(invalid));
  }
  for (const apiBaseUrl of [
    "http://api.mansa.test",
    "https://user:password@api.mansa.test",
    "https://api.mansa.test?token=secret",
    "file:///private",
    "https://api.mansa.test/#token",
  ])
    assert.throws(() => walletStatementPdfUrl({ ...session, apiBaseUrl }, reference));
});
