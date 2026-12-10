import assert from "node:assert/strict";
import test from "node:test";
import {
  AuthApiError,
  authenticationErrorMessage,
  startPasswordRecovery,
  verifyPasswordRecovery,
  login,
  refreshSession,
  register,
} from "../src/api/auth";
import type { PersistedClientSession } from "../src/api/client-session";
import { parseStoredSession } from "../src/api/session-record";

const tokens = { accessToken: "access-one", refreshToken: "refresh-one", expiresIn: 900 };

void test("login distinguishes a validation failure from a bad password and a server failure", () => {
  const message = (status: number) =>
    authenticationErrorMessage(new AuthApiError("Internal detail", status), "login");
  assert.match(message(400), /12 à 128/u);
  assert.match(message(401), /incorrect/u);
  assert.match(message(403), /refusé/u);
  assert.match(message(500), /erreur/u);
  assert.doesNotMatch([400, 401, 403, 500].map(message).join(" "), /Internal detail/u);
});

void test("recovery refuses incomplete responses and exposes only the opaque identifier", async () => {
  const challengeId = "00000000-0000-4000-8000-000000000001";
  const response =
    (payload: unknown): typeof fetch =>
    () =>
      Promise.resolve(new Response(JSON.stringify(payload)));
  assert.deepEqual(
    await startPasswordRecovery(
      "https://api.mansa.test",
      "client@example.test",
      response({ accepted: true, challengeId, maskedContact: "ignored" }),
    ),
    { accepted: true, challengeId },
  );
  await assert.rejects(
    startPasswordRecovery(
      "https://api.mansa.test",
      "client@example.test",
      response({ accepted: true }),
    ),
    /récupération/,
  );
  await assert.rejects(
    verifyPasswordRecovery(
      "https://api.mansa.test",
      { challengeId, code: "123456", verificationRequestId: "request" },
      response({ recoveryToken: "" }),
    ),
    /jeton/,
  );
});

