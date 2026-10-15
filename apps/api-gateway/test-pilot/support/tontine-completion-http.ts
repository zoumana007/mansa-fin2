import assert from "node:assert/strict";
import { ConfigService } from "@nestjs/config";
import type { Environment } from "../../src/config/environment.js";
import { TontineCompletionProcessor } from "../../src/tontine/tontine-completion.processor.js";
import type { TontineCompletionService } from "../../src/tontine/tontine-completion.service.js";
import type { Fixture } from "./tontine-reduced-http.js";
import { exerciseSharedPayoutHttp } from "./tontine-shared-payout-http.js";

export async function exerciseCompletionHttp(f: Fixture, completion: TontineCompletionService) {
  const { prisma, request } = f;
  const operator = await f.actor("completion_operator", [
    "tontine.completion.configure",
    "tontine.completion.execute",
  ]);
  const password = await f.actor("completion_password", ["tontine.completion.execute"], false);
  const context = { countryCode: "ML", environment: "SANDBOX" };
  const query = "?countryCode=ML&environment=SANDBOX";
  const blocked = "/v1/tontines/tnt_http_replacement/completion";
  await request(blocked, operator.token, 409, {
    ...context,
    note: "Incomplete cycle must remain active",
  });
  for (const mode of ["MANUAL", "AUTOMATIC"] as const) {
    const suffix = mode === "MANUAL" ? "completed_manual" : "completed_automatic";
    await exerciseSharedPayoutHttp(f, suffix);
    const reference = `tnt_http_${suffix}`;
    const path = `/v1/tontines/${reference}/completion`;
    const group = await prisma.tontine.findUniqueOrThrow({ where: { publicReference: reference } });
    await request(path + query, f.creator.token, 403);
    await request(path + query, password.token, 403);
    await request(path + "?countryCode=FR&environment=SANDBOX", operator.token, 401);
    const ready = await request(path + query, operator.token, 200);
    assert.equal(ready.payload.mode, "MANUAL");
    assert.deepEqual(ready.payload.blockers, []);
    if (mode === "AUTOMATIC")
      await request(path + "/configuration", operator.token, 201, {
        ...context,
        mode,
        note: "Enable test automatic natural completion",
      });
    const before = await prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { id: "asc" } } },
    });
    const rounds = await prisma.tontineRound.findMany({
      where: { tontineId: group.id },
      orderBy: { id: "asc" },
    });
    if (mode === "MANUAL") {
      const results = await Promise.all(
        [1, 2].map(() =>
          request(path, operator.token, 201, {
            ...context,
            note: "Manual settled-cycle completion",
          }),
        ),
      );
      assert.deepEqual(results[0]?.payload, results[1]?.payload);
      assert.equal(results[0]?.payload.status, "COMPLETED");
      assert.deepEqual(
        (await request(path, operator.token, 201, { ...context, note: "Replay completion" }))
          .payload,
        results[0].payload,
      );
    } else {
      await request(path, operator.token, 409, {
        ...context,
        note: "Manual path cannot bypass automatic selection",
      });
      const disabled = new TontineCompletionProcessor(
        new ConfigService<Environment, true>({
          TONTINE_COMPLETION_AUTOMATION_ENABLED: false,
          TONTINE_COMPLETION_AUTOMATION_ACTOR_ID: operator.user.id,
        }),
        prisma,
        completion,
      );
      await disabled.completeSettledCycles();
      assert.equal(
        (await prisma.tontine.findUniqueOrThrow({ where: { id: group.id } })).status,
        "ACTIVE",
      );
      const config = new ConfigService<Environment, true>({
        TONTINE_COMPLETION_AUTOMATION_ENABLED: true,
        TONTINE_COMPLETION_AUTOMATION_ACTOR_ID: operator.user.id,
      });
      await prisma.roleAssignment.update({
        where: { id: operator.assignment.id },
        data: { revokedAt: new Date() },
      });
      await new TontineCompletionProcessor(config, prisma, completion).completeSettledCycles();
      assert.equal(
        (await prisma.tontine.findUniqueOrThrow({ where: { id: group.id } })).status,
        "ACTIVE",
      );
      await prisma.roleAssignment.update({
        where: { id: operator.assignment.id },
        data: { revokedAt: null },
      });
      await Promise.all([
        new TontineCompletionProcessor(config, prisma, completion).completeSettledCycles(),
        new TontineCompletionProcessor(config, prisma, completion).completeSettledCycles(),
      ]);
      assert.equal(
        (await prisma.tontine.findUniqueOrThrow({ where: { id: group.id } })).status,
        "COMPLETED",
      );
    }
    assert.equal(
      await prisma.tontineAudit.count({
        where: { tontineId: group.id, action: "tontine.completed" },
      }),
      1,
    );
    assert.equal(
      await prisma.notification.count({
        where: { businessReference: reference, type: "tontine.completed" },
      }),
      2,
    );
    assert.deepEqual(
      await prisma.ledgerTransaction.findMany({
        orderBy: { id: "asc" },
        include: { entries: { orderBy: { id: "asc" } } },
      }),
      before,
    );
    assert.deepEqual(
      await prisma.tontineRound.findMany({
        where: { tontineId: group.id },
        orderBy: { id: "asc" },
      }),
      rounds,
    );
  }
  // Initially seeded with both turns already due: never rewrite an executed date.
  const reference = "tnt_http_reduced";
  const root = `/v1/tontines/${reference}`;
  const path = root + "/completion";
  const group = await prisma.tontine.findUniqueOrThrow({ where: { publicReference: reference } });
  await request(path, operator.token, 409, { ...context, note: "Last turn still unpaid" });
  const obligations = await prisma.tontineContribution.findMany({
    where: { tontineId: group.id, round: { roundNumber: 2 } },
    include: { member: true },
  });
  assert.equal(obligations.length, 2);
  for (const item of obligations) {
    const actor = item.member.userId === f.creator.user.id ? f.creator : f.member;
    const wallet = item.member.userId === f.creator.user.id ? f.walletA : f.walletB;
    const contribution = `/v1/tontines/contributions/${item.publicReference}`;
    await request(contribution + "/initiate", actor.token, 201, {
      sourceWalletId: wallet.id,
      idempotencyKey: `complete-reduced-${item.publicReference}`,
    });
    await request(contribution + "/settle", actor.token, 201, {});
  }
  const turn = root + "/rounds/2/";
  await request(turn + "payout-review", f.creator.token, 201, {});
  await request(turn + "payout-prepare", f.creator.token, 201, {});
  const review = { choice: "APPROVE", note: "Independent final turn review" };
  await request(turn + "payout-compliance-review", f.compliance.token, 201, review);
  await request(turn + "payout-fraud-review", f.fraud.token, 201, review);
  await request(turn + "payout-execute", f.creator.token, 201, {});
  assert.deepEqual((await request(path + query, operator.token, 200)).payload.blockers, []);
  const before = await prisma.ledgerTransaction.findMany({
    orderBy: { id: "asc" },
    include: { entries: { orderBy: { id: "asc" } } },
  });
  const history = await prisma.tontineContribution.findMany({
    where: { tontineId: group.id },
    orderBy: { id: "asc" },
  });
  const rounds = await prisma.tontineRound.findMany({
    where: { tontineId: group.id },
    orderBy: { id: "asc" },
  });
  const results = await Promise.all(
    [1, 2].map(() =>
      request(path, operator.token, 201, { ...context, note: "Complete reconciled reduced cycle" }),
    ),
  );
  assert.deepEqual(results[0]?.payload, results[1]?.payload);
  assert.equal(results[0]?.payload.status, "COMPLETED");
  assert.equal(
    await prisma.tontineAudit.count({
      where: { tontineId: group.id, action: "tontine.completed" },
    }),
    1,
  );
  assert.deepEqual(
    await prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { id: "asc" } } },
    }),
    before,
  );
  assert.deepEqual(
    await prisma.tontineContribution.findMany({
      where: { tontineId: group.id },
      orderBy: { id: "asc" },
    }),
    history,
  );
  assert.deepEqual(
    await prisma.tontineRound.findMany({ where: { tontineId: group.id }, orderBy: { id: "asc" } }),
    rounds,
  );
}
