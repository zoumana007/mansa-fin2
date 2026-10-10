import assert from "node:assert/strict";
import test from "node:test";
import { listDisputeQueue } from "../src/tontine/tontine-dispute-review";
import { downloadTontineDisputeEvidenceForReview } from "../src/tontine/tontine-incident-download";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "operator-token",
  access: {
    authenticated: true,
    mfaVerified: true,
    permissions: new Set(["tontine.admin.resolve_dispute"]),
  },
};
void test("queue filters use the protected uncached route and preserve pagination cursor", async () => {
  await listDisputeQueue(
    session,
    { environment: "development", search: "famille", cursor: "tndsp_test" },
    (input, init) => {
      assert.equal(
        input,
        "https://api.mansa.test/v1/tontines/review/disputes?environment=development&search=famille&cursor=tndsp_test",
      );
      assert.equal(init?.cache, "no-store");
      return Promise.resolve(new Response('{"items":[],"nextCursor":null}'));
    },
  );
});
void test("dispute download requires dedicated MFA permission and rejects non-PDF or incomplete responses", async () => {
  let calls = 0;
  const fetcher = () => {
    calls++;
    return Promise.resolve(
      new Response("%PDF-test", {
        headers: { "content-type": "application/pdf", "content-length": "9" },
      }),
    );
  };
  for (const access of [
    { ...session.access, mfaVerified: false },
    { ...session.access, permissions: new Set(["tontine.compliance.review"]) },
  ]) {
    await assert.rejects(
      downloadTontineDisputeEvidenceForReview({ ...session, access }, "g", "d", "e", fetcher),
    );
    await assert.rejects(
      listDisputeQueue({ ...session, access }, { environment: "development" }, fetcher),
    );
  }
  assert.equal(calls, 0);
  const result = await downloadTontineDisputeEvidenceForReview(session, "g", "d", "e", fetcher);
  assert.equal(result.filename, "mansa-preuve-litige-tontine.pdf");
  for (const type of ["image/png", "text/html"])
    await assert.rejects(
      downloadTontineDisputeEvidenceForReview(session, "g", "d", "e", () =>
        Promise.resolve(
          new Response("abc", { headers: { "content-type": type, "content-length": "3" } }),
        ),
      ),
    );
  await assert.rejects(
    downloadTontineDisputeEvidenceForReview(session, "g", "d", "e", () =>
      Promise.resolve(
        new Response("abc", {
          headers: { "content-type": "application/pdf", "content-length": "4" },
        }),
      ),
    ),
  );
});
