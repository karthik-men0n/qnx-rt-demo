import { validate, analyse, clean } from "./model.js";
export function fingerprint(g) {
  const str = JSON.stringify([
    g.nodes.map((n) => [
      n.id,
      n.data.period,
      n.data.wcet,
      n.data.deadline,
      n.data.priority,
    ]),
    g.edges.map((e) => [e.source, e.target, e.mode]),
  ]);
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16).padStart(8, "0");
}
export function parseLog(g, text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.shift() !== "# synapse " + fingerprint(g))
    throw Error(
      "Wrong build. Import results.csv from this exact configuration.",
    );
  if (
    lines.shift() !==
    "node,job,start_lag_us,response_us,miss,received_sends,received_pulses"
  )
    throw Error("Invalid CSV header.");
  const rows = {},
    samples = {},
    flags = {};
  for (const l of lines) {
    const [id, ...fields] = l.split(",");
    if (
      !g.nodes.some((n) => n.id === id) ||
      fields.length !== 6 ||
      fields.some((f) => !/^\d+$/.test(f)) ||
      !["0", "1"].includes(fields[3])
    )
      throw Error("Invalid data row.");
    const [job, lag, response, miss, s, p] = fields.map(Number);
    const r = (rows[id] ??= {
      count: 0,
      peak: 0,
      misses: 0,
      sends: 0,
      pulses: 0,
    });
    if (
      job !== r.count + 1 ||
      response < lag ||
      fields.some((f) => !Number.isSafeInteger(+f))
    )
      throw Error("Missing or invalid sample.");
    // miss is computed at nanosecond resolution before truncation to µs.
    const deadline = g.nodes.find((n) => n.id === id).data.deadline * 1000;
    if ((miss && response < deadline) || (!miss && response > deadline))
      throw Error("Miss flag disagrees with the configured deadline.");
    (samples[id] ??= []).push(response);
    (flags[id] ??= []).push(miss);
    r.count++;
    r.peak = Math.max(r.peak, response / 1000);
    r.misses += miss;
    r.sends = s;
    r.pulses = p;
  }
  if (g.nodes.some((n) => !rows[n.id])) throw Error("Missing node samples.");
  return { hash: fingerprint(g), rows, samples, flags };
}
export function generate(input, runtime) {
  const g = clean(validate(input)),
    a = analyse(g);
  if (a.loop.length)
    throw Error("Resolve blocking send cycles before exporting.");
  const files = {},
    ids = g.nodes.map((n) => n.id),
    hash = fingerprint(g);
  const channel = (id) => "syn_" + hash + "_" + id;
  for (const { id, data: d } of g.nodes) {
    const outgoing = g.edges.filter((e) => e.source === id);
    files[id + ".c"] =
      `/* SYNAPSE · ${d.kind} · synthetic periodic job, QNX 8.0 */
#define SYN_NODE_ID "${id}"
#define SYN_CHANNEL "${channel(id)}"
#define SYN_HAS_INBOX ${+g.edges.some((e) => e.target === id)}
#define SYN_PRIORITY ${d.priority}
#define SYN_PERIOD_MS ${d.period}
#define SYN_WCET_MS ${d.wcet}
#define SYN_DEADLINE_MS ${d.deadline}
#include "runtime.h"

int main(int argc, char **argv){
    link_t outputs[]={
${outgoing.map((e) => '        {"' + channel(e.target) + '", ' + "SYN_" + e.mode.toUpperCase() + ", -1},").join("\n")}
        {NULL,0,-1}
    };
    return run_node(argc,argv,outputs);
}
`;
  }
  files["runtime.h"] = runtime;
  files.Makefile = `VARIANT ?= gcc_ntox86_64
PROGRAMS = ${ids.join(" ")}
.PHONY: all clean
all: $(PROGRAMS)
$(PROGRAMS): %: %.c runtime.h
\tqcc -V$(VARIANT) -std=gnu11 -O2 -Wall -Wextra -o $@ $<
clean:
\trm -f $(PROGRAMS)
`;
  const total = Math.max(...g.nodes.map((n) => n.data.period));
  files["run.sh"] = `#!/bin/sh
set -eu
cd "$(dirname "$0")"
nodes="${ids.join(" ")}"
pids=""
stop_nodes() {
  for p in $pids; do kill "$p" 2>/dev/null || :; done
  for p in $pids; do wait "$p" 2>/dev/null || :; done
  pids=""
}
trap 'stop_nodes' 0
trap 'exit 1' INT TERM
rm -f results.csv
epoch=$(./${ids[0]} --epoch)
for n in $nodes; do
  ./"$n" "$epoch" > "$n.csv" &
  pids="$pids $!"
done
sleep ${Math.max(9, 4 + Math.ceil((total * 3) / 1000))}
for p in $pids; do kill -0 "$p" || exit 1; done
stop_nodes
echo '# synapse ${hash}' > results.tmp
echo 'node,job,start_lag_us,response_us,miss,received_sends,received_pulses' >> results.tmp
for n in $nodes; do
  test -s "$n.csv" || { echo "Missing samples for $n" >&2; exit 1; }
  cat "$n.csv" >> results.tmp
done
mv results.tmp results.csv
cat results.csv
`;
  // Optional: the QNX target posts its own run summary to a webhook (n8n, Trigger.dev bridge…).
  const safe = (s) => String(s).replace(/[^\w .:+-]/g, "");
  const meta = JSON.stringify({
    nodes: g.nodes.map((n) => ({
      id: n.id,
      kind: safe(n.data.kind),
      name: safe(n.data.name),
      period_ms: n.data.period,
      wcet_ms: n.data.wcet,
      deadline_ms: n.data.deadline,
      priority: n.data.priority,
    })),
    edges: g.edges.map((e) => ({ source: e.source, target: e.target, mode: e.mode })),
  });
  files["report.sh"] = `#!/bin/sh
# Send this run's summary from the QNX target to a webhook as JSON.
# Usage: SYNAPSE_WEBHOOK=https://host/path [SYNAPSE_CACERT=ca.pem] sh report.sh [results.csv]
set -eu
cd "$(dirname "$0")"
csv=\${1:-results.csv}
: "\${SYNAPSE_WEBHOOK:?Set SYNAPSE_WEBHOOK to the receiving URL}"
test -s "$csv" || { echo "Missing $csv. Run sh run.sh first." >&2; exit 1; }
awk -F, -v os="$(uname -a)" -v expected="${hash}" -v meta='${meta}' '
NR == 1 { sub(/^# synapse /, ""); build = $0; next }
NR == 2 { next }
{
  n = $1
  if (!(n in jobs)) { order[++k] = n; resp[n] = "" }
  jobs[n]++; miss[n] += $5; sum[n] += $4
  if ($4 > peak[n]) peak[n] = $4
  resp[n] = resp[n] (resp[n] == "" ? "" : ",") $4
  sends[n] = $6; pulses[n] = $7
}
END {
  gsub(/["\\\\]/, "", os)
  printf "{\\"source\\":\\"synapse-qnx\\",\\"build\\":\\"%s\\",\\"expected_build\\":\\"%s\\",\\"os\\":\\"%s\\",\\"workflow\\":%s,\\"nodes\\":[", build, expected, os, meta
  for (i = 1; i <= k; i++) {
    n = order[i]
    printf "%s{\\"id\\":\\"%s\\",\\"jobs\\":%d,\\"misses\\":%d,\\"peak_us\\":%d,\\"mean_us\\":%d,\\"received_sends\\":%d,\\"received_pulses\\":%d,\\"response_us\\":[%s]}", (i > 1 ? "," : ""), n, jobs[n], miss[n], peak[n], sum[n] / jobs[n], sends[n], pulses[n], resp[n]
  }
  print "]}"
}' "$csv" > report.json
curl -sS -f -m 30 -H 'Content-Type: application/json' \${SYNAPSE_CACERT:+--cacert "$SYNAPSE_CACERT"} --data-binary @report.json "$SYNAPSE_WEBHOOK"
echo
`;
  files["workflow.json"] = JSON.stringify(g, null, 2);
  files["README.md"] = `# SYNAPSE · QNX 8.0 benchmark ${hash}

Use an isolated, single-vCPU x86-64 QNX 8.0 guest with a writable directory.
Build on the host in a QNX SDP 8.0 shell (source ~/qnx800/qnxsdp-env.sh).

    make clean all
    # Copy all binaries (${ids.join(", ")}), run.sh to the same target folder.
    # In that folder on QNX
    sh run.sh

For ARM64 build with make clean all VARIANT=gcc_ntoaarch64le. Use a guest
with permission to set the chosen FIFO priorities, publish local names,
create channels and send pulses. Run one instance at a time. The launcher
ends benchmark processes after a fixed window. Do not run overload tests on
shared hardware. Use a disposable VM. A stopped guest or starvation can
require external intervention. Each process logs its own CSV.

Copy results.csv back to the Schedule view. The first line identifies this
configuration. Miss compares completion against the ideal absolute release
plus deadline. Response includes dispatch delay, synthetic CPU work and
outgoing IPC. Received message and notification counts are cumulative.
Inspect counts and sample totals before interpreting peaks. Queued or lost
timer pulses can skew release estimates. The first sample is job 1.
QEMU timing is not a hard real-time guarantee. The host model excludes
kernel costs, preemption overhead, blocking, inheritance and logging.

Each label denotes a periodic synthetic workload, not a physical device.
Incoming sends are acknowledged immediately when serviced. Pulses carry a
sequence number, have no reply and never trigger additional outgoing work.
All nodes publish on their own timer, in edge insertion order. Incoming
traffic may wait behind a running job. No server timeout is implemented.

## Process map

${g.nodes.map((n) => "- " + n.id + " · " + n.data.kind + " · " + n.data.name.replace(/[^a-zA-Z0-9 _-]/g, " ")).join("\n")}
`;
  return files;
}
