import assert from "node:assert/strict";
import test from "node:test";
import { validate } from "class-validator";
import { DecideSavingsVaultWithdrawalDto } from "../src/savings/dto/savings.dto.js";
import { SavingsService } from "../src/savings/savings.service.js";
void test("shared withdrawal approval never coerces strings/numbers into a money decision", async () => {
  const service = new SavingsService({} as never, {} as never, {} as never);
  for (const approved of ["false", "true", 0, 1, null, undefined, {}]) {
    const input = Object.assign(new DecideSavingsVaultWithdrawalDto(), { approved });
    assert.ok((await validate(input)).some((error) => error.property === "approved"));
    await assert.rejects(
      service.decideWithdrawal("owner", "vault", "request", input),
      /must be boolean/,
    );
  }
  for (const approved of [true, false])
    assert.deepEqual(
      await validate(Object.assign(new DecideSavingsVaultWithdrawalDto(), { approved })),
      [],
    );
});
