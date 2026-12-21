import { execFileSync, spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { createConnection } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

/** @param {string} root @param {string} [canonical] */
export function canonicalClientLaunch(root, canonical = join(homedir(), "Documents", "finn")) {
  const actual = realpathSync(root);
  const expected = realpathSync(canonical);
  if (actual !== expected)
    throw new Error(`Non-canonical workspace: ${actual}. Open ${expected} instead.`);
  return {
    root: actual,
    cwd: join(actual, "apps", "client-mobile"),
    command: process.execPath,
    args: [
      join(actual, "apps", "client-mobile", "node_modules", "expo", "bin", "cli"),
      "start",
      "--localhost",
      "--port",
      "8081",
      "--max-workers",
      "2",
    ],
    iosBundleIdentifier: "com.mansa.client",
  };
}

/** @param {typeof fetch} [fetcher] @param {number} [timeoutMs] @param {(ms: number) => Promise<void>} [sleep] */
export async function waitForMetro(fetcher = fetch, timeoutMs = 120_000, sleep = delay) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetcher("http://127.0.0.1:8081/status", {
        signal: AbortSignal.timeout(1000),
      });
      if (response.ok && (await response.text()).trim() === "packager-status:running") return;
    } catch {
      /* The child server may still be starting. */
    }
    await sleep(250);
  }
  throw new Error("Canonical Metro server did not become ready on localhost:8081");
}

function metroPortInUse() {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: "127.0.0.1", port: 8081 });
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", (error) => {
      if ("code" in error && error.code === "ECONNREFUSED") resolve(false);
      else reject(error);
    });
    socket.once("timeout", () => {
      socket.destroy();
      reject(new Error("Unable to verify Metro port availability"));
    });
  });
}

/** @param {() => Promise<unknown>} [probe] */
export async function assertMetroPortAvailable(probe = metroPortInUse) {
  if (await probe())
    throw new Error(
      "localhost:8081 is already in use; verify and stop that server before starting the canonical workspace",
    );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
    const launch = canonicalClientLaunch(root, process.env.MANSA_WORKSPACE);
    console.log(`MANSA canonical workspace: ${launch.root}`);
    if (!process.argv.includes("--check")) {
      await assertMetroPortAvailable();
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
      void waitForMetro()
        .then(() => {
          execFileSync("open", ["-a", "Simulator"], { stdio: "inherit", timeout: 10_000 });
          execFileSync("xcrun", ["simctl", "launch", "booted", launch.iosBundleIdentifier], {
            stdio: "inherit",
            timeout: 30_000,
          });
        })
        .catch(
          /** @param {unknown} error */ (error) => {
            console.error(
              error instanceof Error ? error.message : "Unable to open installed iOS client",
            );
            child.kill("SIGTERM");
            process.exitCode = 1;
          },
        );
    }
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Unable to identify canonical workspace",
    );
    process.exitCode = 1;
  }
}
