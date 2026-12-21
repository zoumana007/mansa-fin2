import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** @param {string} root @param {string} [canonical] */
export function canonicalClientLaunch(root, canonical = join(homedir(), "Documents", "finn")) {
  const actual = realpathSync(root);
  const expected = realpathSync(canonical);
  if (actual !== expected)
    throw new Error(`Non-canonical workspace: ${actual}. Open ${expected} instead.`);
  return {
    root: actual,
    cwd: join(actual, "apps", "client-mobile"),
    command: "pnpm",
    args: ["exec", "expo", "start", "--localhost", "--ios", "--port", "8081"],
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
    const launch = canonicalClientLaunch(root, process.env.MANSA_WORKSPACE);
    console.log(`MANSA canonical workspace: ${launch.root}`);
    if (!process.argv.includes("--check")) {
      const child = spawn(launch.command, launch.args, {
        cwd: launch.cwd,
        stdio: "inherit",
        env: process.env,
      });
      /** @type {NodeJS.Signals[]} */
      const shutdownSignals = ["SIGINT", "SIGTERM"];
      for (const signal of shutdownSignals)
        process.on(signal, () => {
          child.kill(signal);
        });
      child.on("error", (error) => {
        console.error(error.message);
        process.exitCode = 1;
      });
      child.on("exit", (code) => {
        process.exitCode = code ?? 1;
      });
    }
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Unable to identify canonical workspace",
    );
    process.exitCode = 1;
  }
}
