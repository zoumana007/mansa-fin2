import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Start a disposable cluster. Never consumes DATABASE_URL or connects to an existing server.
 * @param {import("node:test").TestContext} t
 */
export function isolatedPostgres(t) {
  const root = mkdtempSync(join(tmpdir(), "mansa-tontine-pg-"));
  const data = join(root, "data");
  const port = "55439";
  const user = "tontine_test";
  let started = false;
  t.after(() => {
    try {
      if (started)
        execFileSync("pg_ctl", ["-D", data, "-m", "immediate", "-w", "stop"], { stdio: "pipe" });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  execFileSync("initdb", ["-D", data, "-U", user, "-A", "trust", "--no-locale"], { stdio: "pipe" });
  execFileSync(
    "pg_ctl",
    [
      "-D",
      data,
      "-l",
      join(root, "server.log"),
      "-o",
      `-h '' -k ${root} -p ${port} -c timezone=Europe/Paris`,
      "-w",
      "start",
    ],
    { stdio: "pipe" },
  );
  started = true;
  const connection = [
    "-X",
    "-h",
    root,
    "-p",
    port,
    "-U",
    user,
    "-d",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
  ];
  const url = new URL(`postgresql://${user}@localhost:${port}/postgres`);
  url.searchParams.set("host", root);
  return {
    connection,
    databaseUrl: url.toString(),
    /** @param {string} input */
    sql: (input) =>
      execFileSync("psql", connection, {
        input,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
      }),
  };
}
