import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Fixture } from "./tontine-reduced-http.js";
import { statementHash } from "../../src/financial-document/wallet-statement-policy.js";

/** Real PostgreSQL/HTTP arbitration: no simulated terminal outcome or Ledger mutation. */
export async function exerciseWalletStatementAbandonment(
  f: Fixture,
  walletId: string,
  token: string,
  otherToken: string,
  passwordToken: string,
  period: { periodStart: string; periodEnd: string },
) {
  const path = `/v1/financial-documents/me/wallets/${walletId}/statements`;
  const body = { ...period, requestKey: randomUUID() };
  const before = await f.prisma.ledgerTransaction.count();
  await f.request(path + "/abandon", null, 401, body);
  await f.request(path + "/abandon", passwordToken, 403, body);
  await f.request(path + "/abandon", otherToken, 404, body);
  await f.request(path + "/abandon", token, 400, { ...body, amount: "1" });
  const abandoned = await f.request(path + "/abandon", token, 201, body);
  assert.equal(abandoned.payload.outcome, "ABANDONED");
  assert.deepEqual(abandoned.payload.request, body);
  assert.deepEqual(
    (await f.request(path + "/abandon", token, 201, body)).payload,
    abandoned.payload,
  );
  await f.request(path, token, 409, body);
  await f.request(path + "/abandon", token, 409, {
    ...body,
    periodStart: new Date(Date.parse(period.periodStart) - 86400000).toISOString(),
  });
  const createdBody = { ...body, requestKey: randomUUID() };
  const created = await f.request(path, token, 201, createdBody);
  const recovered = await f.request(path + "/abandon", token, 201, createdBody);
  assert.equal(recovered.payload.outcome, "CREATED");
  assert.deepEqual(recovered.payload.statement, created.payload);
  // Both HTTP operations are started together; either winner is valid, never both outcomes.
  for (let index = 0; index < 4; index++) {
    const racing = { ...body, requestKey: randomUUID() };
    const post = async (suffix: string) => {
      const response = await fetch(f.base + path + suffix, {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify(racing),
      });
      return {
        status: response.status,
        payload: (await response.json()) as Record<string, unknown>,
      };
    };
    const [creation, cancellation] = await Promise.all([post(""), post("/abandon")]);
    assert.equal(cancellation.status, 201);
    if (cancellation.payload.outcome === "ABANDONED") {
      assert.equal(creation.status, 409);
      await f.request(path, token, 409, racing);
    } else {
      assert.equal(cancellation.payload.outcome, "CREATED");
      assert.equal(creation.status, 201);
      assert.deepEqual(cancellation.payload.statement, creation.payload);
    }
  }
  const decision = await f.prisma.walletStatementDecision.findFirstOrThrow({
    where: { walletId, outcome: "ABANDONED" },
  });
  await assert.rejects(
    f.prisma.walletStatementDecision.update({
      where: { publicReference: decision.publicReference },
      data: { outcome: "CREATED" },
    }),
    /immutable/,
  );
  await assert.rejects(
    f.prisma.walletStatementDecision.delete({
      where: { publicReference: decision.publicReference },
    }),
    /immutable/,
  );
  const source = await f.prisma.financialDocument.findUniqueOrThrow({
    where: { publicReference: String(created.payload.publicReference) },
  });
  assert.ok(
    source.sourceSnapshot &&
      typeof source.sourceSnapshot === "object" &&
      !Array.isArray(source.sourceSnapshot),
  );
  const forged = { ...source.sourceSnapshot, requestHash: decision.requestHash };
  await assert.rejects(
    f.prisma.financialDocument.create({
      data: {
        ...source,
        id: randomUUID(),
        publicReference: decision.publicReference,
        sourceSnapshot: forged,
        sourceSnapshotHash: statementHash(forged),
      },
    }),
    /terminal decision/,
  );
  const cancelled = await f.prisma.walletStatementDecision.findMany({
    where: { walletId, outcome: "ABANDONED" },
  });
  assert.equal(
    await f.prisma.financialDocument.count({
      where: { publicReference: { in: cancelled.map((item) => item.publicReference) } },
    }),
    0,
  );
  await assert.rejects(
    f.prisma.walletStatementDecision.create({
      data: {
        publicReference: `fnd_${randomUUID().replaceAll("-", "")}00000000`,
        userId: decision.userId,
        walletId,
        requestHash: "a".repeat(64),
        outcome: "CREATED",
      },
    }),
    /committed statement/,
  );
  assert.equal(await f.prisma.ledgerTransaction.count(), before);
}
