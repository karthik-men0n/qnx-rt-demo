import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { analyse } from "../src/trigger/analyse.js";

// Rebuild the report.sh payload from the recorded QNX CSV so the test uses real data.
function reportFrom(csvPath, edgeMode) {
  const lines = fs.readFileSync(csvPath, "utf8").trim().split(/\r?\n/);
  const rows = lines.slice(2).map((l) => l.split(","));
  const nodes = {};
  for (const [id, , , resp, miss] of rows) {
    const n = (nodes[id] ??= { id, jobs: 0, misses: 0, peak_us: 0, response_us: [] });
    n.jobs++; n.misses += +miss; n.peak_us = Math.max(n.peak_us, +resp); n.response_us.push(+resp);
  }
  return {
    build: lines[0].replace("# synapse ", ""),
    workflow: {
      nodes: [
        { id: "n1", name: "Sample clock", period_ms: 20, wcet_ms: 1, deadline_ms: 5, priority: 16 },
        { id: "n2", name: "Wind sensor", period_ms: 40, wcet_ms: 3, deadline_ms: 40, priority: 14 },
        { id: "n3", name: "Gust detector", period_ms: 80, wcet_ms: 6, deadline_ms: 80, priority: 12 },
        { id: "n4", name: "Event log", period_ms: 160, wcet_ms: 8, deadline_ms: 160, priority: 10 },
      ],
      edges: [
        { source: "n1", target: "n2", mode: edgeMode },
        { source: "n2", target: "n3", mode: "send" },
        { source: "n3", target: "n1", mode: "pulse" },
        { source: "n3", target: "n4", mode: "pulse" },
      ],
    },
    nodes: Object.values(nodes),
  };
}
const csv = (m) => new URL(`../../../measurements/qemu-x86_64-5ms-${m}.csv`, import.meta.url);

test("send run: misses cluster at the coincident release and the fix is a pulse", () => {
  const r = analyse(reportFrom(csv("send"), "send"));
  assert.equal(r.verdict, "deadline_misses");
  const f = r.findings[0];
  assert.equal(f.node, "n1");
  assert.equal(f.misses, 76);
  assert.equal(f.hyperperiod_ms, 160);
  assert.deepEqual(f.concentrated_at_ms, [0, 80]);
  assert.equal(f.every_miss_at_those_offsets, true);
  assert.deepEqual(f.co_released_with, ["n2", "n3"]);
  assert.deepEqual(f.waits_on_co_released, ["n2", "n3"]);
  assert.deepEqual(f.blocking_send_path, ["n1", "n2", "n3"]);
  assert.match(f.recommendation, /make n1 → n2 a pulse/);
});
test("pulse run: no findings", () => {
  assert.equal(analyse(reportFrom(csv("pulse"), "pulse")).verdict, "ok");
});
