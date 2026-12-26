import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const wrangler = join(
  dirname(require.resolve("wrangler")),
  "../bin/wrangler.js",
);
const env = { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" };
const state = await mkdtemp(join(tmpdir(), "gomical-runtime-"));
let attempts = 0,
  redirected = false,
  server;
const provider = createServer(async (request, response) => {
  if (request.url === "/redirected") redirected = true;
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  assert.equal(request.method, "POST");
  assert.equal(request.headers["content-encoding"], "aes128gcm");
  assert.ok(request.headers.authorization.startsWith("vapid "));
  assert.ok(Buffer.concat(chunks).length > 100);
  attempts++;
  response.writeHead(attempts === 1 ? 302 : 201, { Location: "/redirected" });
  response.end();
});
try {
  await new Promise((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const target = `http://127.0.0.1:${provider.address().port}/push`;
  const common = [
    "--config",
    "backend/wrangler.test.jsonc",
    "--persist-to",
    state,
  ];
  const migration = spawnSync(
    process.execPath,
    [
      wrangler,
      "d1",
      "migrations",
      "apply",
      "gomical-alerts-test",
      "--local",
      ...common,
    ],
    { env, encoding: "utf8", windowsHide: true, timeout: 30000 },
  );
  assert.equal(migration.status, 0, migration.stderr || migration.stdout);
  server = spawn(
    process.execPath,
    [
      wrangler,
      "dev",
      "--port",
      "0",
      "--ip",
      "127.0.0.1",
      "--var",
      "PUSH_TEST_URL:" + target,
      ...common,
    ],
    { env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true },
  );
  const url = await new Promise((resolve, reject) => {
    let logs = "";
    const timer = setTimeout(
      () =>
        reject(Error("Workers runtime did not start: " + logs.slice(-2000))),
      30000,
    );
    const read = (data) => {
      logs += data;
      const ready = /Ready on (http:\/\/127\.0\.0\.1:\d+)/.exec(logs);
      if (ready) {
        clearTimeout(timer);
        resolve(ready[1]);
      }
    };
    server.stdout.on("data", read);
    server.stderr.on("data", read);
    server.once("exit", (code) => {
      clearTimeout(timer);
      reject(
        Error("Workers runtime exited: " + code + " " + logs.slice(-2000)),
      );
    });
  });
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200, await response.clone().text());
  assert.deepEqual(await response.json(), {
    before: 0,
    rejected: true,
    retried: 1,
    duplicate: 0,
    cutoff: 0,
  });
  assert.equal(attempts, 2);
  assert.equal(redirected, false);
  console.log(
    "Workers native fetch: encrypted push, rejected redirect, 5 am retry, duplicate prevention and 7 am cutoff passed.",
  );
} finally {
  if (server && server.exitCode === null) {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    if (process.platform === "win32")
      spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], {
        windowsHide: true,
        stdio: "ignore",
      });
    else server.kill();
    await exited;
  }
  await new Promise((resolve) => provider.close(resolve));
  await rm(state, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 200,
  });
}
