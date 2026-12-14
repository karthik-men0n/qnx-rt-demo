export const kinds = ["Timer", "Sensor", "Server", "Logger"];
export function example(fixed = false) {
  const nodes = [
    ["Timer", "Sample clock", 20, 1, 20, 16, 42, 48],
    ["Sensor", "Wind sensor", 40, 3, 40, 14, 390, 48],
    ["Server", "Gust detector", 80, 6, 80, 12, 390, 322],
    ["Logger", "Event log", 160, 8, 160, 10, 42, 322],
  ].map(([kind, name, period, wcet, deadline, priority, x, y], i) => ({
    id: "n" + (i + 1),
    type: "task",
    position: { x, y },
    data: { kind, name, period, wcet, deadline, priority },
  }));
  const edges = [
    [1, 2],
    [2, 3],
    [3, 1, fixed],
    [3, 4, true],
  ].map(([a, b, p]) => ({
    id: "e" + a + b,
    source: "n" + a,
    target: "n" + b,
    mode: p ? "pulse" : "send",
  }));
  return { nodes, edges };
}
export function validate(g) {
  if (
    !g ||
    !Array.isArray(g.nodes) ||
    !Array.isArray(g.edges) ||
    !g.nodes.length ||
    g.nodes.length > 24
  )
    throw Error("Use 1–24 nodes.");
  const ids = new Set(),
    links = new Set();
  for (const n of g.nodes) {
    if (
      !/^n[1-9][0-9]{0,5}$/.test(n.id) ||
      typeof n.id !== "string" ||
      ids.has(n.id) ||
      !Number.isFinite(n.position.x) ||
      !Number.isFinite(n.position.y)
    )
      throw Error("Invalid node ID or position.");
    ids.add(n.id);
    const d = n.data;
    if (
      !kinds.includes(d.kind) ||
      typeof d.name !== "string" ||
      !d.name.trim() ||
      d.name.length > 28
    )
      throw Error("Each name must have 1–28 characters.");
    for (const k of ["period", "wcet", "deadline", "priority"])
      if (
        !Number.isInteger(d[k]) ||
        d[k] < 1 ||
        d[k] > (k === "priority" ? 63 : 10000)
      )
        throw Error("Invalid " + k);
  }
  for (const e of g.edges) {
    const pair = e.source + "-" + e.target;
    if (
      !ids.has(e.source) ||
      !ids.has(e.target) ||
      !["send", "pulse"].includes(e.mode) ||
      links.has(pair) ||
      links.has(e.id) ||
      !/^e\w{1,32}$/.test(e.id)
    )
      throw Error("Invalid or duplicate connection.");
    links.add(pair);
    links.add(e.id);
  }
  return g;
}
// An edge is in a directed cycle iff its target can reach its source.
// Return one witness per iteration so fixing one loop never clears a second one.
export function cycle({ edges }) {
  const sends = edges.filter((e) => e.mode === "send");
  function path(from, to, seen) {
    if (from === to) return [];
    if (seen.has(from)) return;
    seen.add(from);
    for (const e of sends)
      if (e.source === from) {
        const p = path(e.target, to, seen);
        if (p) return [e, ...p];
      }
  }
  for (const e of sends) {
    const p = path(e.target, e.source, new Set());
    if (p) return [e, ...p];
  }
  return [];
}
export function analyse(g) {
  const { nodes, edges } = g,
    n = nodes.length,
    by = (id) => nodes.find((a) => a.id === id).data;
  const u = nodes.reduce((s, { data: d }) => s + d.wcet / d.period, 0),
    bound = n * (2 ** (1 / n) - 1);
  const rm = nodes.every(
    ({ data: a }) =>
      a.period === a.deadline &&
      nodes.every(
        ({ data: b }) => a.period >= b.period || a.priority > b.priority,
      ),
  );
  const sync = edges.filter((e) => e.mode === "send");
  const gaps = sync.filter(
    (e) => by(e.source).priority > by(e.target).priority,
  );
  const verdict =
    u > 1 + 1e-10
      ? "Over capacity"
      : !rm
        ? "RM assumptions unmet"
        : sync.length
          ? "Blocking IPC present"
          : u > bound + 1e-10
            ? "Bound inconclusive"
            : "Within RM bound";
  return { u, bound, rm, verdict, gaps, loop: cycle(g) };
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
// Discrete release, preemption and completion events. No IPC cost or waiting.
export function simulate({ nodes }) {
  let h = 1;
  for (const { data: d } of nodes) {
    h = (h / gcd(h, d.period)) * d.period;
    if (h > 10000) break;
  }
  const end = Math.min(h, 10000),
    next = nodes.map(() => 0),
    queue = [],
    segments = [],
    jobs = [];
  let t = 0,
    order = 0,
    prev = null;
  while (t < end) {
    for (let i = 0; i < nodes.length; i++)
      if (next[i] === t) {
        const { id, data: d } = nodes[i],
          j = {
            id,
            start: t,
            due: t + d.deadline,
            remaining: d.wcet,
            p: d.priority,
            order: order++,
          };
        jobs.push(j);
        queue.push(j);
        next[i] += d.period;
      }
    // FIFO within each priority, including resuming before peers after preemption.
    if (jobs.length > 8000) return { limit: true, segments: [], jobs: [], end };
    const release = Math.min(...next, end);
    if (!queue.length) {
      t = release;
      continue;
    }
    let best = 0;
    for (let i = 1; i < queue.length; i++)
      if (queue[i].p > queue[best].p) best = i;
    const j = queue[best],
      until = Math.min(t + j.remaining, release);
    if (prev && prev.j === j && prev.to === t) prev.to = until;
    else {
      prev = { j, from: t, to: until };
      segments.push(prev);
    }
    j.remaining -= until - t;
    t = until;
    if (!j.remaining) {
      j.finish = t;
      queue.splice(best, 1);
    }
  }
  for (const j of jobs)
    j.miss = j.finish != null ? j.finish > j.due : j.due <= end;
  return { end, truncated: h > end, segments, jobs };
}
export function clean(g) {
  return {
    nodes: g.nodes.map(({ id, data, position }) => ({
      id,
      data,
      position,
      type: "task",
    })),
    edges: g.edges.map(({ id, source, target, mode }) => ({
      id,
      source,
      target,
      mode,
    })),
  };
}
