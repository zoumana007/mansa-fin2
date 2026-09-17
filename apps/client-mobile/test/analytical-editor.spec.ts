import assert from "node:assert/strict";
import test from "node:test";
import {
  analyticalAmountForInput,
  analyticalDraftToAllocations,
} from "../src/utils/analytical-editor";

void test("analytical editor round trips currency amounts without precision loss", () => {
  for (const currency of ["XOF", "EUR", "KWD"]) {
    const minor = "9007199254740993";
    const result = analyticalDraftToAllocations(
      [{ category: "Maison", amount: analyticalAmountForInput(minor, currency) }],
      currency,
    );
    assert.equal(result[0]?.amount, minor);
  }
  assert.equal(
    analyticalDraftToAllocations([{ category: " Maison ", amount: "12,50" }], "EUR")[0]?.amount,
    "1250",
  );
});

void test("analytical editor rejects duplicate categories and invalid monetary input", () => {
  assert.throws(
    () =>
      analyticalDraftToAllocations(
        [
          { category: "École", amount: "1" },
          { category: " e\u0301cole ", amount: "2" },
        ],
        "XOF",
      ),
    /une seule fois/,
  );
  for (const amount of ["", "0", "-1", "1.5", "1e3", "100000000000000000000"]) {
    assert.throws(
      () => analyticalDraftToAllocations([{ category: "Maison", amount }], "XOF"),
      /montant positif/,
    );
  }
  assert.throws(() => analyticalDraftToAllocations([], "XOF"));
});
