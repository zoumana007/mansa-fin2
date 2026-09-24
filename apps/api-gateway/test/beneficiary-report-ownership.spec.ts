import assert from "node:assert/strict";
import test from "node:test";
import { NotFoundException } from "@nestjs/common";

import { TransferService } from "../src/transfer/transfer.service.js";

const reportInput = {
  reason: "Ce bénéficiaire semble suspect.",
  countryCode: "ML",
  environment: "SANDBOX",
  locale: "fr-FR",
};

void test("a client can report only a beneficiary in their own address book", async () => {
  const created: unknown[] = [];
  const service = new TransferService(
    {
      clientBeneficiary: {
        findFirst: ({ where }: { where: { id: string } }) =>
          Promise.resolve({ id: where.id, ownerUserId: "owner-user-id" }),
      },
      clientBeneficiaryReport: {
        create: ({ data }: { data: unknown }) => {
          created.push(data);
          return Promise.resolve({ id: "report-id" });
        },
      },
    } as never,
    {} as never,
  );

  await service.reportBeneficiary("beneficiary-id", reportInput, "owner-user-id");
  assert.equal(created.length, 1);

  await assert.rejects(
    service.reportBeneficiary("beneficiary-id", reportInput, "other-user-id"),
    (error: unknown) => error instanceof NotFoundException,
  );
  assert.equal(created.length, 1);
});
