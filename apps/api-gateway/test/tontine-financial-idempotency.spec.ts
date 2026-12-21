import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, ConflictException, UnauthorizedException } from "@nestjs/common";
import { TontineService } from "../src/tontine/tontine.service.js";
import { financialRequestFingerprint } from "../src/database/financial-idempotency.js";

void test("tontine financial routes require header keys before database access", async () => {
  const service = new TontineService({} as never, {} as never, {} as never);
  const command = { sourceWalletId: "wallet", idempotencyKey: "initiate-key" };
  await assert.rejects(
    service.initiateContributionIdempotent("user", "contribution", command, undefined),
    BadRequestException,
  );
  await assert.rejects(
    service.initiateContributionIdempotent("user", "contribution", command, "other"),
    ConflictException,
  );
  await assert.rejects(
    service.settleContributionIdempotent("user", "contribution", undefined),
    BadRequestException,
  );
  await assert.rejects(
    service.settleContributionIdempotent("user", "contribution", "settle-key", { amount: "10" }),
    BadRequestException,
  );
});

void test("both cached contribution responses recheck active membership before opening a replay transaction", async () => {
  const owner = "00000000-0000-4000-8000-000000000001";
  for (const direction of ["initiate", "settle"] as const) {
    let active = true;
    let transactions = 0;
    const input = { sourceWalletId: "wallet", idempotencyKey: "init-key" };
    const hash = financialRequestFingerprint({
      contributionReference: "tcn_one",
      environment: "test",
      ...(direction === "initiate" ? input : {}),
    });
    const cached = {
      publicReference: "tcn_one",
      status: direction === "initiate" ? "INITIATED" : "CONFIRMED",
      amountDue: "9007199254740993",
    };
    const tx = {
      $executeRaw: () => Promise.resolve(0),
      $queryRaw: () =>
        Promise.resolve([
          { request_hash: hash, state: "COMPLETED", response_status: 201, response_body: cached },
        ]),
    };
    const service = new TontineService(
      {
        tontineContribution: {
          findFirst: (query: { where: { member: { userId: string; status: string } } }) => {
            assert.equal(query.where.member.status, "ACTIVE");
            return Promise.resolve(
              active && query.where.member.userId === owner
                ? { tontine: { environment: "test" } }
                : null,
            );
          },
        },
        $transaction: (operation: (database: unknown) => Promise<unknown>) => {
          transactions++;
          return operation(tx);
        },
      } as never,
      {} as never,
      {} as never,
    );
    const execute = (userId = owner) =>
      direction === "initiate"
        ? service.initiateContributionIdempotent(userId, "tcn_one", input, input.idempotencyKey)
        : service.settleContributionIdempotent(userId, "tcn_one", "settle-key");
    assert.deepEqual(await execute(), cached);
    await assert.rejects(execute("00000000-0000-4000-8000-000000000002"), UnauthorizedException);
    active = false;
    await assert.rejects(execute(), UnauthorizedException);
    assert.equal(transactions, 1);
  }
});
