import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { example, simulate, analyse, validate, cycle } from "../src/model.js";
import { generate, parseLog, fingerprint } from "../src/export.js";
const runtime = fs.readFileSync("src/runtime.h", "utf8");
test("blocking cycle has a closed, directed witness and stops export", () => {
  const g = example(),
    l = cycle(g);
  assert.deepEqual(
    l.map((e) => e.source),
    ["n1", "n2", "n3"],
  );
  assert.equal(l.at(-1).target, l[0].source);
  assert.throws(() => generate(g, runtime), /cycle/);
});
test("pulse feedback does not wait for a reply", () => {
  const a = analyse(example(true));
  assert.equal(a.loop.length, 0);
  assert.equal(a.gaps.length, 2);
  assert.equal(a.verdict, "Blocking IPC present");
  assert.equal(a.u, 0.25);
});
test("independent cycles require independent changes", () => {
  const g = example();
  g.edges.push({ source: "n4", target: "n4", id: "e44", mode: "send" });
  g.edges[2].mode = "pulse";
  assert.equal(cycle(g)[0].id, "e44");
});
test("RM sufficient bound is not necessary", () => {
  const g = example();
  g.nodes = g.nodes.slice(0, 2);
  g.edges = [];
  g.nodes[0].data.wcet = 10;
  g.nodes[1].data.wcet = 16;
  assert.equal(analyse(g).verdict, "Bound inconclusive");
  assert.equal(simulate(g).jobs.filter((j) => j.miss).length, 0);
  g.nodes[1].data.deadline = 20;
  assert.equal(analyse(g).verdict, "RM assumptions unmet");
});
test("default model, simulated response and release count", () => {
  const m = simulate(example(true));
  assert.equal(m.end, 160);
  assert.equal(m.jobs.length, 15);
  assert.deepEqual(
    m.jobs.slice(0, 4).map((j) => j.finish),
    [1, 4, 10, 18],
  );
});
test("preemption resumes interrupted job and records a miss", () => {
  const g = example();
  g.nodes = g.nodes.slice(0, 2);
  g.nodes[0].data.wcet = 6;
  g.nodes[1].data.wcet = 18;
  g.nodes[1].data.deadline = 26;
  const m = simulate(g);
  assert.deepEqual(
    m.segments.map((s) => s.j.id),
    ["n1", "n2", "n1", "n2"],
  );
  assert.equal(m.jobs[1].finish, 30);
  assert(m.jobs[1].miss);
});
test("unfinished job due at window edge is late", () => {
  const g = example();
  g.nodes[0].data.wcet = 21;
  assert.equal(analyse(g).verdict, "Over capacity");
  assert(simulate(g).jobs.at(-1).miss);
});
test("invalid periods and identifiers rejected before export", () => {
  const g = example(true);
  g.nodes[1].data.period = 0;
  assert.throws(() => validate(g));
  g.nodes[1].data.period = 20;
  g.nodes[0].id = "../x";
  assert.throws(() => generate(g, runtime));
});
test("one source per node and stable project files", () => {
  const g = example(true),
    f = generate(g, runtime);
  for (const k in f)
    assert.equal(f[k], fs.readFileSync("example-qnx/" + k, "utf8"));
  assert.match(f["n3.c"], /PULSE/);
  assert.match(f["n1.c"], /SEND/);
  assert.match(f["runtime.h"], /MsgReply/);
  assert.doesNotMatch(runtime, /\\\\n/);
  assert.equal(Object.keys(f).filter((k) => k.endsWith(".c")).length, 4);
});
test("import compares exact graph configuration and validates samples", () => {
  const g = example(true);
  const csv = [
    "# synapse " + fingerprint(g),
    "node,job,start_lag_us,response_us,miss,received_sends,received_pulses",
    ...g.nodes.map((n) => n.id + ",1,10,3010,0,2,1"),
  ].join("\n");
  assert.equal(parseLog(g, csv).rows.n3.peak, 3.01);
  assert.throws(() => parseLog(g, csv.replace("n4,1", "n4,2")));
  g.nodes[0].data.priority++;
  assert.throws(() => parseLog(g, csv), /Wrong build/);
});
test("run.sh avoids pdksh built-in aliases as function names", () => {
  // QNX /bin/sh is pdksh, which predefines `stop`, `r`, `history`, etc. as aliases;
  // `stop() {` expands to `kill -STOP() {` and fails with "syntax error: `(' unexpected".
  const sh = generate(example(true), runtime)["run.sh"];
  const aliases = ["stop", "r", "history", "hash", "type", "functions", "integer", "nohup", "suspend", "autoload", "login", "local"];
  for (const [, name] of sh.matchAll(/^\s*([A-Za-z_][\w]*)\s*\(\)\s*\{/gm))
    assert.ok(!aliases.includes(name), `function ${name}() collides with a pdksh alias`);
});
test("report.sh embeds a parseable workflow summary and only posts when configured", () => {
  const sh = generate(example(true), runtime)["report.sh"];
  const meta = JSON.parse(sh.match(/-v meta='([^']*)'/)[1]);
  assert.deepEqual(meta.nodes.map((n) => n.id), ["n1", "n2", "n3", "n4"]);
  assert.ok(meta.edges.some((e) => e.mode === "pulse"));
  assert.match(sh, /SYNAPSE_WEBHOOK:\?/);
  assert.match(sh, /SYNAPSE_CACERT:\+--cacert/);
  assert.doesNotMatch(sh, /--insecure|\s-k\s/);
});
