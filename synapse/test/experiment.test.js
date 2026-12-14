import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { example, cycle, simulate } from "../src/model.js";
import { parseLog, generate } from "../src/export.js";
import {
  builds,
  windStation,
  overThreshold,
  phaseMedians,
  sendPath,
  playback,
} from "../src/experiment.js";
const runtime = fs.readFileSync("src/runtime.h", "utf8");
const reference = fs.readFileSync(
  "measurements/qemu-x86_64-results.csv",
  "utf8",
);
const send = windStation("send"),
  pulse = windStation("pulse");
test("The 20 ms QEMU trace is unchanged by retrospective exploration", () => {
  const log = parseLog(windStation("reference"), reference);
  assert.equal(log.samples.n1.length, 304);
  assert.deepEqual(
    [20, 12, 8, 5, 3].map((d) => overThreshold(log.samples.n1, d)),
    [0, 2, 73, 75, 150],
  );
  assert.deepEqual(
    phaseMedians(log.samples.n1).map((ms) => ms.toFixed(2)),
    ["8.14", "1.48", "3.87", "1.56"],
  );
  assert.equal(log.rows.n1.misses, 0);
  assert.equal(
    log.flags.n1.reduce((a, b) => a + b, 0),
    0,
  );
  assert.equal(overThreshold([4999, 5000, 5001], 5), 1);
});
test("The pair changes only e12 while retaining the notification return edge", () => {
  const changed = structuredClone(send);
  assert.equal(changed.edges[2].mode, "pulse");
  changed.edges[0].mode = "pulse";
  assert.deepEqual(changed, pulse);
  assert.equal(new Set(Object.values(builds)).size, 3);
  for (const [mode, g] of Object.entries({ send, pulse })) {
    const out = generate(g, runtime);
    assert.match(out["n1.c"], /#define SYN_DEADLINE_MS 5\n/);
    assert.ok(out["n1.c"].includes("SYN_" + mode.toUpperCase()));
    assert.ok(out["run.sh"].includes("# synapse " + builds[mode]));
    assert.equal(
      simulate(g).jobs.filter((j) => j.id === "n1" && j.miss).length,
      0,
    );
    assert.throws(() => parseLog(g, reference), /Wrong build/);
  }
});
test("The longest synchronous path distinguishes own CPU from downstream work", () => {
  const path = sendPath(send, "n1");
  assert.deepEqual(path.nodes, ["n1", "n2", "n3"]);
  assert.equal(path.downstream, 9);
  assert.equal(path.work, 10);
  assert.equal(sendPath(example(), "n1"), null);
  assert.equal(sendPath(pulse, "n1").downstream, 0);
  const fork = structuredClone(send);
  fork.edges.unshift({ id: "e14", source: "n1", target: "n4", mode: "send" });
  assert.deepEqual(sendPath(fork, "n1").nodes, path.nodes);
});
test("Illustrative playback freezes a cycle and only shows replies on sends", () => {
  const g = example();
  assert.deepEqual(playback(g, simulate(g), cycle(g)), [
    { blocked: ["n1", "n2", "n3"] },
  ]);
  const frames = playback(send, simulate(send), []);
  assert.deepEqual(frames[0], { running: "n1", time: 0 });
  assert.equal(frames[1].waiting, "n1");
  assert.equal(frames[2].reply, true);
  const repaired = playback(pulse, simulate(pulse), []).filter(
    (f) => f.edge === "e12",
  );
  assert.equal(repaired.length, 8);
  assert.ok(repaired.every((f) => !f.waiting && !f.reply));
});
test("Import isolates variants and respects nanosecond miss flags at the truncated boundary", () => {
  const csv = [
    "# synapse " + builds.send,
    reference.split(/\r?\n/)[1],
    "n1,1,0,5000,1,0,0",
    "n2,1,0,1000,0,1,0",
    "n3,1,0,1000,0,1,0",
    "n4,1,0,1000,0,0,1",
  ].join("\n");
  assert.equal(parseLog(send, csv).flags.n1[0], 1);
  assert.throws(() => parseLog(pulse, csv), /Wrong build/);
  assert.throws(
    () => parseLog(send, csv.replace("5000,1", "5001,0")),
    /Miss flag/,
  );
  assert.throws(
    () => parseLog(send, csv.replace("5000,1", "4999,1")),
    /Miss flag/,
  );
});
