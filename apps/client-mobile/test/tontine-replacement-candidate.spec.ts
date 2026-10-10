import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getClientTontineReplacementTerms,
  listClientTontineReplacementInvitations,
} from "../src/api/tontines";
const session = {
  apiBaseUrl: "https://api.example.test/",
  accessToken: "test",
  payerWalletId: "wallet",
};
void test("candidate invitations and terms are authenticated read-only scoped requests", async () => {
  const paths: string[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    await Promise.resolve();
    const path = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    paths.push(path);
    assert.equal(init?.method, "GET");
    assert.equal((init.headers as Record<string, string>).authorization, "Bearer test");
    assert.equal(init.body, undefined);
    return new Response(
      JSON.stringify(
        path.endsWith("/me") ? [] : { decisionReference: "decision", termsVersion: "v1" },
      ),
    );
  };
  assert.deepEqual(await listClientTontineReplacementInvitations(session, fetcher), []);
  const terms = await getClientTontineReplacementTerms(
    session,
    "group/other",
    "decision?x",
    fetcher,
  );
  assert.equal(terms.termsVersion, "v1");
  assert.deepEqual(paths, [
    "https://api.example.test/v1/tontines/replacement-invitations/me",
    "https://api.example.test/v1/tontines/group%2Fother/replacement-decisions/decision%3Fx/terms",
  ]);
});
