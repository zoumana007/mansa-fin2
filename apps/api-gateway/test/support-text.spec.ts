import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException } from "@nestjs/common";
import { normalizeSupportText } from "../src/support/support-text.js";

void test("support rejects empty and short content after trimming", () => {
  for (const [field, minimum, maximum] of [
    ["Subject", 3, 150],
    ["Description", 10, 2000],
    ["Message", 1, 2000],
  ] as const) {
    for (const value of ["", "   ", "\n\t\r", "\u00a0\u2003", `  ${"a".repeat(minimum - 1)}  `]) {
      assert.throws(
        () => normalizeSupportText(value, field, minimum, maximum),
        BadRequestException,
      );
    }
    assert.equal(
      normalizeSupportText("a".repeat(minimum), field, minimum, maximum).length,
      minimum,
    );
    assert.equal(
      normalizeSupportText("a".repeat(maximum), field, minimum, maximum).length,
      maximum,
    );
    assert.throws(
      () => normalizeSupportText("a".repeat(maximum + 1), field, minimum, maximum),
      BadRequestException,
    );
  }
});

void test("support preserves useful internal whitespace and Unicode text", () => {
  assert.equal(
    normalizeSupportText("  Bonjour\n  précision  ", "Message", 1, 2000),
    "Bonjour\n  précision",
  );
  assert.equal(normalizeSupportText("😀".repeat(150), "Subject", 3, 150), "😀".repeat(150));
  assert.throws(() => normalizeSupportText("😀😀", "Subject", 3, 150), BadRequestException);
});