void test("login binds the authenticated session to the active main wallet", async () => {
  const requests: { url: string; init: RequestInit | undefined }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push({ url, init });
    const payload =
      requests.length === 1 ? tokens : [{ id: "wallet-main", status: "ACTIVE", type: "MAIN" }];
    return Promise.resolve(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;

  const session = await login(
    "https://api.mansa.test/",
    {
      email: "client@mansa.test",
      password: "NeverPersistThis123",
      deviceIdentifier: "device-identifier-123",
    },
    fetcher,
  );

  assert.equal(requests[0]?.url, "https://api.mansa.test/v1/auth/login");
  assert.equal(requests[1]?.url, "https://api.mansa.test/v1/wallets/me");
  const walletRequest = requests[1];
  assert.ok(walletRequest);
  assert.equal(new Headers(walletRequest.init?.headers).get("authorization"), "Bearer access-one");
  assert.equal(session.payerWalletId, "wallet-main");
  assert.equal(session.apiBaseUrl, "https://api.mansa.test");
  assert.equal("password" in session, false);
});

void test("registration provisions and accepts a pending main wallet", async () => {
  const requests: { url: string; init: RequestInit | undefined }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push({ url, init });
    const payload =
      requests.length === 1 ? tokens : [{ id: "wallet-new", status: "PENDING", type: "MAIN" }];
    return Promise.resolve(
      new Response(JSON.stringify(payload), {
        status: requests.length === 1 ? 201 : 200,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;

  const session = await register(
    "https://api.mansa.test/",
    {
      email: "new@mansa.test",
      password: "NeverPersistThis123",
      countryCode: "ml",
      currencyCode: "xof",
      environment: "pilot",
      locale: "fr-FR",
      legalConsents: [
        { purpose: "TERMS_OF_SERVICE", policyVersion: "mansa-terms-v1" },
        { purpose: "PRIVACY_POLICY", policyVersion: "mansa-privacy-v1" },
      ],
      deviceIdentifier: "device-identifier-123",
    },
    fetcher,
  );

  const registrationRequest = requests[0];
  assert.ok(registrationRequest !== undefined);
  assert.equal(registrationRequest.url, "https://api.mansa.test/v1/auth/register");
  const registrationBody = registrationRequest.init?.body;
  if (typeof registrationBody !== "string") assert.fail("Registration body must be JSON");
  assert.deepEqual(JSON.parse(registrationBody), {
    email: "new@mansa.test",
    password: "NeverPersistThis123",
    countryCode: "ML",
    currencyCode: "XOF",
    environment: "pilot",
    locale: "fr-FR",
    legalConsents: [
      { purpose: "TERMS_OF_SERVICE", policyVersion: "mansa-terms-v1" },
      { purpose: "PRIVACY_POLICY", policyVersion: "mansa-privacy-v1" },
    ],
    device: {
      identifier: "device-identifier-123",
      name: "Mansa Client",
      operatingSystem: "mobile",
      applicationVersion: "0.0.1",
    },
  });
  assert.equal(session.payerWalletId, "wallet-new");
});

void test("refresh rotates both tokens and preserves the wallet binding", async () => {
  const current: PersistedClientSession = {
    accessToken: "access-one",
    refreshToken: "refresh-one",
    accessTokenExpiresAt: "2026-08-10T00:00:00.000Z",
    apiBaseUrl: "https://api.mansa.test",
    payerWalletId: "wallet-main",
  };
  let body = "";
  const fetcher = ((_input: URL | RequestInfo, init?: RequestInit) => {
    if (typeof init?.body !== "string") assert.fail("Refresh body must be JSON");
    body = init.body;
    return Promise.resolve(
      new Response(
        JSON.stringify({ accessToken: "access-two", refreshToken: "refresh-two", expiresIn: 900 }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  }) as typeof fetch;

  const refreshed = await refreshSession(current, fetcher);
  assert.deepEqual(JSON.parse(body), { refreshToken: "refresh-one" });
  assert.equal(refreshed.accessToken, "access-two");
  assert.equal(refreshed.refreshToken, "refresh-two");
  assert.equal(refreshed.payerWalletId, "wallet-main");
});

void test("login revokes the new session when no active main wallet is available", async () => {
  const bodies: string[] = [];
  let call = 0;
  const fetcher = ((_input: URL | RequestInfo, init?: RequestInit) => {
    call += 1;
    if (typeof init?.body === "string") bodies.push(init.body);
    if (call === 1)
      return Promise.resolve(
        new Response(JSON.stringify(tokens), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    if (call === 2)
      return Promise.resolve(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    return Promise.resolve(new Response(null, { status: 204 }));
  }) as typeof fetch;

  await assert.rejects(
    login(
      "https://api.mansa.test",
      {
        email: "client@mansa.test",
        password: "NeverPersistThis123",
        deviceIdentifier: "device-identifier-123",
      },
      fetcher,
    ),
    /Aucun wallet principal disponible/,
  );
  assert.equal(call, 3);
  assert.deepEqual(JSON.parse(bodies[1] ?? "{}"), { refreshToken: "refresh-one" });
});

void test("invalid credentials expose an authentication error without returning tokens", async () => {
  const fetcher = (() =>
    Promise.resolve(
      new Response(JSON.stringify({ message: "Invalid credentials" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    )) as typeof fetch;
  await assert.rejects(
    login(
      "https://api.mansa.test",
      { email: "client@mansa.test", password: "wrong", deviceIdentifier: "device-identifier-123" },
      fetcher,
    ),
    (error: unknown) => error instanceof AuthApiError && error.status === 401,
  );
});

void test("authentication errors shown to the client are localized and actionable", () => {
  assert.equal(
    authenticationErrorMessage(new AuthApiError("Unable to create account", 409), "register"),
    "Cette adresse e-mail ou cet identifiant est déjà utilisé. Si vous avez déjà un compte, connectez-vous.",
  );
  assert.equal(
    authenticationErrorMessage(new AuthApiError("password must contain a digit", 400), "register"),
    "Vérifiez les informations saisies. Le mot de passe doit contenir au moins 12 caractères, une majuscule, une minuscule et un chiffre.",
  );
  assert.equal(
    authenticationErrorMessage(new TypeError("Network request failed"), "register"),
    "Création du compte impossible pour le moment. Vérifiez votre connexion et réessayez.",
  );
});

void test("secure session parsing rejects incomplete or corrupted records", () => {
  assert.equal(parseStoredSession(null), null);
  assert.equal(parseStoredSession("not-json"), null);
  assert.equal(parseStoredSession(JSON.stringify({ accessToken: "only-one-field" })), null);
  assert.equal(
    parseStoredSession(
      JSON.stringify({
        accessToken: "access",
        refreshToken: "refresh",
        accessTokenExpiresAt: "2026-08-10T00:00:00.000Z",
        apiBaseUrl: "https://api.mansa.test",
        payerWalletId: "wallet-main",
      }),
    )?.payerWalletId,
    "wallet-main",
  );
});
