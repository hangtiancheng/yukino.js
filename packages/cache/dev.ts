#!/usr/bin/env node

import { spawn } from "node:child_process";
import type { ChildProcess, SpawnOptions } from "node:child_process";
import {
  copyFileSync,
  createWriteStream,
  mkdirSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { createConnection } from "node:net";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
process.chdir(__dirname);

const DEMO_DIST = ".dist";
const ETCD_DATA_DIR = mkdtempSync(".etcd-");
const ETCD_LOG_PATH = join(ETCD_DATA_DIR, "etcd.log");
const ETCD_HOST = "127.0.0.1";
const ETCD_PORT = 2379;
const ETCD_START_TIMEOUT_MS = 30_000;
const PORT_PROBE_INTERVAL_MS = 500;
const SERVER_TIMEOUT_MS = 60_000;

const CACHE_PORTS = [8001, 8002, 8003];

const GRPC_GROUP = "user";

const TEST_CASES = [
  { addr: `127.0.0.1:${CACHE_PORTS[0]}`, key: "Alice", value: "1" },
  { addr: `127.0.0.1:${CACHE_PORTS[1]}`, key: "Bob", value: "2" },
  { addr: `127.0.0.1:${CACHE_PORTS[2]}`, key: "Yukino", value: "3" },
];

interface DemoClient {
  set(group: string, key: string, value: Buffer): Promise<void>;
  get(group: string, key: string): Promise<Buffer>;
  close(): Promise<void>;
}

let etcdProcess: ChildProcess | null = null;
const serverProcesses: ChildProcess[] = [];
let cleanupDone = false;

async function cleanup(): Promise<void> {
  if (cleanupDone) return;
  cleanupDone = true;
  console.log("\n>>> cleanup");
  for (const proc of serverProcesses) {
    if (isAlive(proc)) proc.kill("SIGTERM");
  }
  if (etcdProcess && isAlive(etcdProcess)) {
    const target = etcdProcess;
    target.kill("SIGTERM");
    await new Promise<void>((r) => target.once("exit", () => r()));
  }
  rmSync(ETCD_DATA_DIR, { recursive: true, force: true });
}

function isAlive(proc: ChildProcess): boolean {
  return proc.exitCode === null && proc.signalCode === null;
}

function probePort(host: string, port: number): Promise<boolean> {
  return new Promise<boolean>((resolveFn) => {
    const socket = createConnection({ host, port }, () => {
      socket.end();
      resolveFn(true);
    });
    socket.once("error", () => {
      socket.destroy();
      resolveFn(false);
    });
  });
}

async function waitForPort(
  host: string,
  port: number,
  timeoutMs: number,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await probePort(host, port)) return true;
    await sleep(PORT_PROBE_INTERVAL_MS);
  }
  return false;
}

function runChild(
  cmd: string,
  args: string[],
  options: SpawnOptions = {},
): Promise<void> {
  return new Promise<void>((resolveFn, reject) => {
    const child = spawn(cmd, [...args], options);
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) {
        resolveFn();
      } else {
        reject(new Error(`${cmd} exited with ${signal ?? code}`));
      }
    });
  });
}

