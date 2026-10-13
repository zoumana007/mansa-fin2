import assert from "node:assert/strict";
import test from "node:test";
import { withUtcPostgresSessionUrl } from "../src/database/postgres-session.js";

void test("Prisma session timezone is UTC without changing credentials, TLS, socket or configured options", () => {
  const original = new URL(
    "postgresql://test_user:fixture%40value@localhost:55439/postgres?sslmode=require&host=%2Fprivate%2Ftmp%2Ffixture&options=-c%20statement_timeout%3D1000%20-c%20timezone%3DEurope%2FParis",
  );
  const result = new URL(withUtcPostgresSessionUrl(original.toString()));
  for (const key of ["username", "password", "hostname", "port", "pathname"] as const)
    assert.equal(result[key], original[key]);
  for (const key of ["sslmode", "host"])
    assert.equal(result.searchParams.get(key), original.searchParams.get(key));
  assert.equal(
    result.searchParams.get("options"),
    "-c statement_timeout=1000 -c timezone=Europe/Paris -c timezone=UTC",
  );
  assert.equal(withUtcPostgresSessionUrl(result.toString()), result.toString());
});
void test("PGOPTIONS is retained when the URL does not define options; explicit URL options keep precedence", () => {
  const url = "postgres://fixture@localhost/postgres";
  assert.equal(
    new URL(withUtcPostgresSessionUrl(url, "-c statement_timeout=2000")).searchParams.get(
      "options",
    ),
    "-c statement_timeout=2000 -c timezone=UTC",
  );
  assert.equal(
    new URL(
      withUtcPostgresSessionUrl(
        url + "?options=-c%20lock_timeout%3D3000",
        "-c statement_timeout=2000",
      ),
    ).searchParams.get("options"),
    "-c lock_timeout=3000 -c timezone=UTC",
  );
});
void test("invalid database configuration errors never echo input credentials", () => {
  for (const url of [
    "not a url fixture-private-value",
    "https://fixture:private-value@localhost/db",
  ])
    assert.throws(
      () => withUtcPostgresSessionUrl(url),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.equal(error.message, "Invalid PostgreSQL connection configuration");
        return true;
      },
    );
});
