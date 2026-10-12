import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  configureRefundMode,
  parseRefundMode,
  readRefundMode,
} from "../src/tontine/tontine-refund-mode";
void test("approved formula is explicit, inactive and cannot include fees or remove consent", () => {
  const formula = {
    version: 1,
    code: "ELIGIBLE_REMAINING_PRINCIPAL",
    refundFees: false,
    refundTaxes: false,
    requireUnanimousConsent: true,
    requireFundVerification: true,
  };
  const mode = {
    version: 1,
    mode: "AUTOMATIC",
    automaticExecutionEnabled: false,
    readiness: "REFUND_EXECUTION_NOT_IMPLEMENTED",
    requiresApprovedFormula: false,
    formula,
  };
  assert.equal(parseRefundMode(mode).formula?.code, formula.code);
  const activated = {
    ...mode,
    automaticExecutionEnabled: true,
    readiness: "AUTOMATIC_EXECUTION_CONFIGURED",
  };
  assert.equal(parseRefundMode(activated).automaticExecutionEnabled, true);
  assert.throws(() => parseRefundMode({ ...activated, formula: null }));
  assert.throws(() => parseRefundMode({ ...activated, mode: "MANUAL" }));
  for (const change of [
    { refundFees: true },
    { refundTaxes: true },
    { requireUnanimousConsent: false },
    { requireFundVerification: false },
    { version: 2 },
  ])
    assert.throws(() => parseRefundMode({ ...mode, formula: { ...formula, ...change } }));
});
const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "test-token",
  access: {
    authenticated: true,
    mfaVerified: true,
    permissions: new Set(["tontine.compliance.review"]),
  },
};
const context = { reference: "tnt_test", countryCode: "ML", environment: "SANDBOX" };
const manual = {
  version: 1,
  mode: "MANUAL",
  automaticExecutionEnabled: false,
  readiness: "REFUND_EXECUTION_NOT_IMPLEMENTED",
  requiresApprovedFormula: false,
};
void test("explicit automatic activation is transmitted as a boolean and only accepted with the approved formula", async () => {
  const automatic = {
    ...manual,
    mode: "AUTOMATIC",
    automaticExecutionEnabled: true,
    readiness: "AUTOMATIC_EXECUTION_CONFIGURED",
    formula: {
      version: 1,
      code: "ELIGIBLE_REMAINING_PRINCIPAL",
      refundFees: false,
      refundTaxes: false,
      requireUnanimousConsent: true,
      requireFundVerification: true,
    },
  };
  const result = await configureRefundMode(
    session,
    context,
    { mode: "AUTOMATIC", note: "Règles validées", enableAutomaticExecution: true },
    (_url, options) => {
      assert.ok(options);
      assert.equal(typeof options.body, "string");
      const body: unknown = JSON.parse(options.body as string);
      assert.deepEqual(body, {
        countryCode: "ML",
        environment: "SANDBOX",
        mode: "AUTOMATIC",
        note: "Règles validées",
        enableAutomaticExecution: true,
      });
      return Promise.resolve(Response.json(automatic));
    },
  );
  assert.equal(result.automaticExecutionEnabled, true);
});

void test("protected refund read and write preserve context, Bearer and no-store", async () => {
  await readRefundMode(session, context, (url, options) => {
    assert.equal(
      url,
      "https://api.mansa.test/v1/tontines/tnt_test/refund-mode?countryCode=ML&environment=SANDBOX",
    );
    assert.equal(options?.cache, "no-store");
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    assert.equal(options.method, "GET");
    assert.equal(new Headers(options.headers).get("authorization"), "Bearer test-token");
    return Promise.resolve(Response.json(manual));
  });
  const automatic = { ...manual, mode: "AUTOMATIC", requiresApprovedFormula: true };
  const result = await configureRefundMode(
    session,
    context,
    { mode: "AUTOMATIC", note: "  Choix validé  " },
    (_url, options) => {
      assert.equal(options?.method, "POST");
      assert.equal(typeof options.body, "string");
      assert.deepEqual(JSON.parse(options.body as string), {
        countryCode: "ML",
        environment: "SANDBOX",
        mode: "AUTOMATIC",
        note: "Choix validé",
      });
      return Promise.resolve(Response.json(automatic));
    },
  );
  assert.equal(result.mode, "AUTOMATIC");
  assert.equal(result.automaticExecutionEnabled, false);
});

void test("permission, MFA, untrusted URLs and invalid contexts fail before any request", async () => {
  let calls = 0;
  const fetcher = () => {
    calls++;
    return Promise.resolve(Response.json(manual));
  };
  for (const access of [
    { ...session.access, authenticated: false },
    { ...session.access, mfaVerified: false },
    { ...session.access, permissions: new Set<string>() },
  ]) {
    await assert.rejects(readRefundMode({ ...session, access }, context, fetcher));
    await assert.rejects(
      configureRefundMode(
        { ...session, access },
        context,
        { mode: "MANUAL", note: "Validé" },
        fetcher,
      ),
    );
  }
  for (const apiBaseUrl of [
    "http://api.mansa.test",
    "https://user:pass@api.mansa.test",
    "https://api.mansa.test?token=x",
    "https://api.mansa.test#x",
  ])
    await assert.rejects(readRefundMode({ ...session, apiBaseUrl }, context, fetcher));
  await assert.rejects(readRefundMode(session, { ...context, reference: "../another" }, fetcher));
  await assert.rejects(
    configureRefundMode(session, context, { mode: "MANUAL", note: " " }, fetcher),
  );
  assert.equal(calls, 0);
});

void test("incomplete or falsely activated responses cannot masquerade as an available refund", async () => {
  for (const value of [
    null,
    {},
    { ...manual, automaticExecutionEnabled: true },
    { ...manual, readiness: "READY" },
    { ...manual, mode: "AUTOMATIC" },
    { ...manual, version: 2 },
  ]) {
    assert.throws(() => parseRefundMode(value));
    await assert.rejects(
      readRefundMode(session, context, () => Promise.resolve(Response.json(value))),
    );
  }
  let calls = 0;
  await assert.rejects(
    configureRefundMode(session, context, { mode: "MANUAL", note: "Validé" }, () => {
      calls++;
      return Promise.resolve(new Response("", { status: 409 }));
    }),
  );
  assert.equal(calls, 1);
});

void test("Control wiring remounts per session and writes are confirmed then re-read", async () => {
  const workspace = await readFile(
    new URL("../src/components/TontineRefundModeWorkspace.tsx", import.meta.url),
    "utf8",
  );
  const shell = await readFile(
    new URL("../src/components/LockedAdminShell.tsx", import.meta.url),
    "utf8",
  );
  assert.match(workspace, /running\.current/);
  assert.match(workspace, /!visible \|\| !confirmed/);
  assert.match(workspace, /await configureRefundMode[\s\S]*await readRefundMode/);
  assert.match(workspace, /current\.current === scope && version === revision\.current/);
  assert.match(workspace, /setSaved\(null\)/);
  assert.match(shell, /TontineRefundModeWorkspace[\s\S]*refund:/);
});
