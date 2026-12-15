// Pure analysis of a SYNAPSE run report produced by report.sh on a QNX target.
// No I/O, so it can be unit-tested without Trigger.dev.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const lcm = (a, b) => (a / gcd(a, b)) * b;

export function analyse(report) {
  const meta = Object.fromEntries((report.workflow?.nodes ?? []).map((n) => [n.id, n]));
  const edges = report.workflow?.edges ?? [];
  const periods = Object.values(meta).map((n) => n.period_ms).filter(Boolean);
  const hyper = periods.length ? periods.reduce(lcm) : 0;
  const findings = [];

  for (const node of report.nodes ?? []) {
    const m = meta[node.id];
    if (!m || !node.misses) continue;
    const deadlineUs = m.deadline_ms * 1000;
    // Group recorded jobs by their release offset inside one hyperperiod.
    const phases = new Map();
    node.response_us.forEach((r, i) => {
      const offset = hyper ? (i * m.period_ms) % hyper : 0;
      const p = phases.get(offset) ?? { offset_ms: offset, jobs: 0, misses: 0, worst_us: 0 };
      p.jobs++;
      if (r > deadlineUs) p.misses++;
      p.worst_us = Math.max(p.worst_us, r);
      phases.set(offset, p);
    });
    const byPhase = [...phases.values()].sort((a, b) => a.offset_ms - b.offset_ms);
    // Misses that recur at a few fixed offsets point at releases that coincide every cycle.
    const missing = byPhase.filter((p) => p.misses > 0);
    const concentrated = missing.length > 0 && missing.length <= byPhase.length / 2;
    const offsets = concentrated ? missing.map((p) => p.offset_ms) : [];
    const coReleased = concentrated
      ? Object.values(meta).filter((o) => o.id !== node.id && offsets.every((t) => t % o.period_ms === 0)).map((o) => o.id)
      : [];

    // Longest chain of blocking sends starting at this node (by CPU budget).
    const chain = (id, seen = new Set([id])) => {
      let best = [id];
      for (const e of edges) {
        if (e.source !== id || e.mode !== "send" || seen.has(e.target)) continue;
        const next = [id, ...chain(e.target, new Set([...seen, e.target]))];
        const work = (c) => c.reduce((s, n) => s + (meta[n]?.wcet_ms ?? 0), 0);
        if (work(next) > work(best)) best = next;
      }
      return best;
    };
    const path = chain(node.id);
    const pathWork = path.reduce((s, n) => s + (meta[n]?.wcet_ms ?? 0), 0);
    const waitsOn = path.slice(1).filter((id) => coReleased.includes(id));

    let recommendation = `Review ${m.name}: reduce its work or relax its ${m.deadline_ms} ms deadline.`;
    if (path.length > 1 && pathWork * 1000 > deadlineUs) {
      recommendation = `${m.name} misses ${offsets.length ? `at ${offsets.join(" and ")} ms of every ${hyper} ms cycle, when ${coReleased.join(" and ")} also release. It ` : ""}blocks on ${path.slice(1).join(" → ")} (${pathWork} ms of CPU along the send path) but has a ${m.deadline_ms} ms deadline. If ${node.id} needs no reply, make ${node.id} → ${path[1]} a pulse (MsgSendPulse).`;
    }

    findings.push({
      node: node.id,
      name: m.name,
      misses: node.misses,
      jobs: node.jobs,
      miss_rate: +(node.misses / node.jobs).toFixed(4),
      peak_ms: node.peak_us / 1000,
      deadline_ms: m.deadline_ms,
      hyperperiod_ms: hyper,
      phases: byPhase.map((p) => ({ ...p, worst_ms: p.worst_us / 1000 })),
      concentrated_at_ms: offsets,
      every_miss_at_those_offsets: missing.every((p) => p.misses === p.jobs),
      co_released_with: coReleased,
      blocking_send_path: path,
      blocking_path_cpu_ms: pathWork,
      waits_on_co_released: waitsOn,
      recommendation,
    });
  }
  return {
    build: report.build,
    os: report.os,
    verdict: findings.length ? "deadline_misses" : "ok",
    findings,
  };
}
