import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Fixture } from "./tontine-reduced-http.js";

export async function exerciseWalletStatementCalendar(
  f: Fixture,
  walletId: string,
  ownerToken: string,
  otherToken: string,
) {
  const manager = await f.actor("statement_calendar_manager", ["statement.period.manage"]);
  const root = "/v1/financial-documents",
    resolve = `${root}/me/wallets/${walletId}/statement-periods/resolve`;
  const input = { type: "DAY", anchorDate: "2024-03-31" };
  await f.request(`${root}/wallets/${walletId}/statement-time-zone`, ownerToken, 403);
  const policy = await f.request(
    `${root}/wallets/${walletId}/statement-time-zone`,
    manager.token,
    200,
  );
  assert.equal(policy.payload.timeZone, "UTC");
  assert.equal(policy.payload.version, 1);
  await f.request(resolve, null, 401, input);
  await f.request(resolve, otherToken, 404, input);
  const legacy = await f.request(resolve, ownerToken, 201, input);
  const legacyCalendar = legacy.payload.calendarPeriod as Record<string, unknown>;
  assert.equal(legacyCalendar.timeZone, "UTC");
  const configure = async (token: string, zone: string, version: number, status: number) => {
    const response = await fetch(f.base + `${root}/wallets/${walletId}/statement-time-zone`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        timeZone: zone,
        expectedVersion: version,
        reason: "Isolated calendar fixture",
      }),
    });
    assert.equal(response.status, status);
    return (await response.json()) as Record<string, unknown>;
  };
  await configure(ownerToken, "Europe/Paris", 1, 403);
  await configure(manager.token, "Europe/Unknown", 1, 400);
  await configure(manager.token, "Europe/Paris", 1, 200);
  const resolved = await f.request(resolve, ownerToken, 201, input);
  assert.equal(
    (Date.parse(String(resolved.payload.periodEnd)) -
      Date.parse(String(resolved.payload.periodStart))) /
      3600000,
    23,
  );
  const body = {
    periodStart: resolved.payload.periodStart,
    periodEnd: resolved.payload.periodEnd,
    requestKey: randomUUID(),
    calendar: { expectedVersion: 2, period: input },
  };
  const path = `${root}/me/wallets/${walletId}/statements`;
  const created = await f.request(path, ownerToken, 201, body);
  await f.request(path, ownerToken, 400, {
    ...body,
    requestKey: randomUUID(),
    periodStart: "2024-03-30T22:00:00.000Z",
  });
  await f.request(path, ownerToken, 400, { ...body, requestKey: randomUUID(), calendar: null });
  await f.request(path, otherToken, 404, { ...body, requestKey: randomUUID() });
  const evidence = created.payload.calendarPeriod as Record<string, unknown>;
  assert.equal(evidence.timeZone, "Europe/Paris");
  assert.equal(evidence.timeZoneVersion, 2);
  await configure(manager.token, "America/New_York", 2, 200);
  const replay = await f.request(path, ownerToken, 201, body);
  assert.equal(replay.payload.sourceSnapshotHash, created.payload.sourceSnapshotHash);
  assert.deepEqual(replay.payload.calendarPeriod, evidence);
  const stale = { ...body, requestKey: randomUUID() };
  await f.request(path, ownerToken, 409, stale);
  const abandoned = await f.request(path + "/abandon", ownerToken, 201, stale);
  assert.equal(abandoned.payload.outcome, "ABANDONED");
  assert.deepEqual(abandoned.payload.request, stale);
  await f.request(path, ownerToken, 409, stale);
  await configure(manager.token, "UTC", 2, 409);
  const current = await f.prisma.wallet.findUniqueOrThrow({ where: { id: walletId } });
  assert.equal(current.statementTimeZoneVersion, 3);
  await assert.rejects(
    f.prisma.wallet.update({ where: { id: walletId }, data: { statementTimeZoneVersion: 4 } }),
    /cannot change alone/,
  );
  assert.equal(
    await f.prisma.walletAudit.count({
      where: { walletId, action: "wallet.statement_time_zone.updated" },
    }),
    2,
  );
}
