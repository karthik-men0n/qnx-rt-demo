import React, { useState as state, useMemo, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ReactFlow,
  ReactFlowProvider,
  Handle,
  Background,
  Controls,
  applyNodeChanges,
  ConnectionMode,
  MarkerType,
  Position,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./style.css";
import {
  Play,
  Square,
  Timer,
  Radio,
  Server,
  ScrollText,
  Workflow,
  Download,
  FileCode2,
  Upload,
  Plus,
  Trash2,
  ChartGantt,
  CheckCircle2,
  TriangleAlert,
  ArrowRight,
  ArrowRightLeft,
  CircuitBoard,
  Settings2,
  RotateCcw,
  Activity,
  ChevronDown,
  Braces,
  Info,
  FileJson,
  Box,
  Copy,
  Check,
} from "lucide-react";
import JSZip from "jszip";
import Prism from "prismjs";
import "prismjs/components/prism-c";
import "prismjs/components/prism-json";
import { example, validate, kinds, analyse, simulate, clean } from "./model";
import { generate, fingerprint, parseLog } from "./export";
import runtime from "./runtime.h";
import Scope, { Chain } from "./Scope";
import { builds, windStation, sendPath, playback } from "./experiment";
const symbols = { Timer, Sensor: Radio, Server, Logger: ScrollText };
const colors = {
  Timer: "#4e2ecf",
  Sensor: "#0b7a5c",
  Server: "#1d4ed8",
  Logger: "#c84b1c",
};
const pct = (v) => (v * 100).toFixed(1) + "%";
function download(content, name) {
  const url = URL.createObjectURL(
    content instanceof Blob
      ? content
      : new Blob([content], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
function Task({ id, data: d }) {
  const Icon = symbols[d.kind];
  return (
    <div className="task" style={{ "--t": colors[d.kind] }}>
      {Object.values(Position).map((p) => (
        <Handle key={p} position={p} id={p} type="source" />
      ))}
      <div className="task-head">
        <span className="task-kind">
          <Icon />
          {d.kind}
        </span>
        <span className="node-id">{id}</span>
      </div>
      <div className="task-body">
        <b title={d.name}>{d.name}</b>
      </div>
      <div className="facts">
        <span>{d.period} ms</span>
        <span>{d.wcet} ms CPU</span>
        <span className="prio">P{d.priority}</span>
      </div>
    </div>
  );
}
const types = { task: Task };
function Inspector({ g, a, selected, update, drop, fix, mode, path, repair }) {
  const node = g.nodes.find((n) => n.id === selected),
    edge = g.edges.find((e) => e.id === selected);
  const culprit = a.loop.at(-1),
    label = (id) => g.nodes.find((n) => n.id === id)?.data.name;
  return (
    <aside>
      <section>
        <div className="title">
          <Activity />
          A · Analysis
          <span className={"badge " + (culprit ? "warn" : "good")}>
            {culprit ? "Review" : "No send cycle"}
          </span>
        </div>
        {culprit ? (
          <div className="issue">
            <strong>
              <TriangleAlert />
              Possible deadlock
            </strong>
            <div className="cycle-chips">
              {[...a.loop.map((e) => label(e.source)), label(culprit.target)].map(
                (name, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && <ArrowRight />}
                    <span>{name}</span>
                  </React.Fragment>
                ),
              )}
            </div>
            <p>
              Each sender could wait for the next. Change{" "}
              {label(culprit.source)} → {label(culprit.target)} only if no reply
              is needed.
            </p>
            <button onClick={fix}>
              <ArrowRightLeft />
              Use a pulse instead
            </button>
          </div>
        ) : (
          <div className="pass">
            <CheckCircle2 />
            No blocking send cycle
          </div>
        )}
        <Chain {...{ g, path, repair }} />
        <div className="util">
          <span>Modelled CPU load</span>
          <b>{pct(a.u)}</b>
        </div>
        <div className="rail">
          <div
            style={{
              width: pct(Math.min(a.u, 1)),
              background:
                a.u > 1 ? "#c43118" : a.u > a.bound ? "#c47600" : undefined,
            }}
          />
          <i style={{ left: pct(a.bound) }} title={"RM bound " + pct(a.bound)} />
        </div>
        <p className="gray">
          RM bound {pct(a.bound)} · {a.verdict}
        </p>
        <details>
          <summary>Timing and priorities ({a.gaps.length})</summary>
          <p>
            U = Σ C/T. The Liu–Layland bound is sufficient for independent,
            preemptible, rate-monotonic tasks with D = T on one core. Crossing
            it alone does not imply deadline failure.
          </p>
          {a.gaps.map((e) => (
            <p key={e.id}>
              {label(e.source)} → {label(e.target)} waits on a lower base
              priority. QNX normally inherits sender priority. Check service
              time and queueing.
            </p>
          ))}
        </details>
      </section>
      <section>
        <div className="title">
          <Settings2 />
          {node ? "B · Node properties" : edge ? "B · Connection" : "B · Inspector"}
          {(edge || node) && (
            <button
              className="icon"
              title="Delete selection"
              disabled={!!node && g.nodes.length === 1}
              onClick={() => drop(selected)}
            >
              <Trash2 />
            </button>
          )}
        </div>
        {node ? (
          <div key={node.id} className="fields">
            <label className="full">
              Display name
              <input
                maxLength="28"
                value={node.data.name}
                onChange={(e) => update({ name: e.target.value })}
                onBlur={(e) =>
                  !e.target.value.trim() && update({ name: node.data.kind })
                }
              />
            </label>
            {[
              ["period", "Period (ms)"],
              ["wcet", "WCET (ms)"],
              ["priority", "FIFO priority"],
              ["deadline", "Deadline (ms)"],
            ].map(([k, name]) => (
              <label key={k}>
                {name}
                <input
                  type="number"
                  min="1"
                  max={k === "priority" ? 63 : 10000}
                  defaultValue={node.data[k]}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    if (e.target.validity.valid && e.target.value)
                      update({ [k]: Number(e.target.value) });
                  }}
                  onBlur={(e) => {
                    e.target.value = node.data[k];
                  }}
                />
              </label>
            ))}
            <p className="gray full">
              WCET is estimated CPU time per job. Higher FIFO numbers run first.
            </p>
          </div>
        ) : edge ? (
          <>
            <div className="edge-pair">
              <span>{label(edge.source)}</span>
              <ArrowRight />
              <span>{label(edge.target)}</span>
            </div>
            <span className="field-label">Channel behaviour</span>
            <div className="mode-switch" role="group" aria-label="Channel behaviour">
              {[
                ["send", "MsgSend", "Wait for reply"],
                ["pulse", "Pulse", "No reply"],
              ].map(([val, title, sub]) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={edge.mode === val}
                  className={edge.mode === val ? "active" : ""}
                  onClick={() => mode(edge.id, val)}
                >
                  <strong>{title}</strong>
                  <small>{sub}</small>
                </button>
              ))}
            </div>
          </>
        ) : (
          <p>Click a node or a connection to edit it.</p>
        )}
      </section>
    </aside>
  );
}
function Schedule({ g, measurement, upload }) {
  const sim = useMemo(() => simulate(g), [g]),
    rows = measurement?.hash === fingerprint(g) ? measurement.rows : null;
  if (sim.limit)
    return (
      <div className="page">
        Too many jobs to draw. Increase periods or use a shorter common
        multiple.
      </div>
    );
  const misses = sim.jobs.filter((j) => j.miss).length;
  const activeKinds = kinds.filter((k) =>
    g.nodes.some((n) => n.data.kind === k),
  );
  return (
    <main className="page">
      <div className="page-inner">
        <div className="heading">
          <div>
            <small>02 / HOST SIMULATION · SINGLE CORE</small>
            <h2>
              Fixed-priority <em>schedule</em>
            </h2>
          </div>
          <button onClick={upload}>
            <Upload />
            Import results.csv
          </button>
        </div>
        <p>
          Periodic releases begin together. This CPU-only baseline excludes IPC
          waits, priority inheritance, timers and logging overhead. Timing is
          estimated, even when a send cycle blocks export.
        </p>
        <div className="stats">
          {[
            [sim.truncated ? "Capped window" : "Hyperperiod", sim.end + " ms", false],
            ["Jobs released", sim.jobs.length, false],
            ["Missed in model", misses, misses > 0],
            ["Open jobs", sim.jobs.filter((j) => !j.finish).length, false],
          ].map(([k, v, warn]) => (
            <div key={k} className={warn ? "stat-warn" : ""}>
              <small>{k}</small>
              <b>{v}</b>
            </div>
          ))}
        </div>
        <div className="chart">
          <div className="chart-head">
            <b>Execution timeline</b>
            <div className="chart-legend">
              {activeKinds.map((k) => (
                <span key={k}>
                  <i style={{ background: colors[k] }} />
                  {k}
                </span>
              ))}
              <span>
                <i style={{ background: "#c43118" }} />
                Missed deadline
              </span>
            </div>
          </div>
          <div className="chart-body">
            <div className="lane">
              <b>Time (ms)</b>
              <div className="ticks">
                {Array.from({ length: 9 }, (_, i) => (
                  <span
                    key={i}
                    style={{
                      left: (100 * i) / 8 + "%",
                      transform:
                        i === 0
                          ? "none"
                          : i === 8
                            ? "translateX(-100%)"
                            : "translateX(-50%)",
                    }}
                  >
                    {+((sim.end * i) / 8).toFixed(2)}
                  </span>
                ))}
              </div>
            </div>
            {g.nodes.map(({ id, data: d }) => (
              <div className="lane" key={id}>
                <b>{d.name}</b>
                <div className="track">
                  {sim.segments
                    .filter((x) => x.j.id === id)
                    .map((z) => (
                      <i
                        key={z.from}
                        title={
                          z.from + "–" + z.to + " ms · due " + z.j.due + " ms"
                        }
                        style={{
                          left: (100 * z.from) / sim.end + "%",
                          width: (100 * (z.to - z.from)) / sim.end + "%",
                          background: z.j.miss ? "#c43118" : colors[d.kind],
                        }}
                      />
                    ))}
                </div>
              </div>
            ))}
            <p>
              Coloured bars show CPU execution. Red marks jobs that missed a
              deadline. Hover over a bar for its interval.
            </p>
          </div>
        </div>
        <h3>Model vs. QNX guest</h3>
        <p>
          {rows
            ? "Imported run · " +
              measurement.hash +
              " · Peaks are per sample window."
            : "No target measurements yet. Export the workflow, build it with qcc and run the generated launcher in QNX."}
        </p>
        <div className="table">
          <table>
            <thead>
              <tr>
                <th>Node</th>
                <th className="num">Model peak</th>
                <th className="num">Target peak</th>
                <th className="num">Target misses</th>
                <th className="num">Sends received</th>
                <th className="num">Pulses received</th>
              </tr>
            </thead>
            <tbody>
              {g.nodes.map(({ id, data }) => {
                const times = sim.jobs
                    .filter((j) => j.finish && j.id === id)
                    .map((j) => j.finish - j.start),
                  r = rows?.[id];
                return (
                  <tr key={id}>
                    <td>
                      <span className="node-cell">
                        <i
                          className="kind-dot"
                          style={{ background: colors[data.kind] }}
                        />
                        {data.name}
                      </span>
                    </td>
                    <td className="num">
                      {times.length ? Math.max(...times) + " ms" : "—"}
                    </td>
                    <td className="num">
                      {r ? r.peak.toFixed(3) + " ms" : "—"}
                    </td>
                    <td className="num">
                      {r ? (
                        <span
                          className={
                            "miss-pill " + (r.misses > 0 ? "warn" : "ok")
                          }
                        >
                          {r.misses} / {r.count}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="num">{r?.sends ?? "—"}</td>
                    <td className="num">{r?.pulses ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
function Code({ files, back }) {
  const [active, set] = state("runtime.h");
  const [copied, setCopied] = state(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);
  if (!files)
    return (
      <div className="page">
        <div className="page-inner">
          <h2>
            Export <em>paused</em>
          </h2>
          <p>
            Resolve the synchronous send cycle or invalid fields in the canvas
            first.
          </p>
          <button onClick={back}>Back to canvas</button>
        </div>
      </div>
    );
  const name = files[active] ? active : "runtime.h",
    language = /\.[ch]$/.test(name)
      ? "c"
      : name.endsWith(".json")
        ? "json"
        : "plain";
  const keys = Object.keys(files);
  return (
    <div className="code">
      <nav>
        <div className="code-nav-head">
          <small>QNX 8.0 PROJECT</small>
          <span>{keys.length}</span>
        </div>
        {keys.map((k) => (
          <button
            className={k === name ? "active" : ""}
            key={k}
            onClick={() => {
              set(k);
              setCopied(false);
            }}
          >
            <FileCode2 />
            {k}
          </button>
        ))}
      </nav>
      <main className="source">
        <div className="heading">
          <b>{name}</b>
          <div className="source-actions">
            <span>Generated · build with qcc to verify</span>
            <button
              className="copy-btn"
              onClick={() => {
                navigator.clipboard?.writeText(files[name]);
                setCopied(true);
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
        <pre
          dangerouslySetInnerHTML={{
            __html: Prism.highlight(
              files[name],
              Prism.languages[language],
              language,
            ),
          }}
        />
      </main>
    </div>
  );
}
function Studio() {
  const [g, set] = state(() => {
    try {
      return clean(validate(JSON.parse(localStorage.synapse1)));
    } catch {
      return example();
    }
  });
  const [tab, go] = state("Canvas"),
    [selected, select] = state(g.nodes[1]?.id || g.nodes[0].id),
    [menu, show] = state(false),
    [msg, tell] = state(""),
    [logs, saveLogs] = state(SYNAPSE_RECORDINGS),
    [playing, play] = state(false),
    [tick, seek] = state(0);
  const picker = useRef(),
    log = useRef(),
    rf = useReactFlow();
  const a = useMemo(() => analyse(g), [g]);
  const hash = fingerprint(g);
  const focus =
    g.nodes.find((n) => n.id === selected)?.id ||
    g.edges.find((e) => e.id === selected)?.source ||
    g.nodes[0].id;
  const path = useMemo(() => sendPath(g, focus), [g, focus]);
  const frames = useMemo(
    () => (playing && tab === "Canvas" ? playback(g, simulate(g), a.loop) : []),
    [g, a, playing, tab],
  );
  const frame = frames.length ? frames[tick % frames.length] : null;
  useEffect(() => {
    seek(0);
    if (frames.length < 2) return;
    const timer = setInterval(() => seek((i) => (i + 1) % frames.length), 650);
    return () => clearInterval(timer);
  }, [frames]);
  function repair(id) {
    const e = g.edges.find((e) => e.id === id);
    if (
      !confirm(
        "Change " +
          e.source +
          " → " +
          e.target +
          " to a pulse? Only continue if the sender needs no reply.",
      )
    )
      return;
    mode(id, "pulse");
    select(e.source);
    tell("Pulse selected. Export and rerun to measure the effect.");
  }
  function choose(k) {
    if (hash === builds[k]) return;
    if (
      ![example(), ...Object.keys(builds).map(windStation)].some(
        (preset) => JSON.stringify(clean(preset)) === JSON.stringify(clean(g)),
      ) &&
      !confirm(
        "Replace the current workflow with the wind station preset? Save custom work first.",
      )
    )
      return;
    const target = windStation(k);
    set(target);
    select("n1");
  }
  const files = useMemo(() => {
    try {
      return generate(g, runtime);
    } catch {
      return null;
    }
  }, [g]);
  useEffect(() => {
    try {
      localStorage.synapse1 = JSON.stringify(clean(validate(g)));
    } catch {}
  }, [g]);
  useEffect(() => {
    if (msg) {
      let t = setTimeout(() => tell(""), 4400);
      return () => clearTimeout(t);
    }
  }, [msg]);
  function fit() {
    setTimeout(
      () => rf.fitView({ padding: 0.2, duration: 200, maxZoom: 1.25 }),
      100,
    );
  }
  useEffect(() => {
    const fn = () => fit();
    window.addEventListener("resize", fn);
    return () => window.removeEventListener("resize", fn);
  }, [rf]);
  function load(data) {
    play(false);
    set(clean(validate(data)));
    go("Canvas");
    select(data.nodes[0].id);
    show(false);
    fit();
  }
  function add(kind) {
    if (g.nodes.length >= 24) return tell("24-node limit");
    const id = "n" + (Math.max(...g.nodes.map((n) => +n.id.slice(1))) + 1);
    const n = {
      id,
      type: "task",
      position: {
        x: Math.max(...g.nodes.map((n) => n.position.x)) + 265,
        y: 80,
      },
      data: {
        kind,
        name: kind + " " + id.slice(1),
        period: 100,
        wcet: 2,
        priority: 10,
        deadline: 100,
      },
    };
    set({ ...g, nodes: g.nodes.concat(n) });
    select(id);
    show(false);
    fit();
  }
  function mode(id, value) {
    set((x) => ({
      ...x,
      edges: x.edges.map((e) => (e.id === id ? { ...e, mode: value } : e)),
    }));
    select(id);
  }
  function drop(id) {
    set({
      ...g,
      nodes: g.nodes.filter((n) => n.id !== id),
      edges: g.edges.filter((e) => ![e.source, e.target, e.id].includes(id)),
    });
    select(null);
  }
  function connect({ source, target }) {
    if (g.edges.some((e) => e.source === source && e.target === target))
      return tell("Connection already exists.");
    const id = "e" + Date.now();
    set({ ...g, edges: [...g.edges, { id, source, target, mode: "send" }] });
    select(id);
  }
  const edges = g.edges.map((e) => {
    const from = g.nodes.find((n) => n.id === e.source).position,
      to = g.nodes.find((n) => n.id === e.target).position;
    const dx = to.x - from.x,
      dy = to.y - from.y,
      diag = Math.abs(dx) > 180 && Math.abs(dy) > 100;
    const sides = diag
      ? dy < 0
        ? ["top", "bottom"]
        : ["bottom", "top"]
      : Math.abs(dx) > Math.abs(dy)
        ? dx > 0
          ? ["right", "left"]
          : ["left", "right"]
        : dy >= 0
          ? ["bottom", "top"]
          : ["top", "bottom"];
    const active = frame?.edge === e.id;
    const trace = path?.edges.includes(e);
    const pulse = e.mode === "pulse",
      bad = a.loop.includes(e),
      color = active
        ? frame.reply || pulse
          ? "#0b7a5c"
          : "#c47600"
        : bad && playing
          ? "#c43118"
          : selected === e.id || trace
            ? "#4322a8"
            : bad
              ? "#a6260d"
              : pulse
                ? "#0b7a5c"
                : "#121210";
    return {
      ...e,
      className: active ? (frame.reply ? "fly return" : "fly") : "",
      sourceHandle: sides[0],
      targetHandle: sides[1],
      type: diag ? "default" : "smoothstep",
      pathOptions: { borderRadius: 0 },
      style: {
        stroke: color,
        strokeWidth: selected === e.id || trace || (bad && playing) ? 2.8 : 1.8,
        strokeDasharray: pulse ? "6 4" : undefined,
      },
      markerStart:
        active && frame.reply
          ? {
              type: MarkerType.ArrowClosed,
              color,
              width: 13,
              height: 13,
              orient: "auto-start-reverse",
            }
          : undefined,
      markerEnd:
        active && frame.reply
          ? undefined
          : { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      label: active && frame.reply ? "Reply" : pulse ? "Pulse" : "Send",
      labelBgPadding: [7, 4],
      labelBgBorderRadius: 0,
      labelBgStyle: { fill: "#fffdf9", stroke: "#121210", strokeWidth: 1.25 },
      labelStyle: { fill: color, fontSize: 10.5, fontWeight: 700 },
      interactionWidth: 25,
    };
  });
  async function exportZip() {
    if (!files) {
      go("Canvas");
      tell("Resolve send cycles and complete the node names before export.");
      return;
    }
    const z = new JSZip();
    Object.entries(files).forEach(([name, s]) => z.file(name, s));
    download(
      await z.generateAsync({ type: "blob" }),
      "synapse-" + fingerprint(g) + ".zip",
    );
  }
  async function read(evt, fn) {
    try {
      const file = evt.target.files[0];
      if (!file) return;
      if (file.size > 8e6) throw Error("File too large.");
      fn(await file.text());
    } catch (e) {
      tell(e.message);
    } finally {
      evt.target.value = "";
    }
  }
  return (
    <div className="studio">
      <header>
        <div className="brand">
          <span className="brand-mark">
            <Workflow size={16} />
          </span>
          Synapse
          <span className="brand-tag">QNX 8.0</span>
        </div>
        <div className="tabs">
          {[
            [Workflow, "Canvas", "01"],
            [ChartGantt, "Schedule", "02"],
            [Activity, "Scope", "03"],
            [Braces, "Code", "04"],
          ].map(([Icon, t, idx]) => (
            <button
              key={t}
              className={tab === t ? "active" : ""}
              onClick={() => {
                play(false);
                go(t);
                show(false);
              }}
            >
              <span className="tab-idx">{idx}</span>
              <Icon />
              {t}
              {t === "Canvas" && a.loop.length > 0 && (
                <i className="tab-dot" title="Blocking send cycle detected" />
              )}
            </button>
          ))}
        </div>
        <button
          className={"primary" + (files ? "" : " paused")}
          onClick={exportZip}
        >
          <Download />
          Export QNX ↗
        </button>
      </header>
      <div className="toolbar">
        <b>
          <Box />
          QNX 8.0
        </b>
        <span className="count">
          {g.nodes.length} nodes · {g.edges.length} channels
        </span>
        <span className="build-pill" title="Workflow fingerprint">
          {hash}
        </span>
        <span className={"status-pill " + (a.loop.length ? "warn" : "ok")}>
          <i className={"dot " + (a.loop.length ? "warn" : "ok")} />
          {a.loop.length ? "Send cycle" : "No send cycle"}
        </span>
        <div className="flex" />
        <input
          ref={picker}
          type="file"
          hidden
          accept=".json"
          onChange={(e) => read(e, (s) => load(JSON.parse(s)))}
        />
        <input
          ref={log}
          type="file"
          hidden
          accept=".csv"
          onChange={(e) =>
            read(e, (s) => {
              const parsed = parseLog(g, s);
              saveLogs((prev) => {
                const next = { ...prev, [parsed.hash]: parsed };
                // Bound session storage while retaining the two experiment results.
                for (const key of Object.keys(next))
                  if (
                    key !== parsed.hash &&
                    !Object.values(builds).includes(key)
                  )
                    delete next[key];
                return next;
              });
              tell("Target measurements loaded");
            })
          }
        />
        <button
          className="icon"
          title="Import workflow JSON"
          aria-label="Import workflow JSON"
          onClick={() => picker.current.click()}
        >
          <Upload />
        </button>
        <button
          className="icon"
          title="Save workflow JSON"
          aria-label="Save workflow JSON"
          onClick={() =>
            download(JSON.stringify(clean(g), null, 2), "workflow.json")
          }
        >
          <FileJson />
        </button>
        <span className="sep" aria-hidden="true" />
        <button
          title="Reset to example"
          onClick={() => {
            if (
              confirm("Replace this workflow with the wind station example?")
            ) {
              play(false);
              load(example());
            }
          }}
        >
          <RotateCcw />
          Example
        </button>
        {tab === "Canvas" && (
          <>
            <button
              className={"play-btn" + (playing ? " playing" : "")}
              onClick={() => {
                play(!playing);
                show(false);
              }}
            >
              {playing ? <Square /> : <Play />}
              {playing ? "Stop" : "Play"}
            </button>
            <div className="add">
              <button onClick={() => show(!menu)}>
                <Plus />
                Add node
                <ChevronDown />
              </button>
              {menu && (
                <div className="menu">
                  {kinds.map((k) => {
                    const I = symbols[k];
                    return (
                      <button key={k} onClick={() => add(k)}>
                        <I color={colors[k]} />
                        {k}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {tab === "Canvas" ? (
        <div className="work">
          <div className="canvas">
            <ReactFlow
              nodes={g.nodes.map((n) => ({
                ...n,
                selected: n.id === selected,
                className: frame?.blocked?.includes(n.id)
                  ? "blocked"
                  : frame?.waiting === n.id
                    ? "waiting"
                    : frame?.running === n.id
                      ? "running"
                      : path?.nodes.includes(n.id) && path.edges.length
                        ? "in-chain"
                        : "",
              }))}
              edges={edges}
              nodeTypes={types}
              minZoom={0.1}
              maxZoom={2}
              fitView
              fitViewOptions={{ padding: 0.18, maxZoom: 1.25 }}
              connectionMode={ConnectionMode.Loose}
              onNodesChange={(c) =>
                set((x) => ({
                  ...x,
                  nodes: applyNodeChanges(
                    c.filter((v) =>
                      ["dimensions", "position"].includes(v.type),
                    ),
                    x.nodes,
                  ),
                }))
              }
              onConnect={connect}
              deleteKeyCode={null}
              onPaneClick={() => {
                select(null);
                show(false);
              }}
              onNodeClick={(_, n) => {
                select(n.id);
                show(false);
              }}
              onEdgeClick={(_, e) => {
                select(e.id);
                show(false);
              }}
            >
              <Background gap={22} size={1.25} color="#c5bdae" />
              <Controls showInteractive={false} />
            </ReactFlow>
            <div className="hint">
              {playing ? (
                <i className={"dot " + (frame?.blocked ? "warn" : "live")} />
              ) : (
                <Info />
              )}
              {playing
                ? frame?.blocked
                  ? "Simulated · Possible deadlock · Send cycle frozen"
                  : frame
                    ? "Simulated · " + frame.time + " ms · Illustrative IPC"
                    : "Playback unavailable · Job limit"
                : "Drag between ports to connect · Select a line to edit"}
            </div>
          </div>
          <Inspector
            {...{ g, a, selected, drop, mode, path, repair }}
            update={(d) =>
              set((x) => ({
                ...x,
                nodes: x.nodes.map((n) =>
                  n.id === selected ? { ...n, data: { ...n.data, ...d } } : n,
                ),
              }))
            }
            fix={() => {
              mode(a.loop.at(-1).id, "pulse");
              select(a.loop[0].source);
            }}
          />
        </div>
      ) : tab === "Schedule" ? (
        <Schedule
          g={g}
          measurement={logs[hash]}
          upload={() => log.current.click()}
        />
      ) : tab === "Scope" ? (
        <Scope
          {...{ g, logs, choose, repair }}
          upload={() => log.current.click()}
        />
      ) : (
        <Code files={files} back={() => go("Canvas")} />
      )}
      <footer>
        <span>
          <CircuitBoard />
          QNX SDP 8.0 · x86_64
        </span>
        <span>
          <i className={"dot " + (files ? "ok" : "warn")} />
          {playing ? "Simulated · Illustrative IPC" : "Host model"} ·{" "}
          {files ? "Source ready" : "Export blocked"}
        </span>
      </footer>
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("app")).render(
  <ReactFlowProvider>
    <Studio />
  </ReactFlowProvider>,
);