async function ensureEtcd(): Promise<void> {
  if (await probePort(ETCD_HOST, ETCD_PORT)) {
    console.log(`>>> reusing existing etcd on ${ETCD_HOST}:${ETCD_PORT}`);
    return;
  }

  console.log(`>>> starting local etcd (data dir: ${ETCD_DATA_DIR})`);
  const proc = spawn(
    "etcd",
    [
      "--data-dir",
      ETCD_DATA_DIR,
      "--listen-client-urls",
      `http://${ETCD_HOST}:${ETCD_PORT}`,
      "--advertise-client-urls",
      `http://${ETCD_HOST}:${ETCD_PORT}`,
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  const log = createWriteStream(ETCD_LOG_PATH, { flags: "a" });
  proc.stdout?.pipe(log);
  proc.stderr?.pipe(log);
  await new Promise<void>((resolve, reject) => {
    proc.once("spawn", resolve);
    proc.once("error", reject);
  });
  etcdProcess = proc;
  console.log(`>>> waiting for etcd (pid ${proc.pid}) to accept connections`);
  if (!(await waitForPort(ETCD_HOST, ETCD_PORT, ETCD_START_TIMEOUT_MS))) {
    throw new Error(`etcd failed to start, see ${ETCD_LOG_PATH}`);
  }
}

async function compileDemo(): Promise<void> {
  console.log(`>>> compiling demo entry into ${DEMO_DIST}`);
  rmSync(DEMO_DIST, { recursive: true, force: true });
  await runChild(
    "./node_modules/.bin/tsc",
    ["--noCheck", "--outDir", DEMO_DIST],
    {
      stdio: "inherit",
    },
  );
  mkdirSync(join(DEMO_DIST, "src", "proto"), { recursive: true });
  copyFileSync(
    "src/proto/yukino.proto",
    join(DEMO_DIST, "src", "proto", "yukino.proto"),
  );
  copyFileSync(
    "src/proto/health.proto",
    join(DEMO_DIST, "src", "proto", "health.proto"),
  );
}

function startCacheServer(port: number): Promise<void> {
  const proc = spawn(
    "node",
    [join(DEMO_DIST, "src", "main.js"), "--port", String(port)],
    {
      stdio: ["inherit", "inherit", "inherit", "ipc"],
    },
  );
  serverProcesses.push(proc);
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Server :${port} startup timed out`)),
      SERVER_TIMEOUT_MS,
    );
    proc.once("message", () => {
      clearTimeout(timer);
      resolve();
    });
    proc.once("error", reject);
    proc.once("exit", () => {
      clearTimeout(timer);
      reject(new Error(`Server :${port} exited before startup`));
    });
  });
}

async function runGrpcTests(): Promise<void> {
  const clientUrl = pathToFileURL(resolve(DEMO_DIST, "src", "client.js")).href;
  const { Client } = (await import(clientUrl)) as {
    Client: new (addr: string, options: { deadlineMs: number }) => DemoClient;
  };
  await Promise.all(
    TEST_CASES.map(async ({ addr, key, value }) => {
      const client = new Client(addr, { deadlineMs: 30_000 });
      try {
        await client.set(GRPC_GROUP, key, Buffer.from(value));
        const got = await client.get(GRPC_GROUP, key);
        if (got.toString() !== value) throw new Error("unexpected cache value");
        console.log("OK  ", addr, key, `set=${value}`, `get=${got.toString()}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`FAIL ${addr} ${key}: ${msg}`);
      } finally {
        await client.close();
      }
    }),
  );
}

function registerSignalHandlers(): void {
  const finalize = async (reason: string): Promise<void> => {
    try {
      await cleanup();
    } finally {
      process.exit(reason === "uncaughtException" ? 1 : 0);
    }
  };
  process.on("SIGINT", () => {
    void finalize("SIGINT");
  });
  process.on("SIGTERM", () => {
    void finalize("SIGTERM");
  });
  process.on("uncaughtException", (err) => {
    console.error("[bootstrap] uncaughtException:", err);
    void finalize("uncaughtException");
  });
  process.on("unhandledRejection", (err) => {
    console.error("[bootstrap] unhandledRejection:", err);
    void finalize("uncaughtException");
  });
}

async function main(): Promise<void> {
  registerSignalHandlers();
  await compileDemo();
  await ensureEtcd();
  console.log(
    `>>> starting cache servers on ${CACHE_PORTS.map((p) => `:${p}`).join(" ")}`,
  );
  await Promise.all(CACHE_PORTS.map(startCacheServer));
  console.log(">>> start grpc test");
  await runGrpcTests();
  if (process.argv.includes("--once")) {
    await cleanup();
    return;
  }
  console.log("\n>>> demo running, ctrl-c to stop servers");
  await new Promise(() => undefined);
}

main().catch(async (err: unknown) => {
  console.error("[bootstrap]", err);
  await cleanup();
  process.exit(1);
});
