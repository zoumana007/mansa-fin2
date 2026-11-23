import assert from "node:assert/strict";
import test from "node:test";
import { AuthService } from "../src/identity/auth.service.js";

void test("Refresh persists rotation and the consumed hash in one transaction", async () => {
  const calls: unknown[] = [];
  const session = {
    id: "session-a",
    userId: "user-a",
    status: "ACTIVE",
    expiresAt: new Date(Date.now() + 60000),
    refreshTokenHash: "old",
    countryCode: "ML",
  };
  const tx = {
    userSession: {
      updateMany: (input: unknown) => {
        calls.push(input);
        return Promise.resolve({ count: 1 });
      },
    },
    consumedSessionRefreshToken: {
      create: (input: unknown) => {
        calls.push(input);
        return Promise.resolve({});
      },
    },
  };
  const service = new AuthService(
    {
      userSession: { findUnique: () => Promise.resolve(session) },
      $transaction: (run: (db: typeof tx) => Promise<unknown>) => run(tx),
    } as never,
    {
      parseRefreshToken: () => ({ sessionId: session.id, hash: "old" }),
      createRefreshToken: () => ({ token: "next-token", hash: "next-hash" }),
      createAccessToken: () => Promise.resolve("access-token"),
    } as never,
    {} as never,
  );
  assert.deepEqual(await service.refresh("current-token"), {
    accessToken: "access-token",
    refreshToken: "next-token",
    expiresIn: 900,
  });
  assert.match(JSON.stringify(calls[0]), /"refreshTokenHash":"old"/);
  assert.deepEqual(calls[1], { data: { sessionId: "session-a", tokenHash: "old" } });
});

void test("Only a recognised consumed token revokes the chain and logout matches the current hash", async () => {
  const updates: unknown[] = [];
  const service = new AuthService(
    {
      userSession: {
        findUnique: () =>
          Promise.resolve({
            id: "session-a",
            status: "ACTIVE",
            expiresAt: new Date(Date.now() + 60000),
            refreshTokenHash: "current",
          }),
        updateMany: (input: unknown) => {
          updates.push(input);
          return Promise.resolve({ count: 1 });
        },
      },
      consumedSessionRefreshToken: {
        findUnique: ({ where }: { where: { sessionId_tokenHash: { tokenHash: string } } }) =>
          Promise.resolve(
            where.sessionId_tokenHash.tokenHash === "used" ? { sessionId: "session-a" } : null,
          ),
      },
    } as never,
    { parseRefreshToken: (hash: string) => ({ sessionId: "session-a", hash }) } as never,
    {} as never,
  );
  await assert.rejects(service.refresh("unknown"));
  assert.deepEqual(updates, []);
  await assert.rejects(service.refresh("used"));
  assert.equal(updates.length, 1);
  await service.logout("current");
  assert.match(JSON.stringify(updates[1]), /"refreshTokenHash":"current"/);
});
