import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Fixture } from "./tontine-reduced-http.js";
import { statementContentHash } from "../../src/financial-document/wallet-statement-policy.js";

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
  assert.equal(created.payload.templateVersion, "wallet-csv-v2");
  const documentPath = `${root}/me/wallet-statements/${String(created.payload.publicReference)}`;
  const readBytes = async (format: string) => {
    const response = await fetch(f.base + documentPath + format, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(response.status, 200);
    return Buffer.from(await response.arrayBuffer());
  };
  const initialPdf = await readBytes("/pdf");
  const initialCsv = await readBytes("/csv");
  assert.match(initialCsv.toString(), /,"Europe\/Paris",2,"2024-03-31","2024-04-01"/);
  assert.ok(initialCsv.toString().startsWith("schema_version,"));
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
  assert.deepEqual(await readBytes("/pdf"), initialPdf);
  assert.deepEqual(await readBytes("/csv"), initialCsv);
  const documentId = String(created.payload.documentId);
  await assert.rejects(
    f.prisma.financialDocumentVersion.create({
      data: {
        documentId,
        versionNumber: 1,
        templateVersion: "wallet-private-pdf-v2",
        locale: "fr-FR",
        contentHash: "a".repeat(64),
        artifactStorageKey: `wallet-statements/${documentId}/wallet-private-pdf-v2/${"a".repeat(64)}.pdf`,
        artifactContentType: "application/pdf",
        artifactByteSize: 100n,
        generatedAt: new Date(String(created.payload.capturedAt)),
        reason: "PRIVATE_WALLET_PDF_ARCHIVE_V1",
      },
    }),
    /Invalid private Wallet PDF version/,
  );
  const archived = await f.request(documentPath + "/archive", ownerToken, 201, {});
  assert.equal(archived.payload.templateVersion, "wallet-private-calendar-pdf-v3");
  assert.equal(archived.payload.contentHash, statementContentHash(initialPdf));
  assert.deepEqual(
    (await f.request(documentPath + "/archive", ownerToken, 201, {})).payload,
    archived.payload,
  );
  assert.deepEqual(await readBytes("/pdf"), initialPdf);
  const version = await f.prisma.financialDocumentVersion.findFirstOrThrow({
    where: { documentId },
  });
  assert.match(version.artifactStorageKey, /wallet-private-calendar-pdf-v3/);
  await assert.rejects(
    f.prisma.financialDocumentVersion.update({
      where: { id: version.id },
      data: { contentHash: "b".repeat(64) },
    }),
    /immutable/,
  );
  await assert.rejects(
    f.prisma.financialDocument.update({ where: { id: documentId }, data: { status: "ISSUED" } }),
    /not official issuance/,
  );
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
