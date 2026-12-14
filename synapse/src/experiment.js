import { example, cycle } from "./model.js";
import { fingerprint } from "./export.js";

// Keep the return pulse in all three configurations. Only e12 changes in the pair.
export function windStation(mode) {
  const graph = example(true);
  if (!["reference", "send", "pulse"].includes(mode))
    throw Error("Unknown run");
  if (mode !== "reference") {
    graph.nodes[0].data.deadline = 5;
    graph.edges[0].mode = mode;
  }
  return graph;
}
export const builds = Object.fromEntries(
  ["reference", "send", "pulse"].map((mode) => [
    mode,
    fingerprint(windStation(mode)),
  ]),
);

// One job per participant along a single synchronous path. Parallel execution,
// queues, priority changes, other branches and repeated releases are excluded.
export function sendPath(g, id) {
  if (cycle(g).length) return null;
  const cache = new Map();
  function visit(current) {
    if (cache.has(current)) return cache.get(current);
    const own = g.nodes.find((n) => n.id === current).data.wcet;
    let best = { nodes: [current], edges: [], work: own, downstream: 0 };
    for (const edge of g.edges) {
      if (edge.source !== current || edge.mode !== "send") continue;
      const next = visit(edge.target);
      if (next.work > best.downstream)
        best = {
          nodes: [current, ...next.nodes],
          edges: [edge, ...next.edges],
          work: own + next.work,
          downstream: next.work,
        };
    }
    cache.set(current, best);
    return best;
  }
  return visit(id);
}
export function overThreshold(samples, ms) {
  return samples.reduce((count, us) => count + (us > ms * 1000 ? 1 : 0), 0);
}
export function phaseMedians(samples) {
  if (samples.length < 4) return [];
  return [0, 1, 2, 3].map((i) => {
    const group = samples.filter((_, j) => j % 4 === i).sort((a, b) => a - b);
    const mid = group.length >> 1;
    return (group[mid] + group[(group.length - 1) >> 1]) / 2000;
  });
}

// A playback frame advances CPU time or illustrates traffic at a job finish.
// IPC frames have no simulated duration. A cycle is a possible stalled state.
export function playback(g, sim, loop) {
  if (loop.length) return [{ blocked: loop.map((e) => e.source) }];
  const frames = [];
  for (const { j, from, to } of sim.segments) {
    frames.push({ running: j.id, time: from });
    if (j.finish !== to) continue;
    for (const e of g.edges) {
      if (e.source !== j.id) continue;
      frames.push({
        edge: e.id,
        time: to,
        waiting: e.mode === "send" ? j.id : null,
      });
      if (e.mode === "send")
        frames.push({ edge: e.id, time: to, reply: true, waiting: j.id });
    }
  }
  return frames;
}
