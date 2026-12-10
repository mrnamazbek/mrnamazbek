// Build with STEAM_GO_ROUTES=1 and start Next.js locally with STEAM_GO_ROUTES=1 STEAM_BENCHMARK=1.
// Pass the server port as the first argument, or use 4195.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

const port = Number(process.argv[2] ?? 4195);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("Pass the port of a local Next.js production server.");
}

const runtimes = ["ts", "go"];
const sizes = [4, 10000];
const concurrency = 8;
const requestsPerBatch = 200;
const batches = 4;
const warmupRequests = 80;

function endpoint(runtime, size, scenario = "initial") {
  return `http://127.0.0.1:${port}/api/steam-reconciliation/${runtime}?size=${size}&scenario=${scenario}`;
}

async function request(url) {
  return fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
}

async function verifyParity(size) {
  const valid = { status: "complete", sourceRows: size, targetRows: size, duplicates: [] };
  const expectations = {
    initial: [200, { ...valid, matching: size - 2, changed: 1, sourceOnly: 1, targetOnly: 1 }],
    replay: [200, { ...valid, matching: size, changed: 0, sourceOnly: 0, targetOnly: 0 }],
    duplicates: [409, {
      status: "blocked",
      sourceRows: size,
      targetRows: size,
      duplicates: [
        { side: "source", gameId: "riverline", count: 2 },
        { side: "target", gameId: "orbit-relay", count: 2 },
      ],
    }],
  };
  for (const [scenario, [status, body]] of Object.entries(expectations)) {
    for (const runtime of runtimes) {
      const response = await request(endpoint(runtime, size, scenario));
      assert.equal(response.status, status, `${runtime} ${scenario}, ${size} rows per side`);
      assert.deepEqual(await response.json(), body, `${runtime} ${scenario}, ${size} rows per side`);
    }
  }
}

async function measureBatch(runtime, size, count) {
  const url = endpoint(runtime, size);
  const latencies = [];
  const start = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async (_, worker) => {
    for (let index = worker; index < count; index += concurrency) {
      const sent = performance.now();
      const response = await request(url);
      assert.equal(response.status, 200, url);
      await response.arrayBuffer();
      latencies.push(performance.now() - sent);
    }
  }));
  return { latencies, elapsed: performance.now() - start };
}

function round(value) {
  return Number(value.toFixed(2));
}

function summarize({ latencies, elapsed }) {
  latencies.sort((left, right) => left - right);
  const percentile = (ratio) => round(latencies[Math.ceil(latencies.length * ratio) - 1]);
  return {
    requests: latencies.length,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    p99Ms: percentile(0.99),
    requestsPerSecond: round(1000 * latencies.length / elapsed),
  };
}

for (const query of ["scenario=unknown", "scenario=initial&scenario=replay", "size=10001", "size=4&size=4"]) {
  const bodies = [];
  for (const runtime of runtimes) {
    const response = await request(`http://127.0.0.1:${port}/api/steam-reconciliation/${runtime}?${query}`);
    assert.equal(response.status, 400, `${runtime} ${query}`);
    bodies.push(await response.json());
  }
  assert.deepEqual(bodies[0], bodies[1], query);
}

const workloads = [];
for (const size of sizes) {
  await verifyParity(size);
  for (const runtime of runtimes) await measureBatch(runtime, size, warmupRequests);
  const samples = Object.fromEntries(runtimes.map((runtime) => [runtime, { latencies: [], elapsed: 0 }]));
  for (let batch = 0; batch < batches; batch += 1) {
    for (const runtime of batch % 2 === 0 ? runtimes : [...runtimes].reverse()) {
      const result = await measureBatch(runtime, size, requestsPerBatch);
      samples[runtime].latencies.push(...result.latencies);
      samples[runtime].elapsed += result.elapsed;
    }
  }
  workloads.push({ rowsPerSnapshot: size, ...Object.fromEntries(runtimes.map((runtime) => [runtime, summarize(samples[runtime])])) });
}

console.log(JSON.stringify({
  node: process.version,
  platform: `${process.platform}/${process.arch}`,
  concurrency,
  warmupRequests,
  batches,
  samplesPerBatch: requestsPerBatch,
  verifiedScenarios: ["initial", "replay", "duplicates"],
  workloads,
}, null, 2));
