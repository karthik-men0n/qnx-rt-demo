import React, { useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  Upload,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { simulate } from "./model";
import { parseLog, fingerprint } from "./export";
import {
  windStation,
  builds,
  phaseMedians,
  overThreshold,
  sendPath,
} from "./experiment";
import referenceCSV from "../measurements/qemu-x86_64-results.csv";
import "./scope.css";

const reference = parseLog(windStation("reference"), referenceCSV);
const pretty = (ms) => Number(ms.toFixed(3)) + " ms";
const names = {
  reference: "Reference · 20 ms",
  send: "Send · 5 ms",
  pulse: "Pulse · 5 ms",
};
const tones = {
  reference: "#4af2c8",
  send: "#4af2c8",
  pulse: "#c49bff",
  custom: "#4af2c8",
};
export function Chain({ g, path, repair, startPair }) {
  if (!path?.edges.length) return null;
  const nodes = path.nodes.map((id) => g.nodes.find((n) => n.id === id));
  const [a, b] = nodes;
  return (
    <div className="chain">
      <b>Blocking send path</b>
      <div className="path">
        {nodes.map((n, i) => (
          <React.Fragment key={n.id}>
            {i > 0 && <ArrowRight />}
            <span title={n.data.name}>
              {n.id} · {n.data.wcet} ms
            </span>
          </React.Fragment>
        ))}
      </div>
      <p>
        <strong>{path.work} ms</strong> of CPU work along this path, including{" "}
        {path.downstream} ms downstream. One job per node. Actual waiting
        depends on overlap, scheduling and queues.
      </p>
      {path.work > a.data.deadline && (
        <p className="risk">
          <strong>Review the {a.data.deadline} ms deadline.</strong> If this
          work runs in sequence, it can exceed the budget.
        </p>
      )}
      <p>
        {a.data.name} waits for {b.data.name} to reply. A busy single worker
        must reach its receive loop first.
      </p>
      {startPair ? (
        <button onClick={startPair}>
          Test the send at 5 ms <ArrowRight />
        </button>
      ) : (
        <>
          <button onClick={() => repair(path.edges[0].id)}>
            Make {a.id} → {b.id} a pulse
          </button>
          <small>Only for notifications that need no reply.</small>
        </>
      )}
    </div>
  );
}

function Plot({ series, model, threshold, deadline, id }) {
  const [offset, move] = useState(0);
  const [cursor, inspect] = useState(null);
  const [width, zoom] = useState(32);
  const length = Math.max(...series.map((s) => s.row.count));
  const start = Math.min(Math.floor((length - 1) / width) * width, offset);
  const count = Math.min(width, length - start);
  const max = Math.max(
    1,
    Math.ceil(
      Math.max(model || 0, threshold, ...series.map((s) => s.row.peak)) * 1.1,
    ),
  );
  const W = 900,
    H = 220,
    x = (i) => (count <= 1 ? W / 2 : (W * i) / (count - 1)),
    y = (v) => H - (H * v) / max;
  const active = cursor === null ? null : Math.min(count - 1, cursor);
  const sampled = threshold !== deadline;
  return (
    <div className="screen">
      <div className="legend">
        <span className="rec-badge">
          <i />
          TRACE
        </span>
        {series.map((s) => (
          <span key={s.kind} style={{ color: tones[s.kind] }}>
            ● {s.title}
          </span>
        ))}
        {model != null && (
          <span style={{ color: "#7dd3fc" }}>┄ CPU peak {pretty(model)}</span>
        )}
        <span style={{ color: "#ff5e52" }}>
          ◆ {sampled ? "Above threshold" : "Logged miss"}
        </span>
      </div>
      <div className="plot">
        <svg
          width="100%"
          height="100%"
          viewBox="0 0 900 220"
          preserveAspectRatio="none"
          role="img"
          aria-label={
            "Response time in milliseconds for " +
            id +
            " jobs " +
            (start + 1) +
            " to " +
            (start + count)
          }
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <line
              key={i}
              x1={0}
              x2={W}
              y1={(H * i) / 4}
              y2={(H * i) / 4}
              stroke="#262925"
            />
          ))}
          {Array.from({ length: Math.ceil(count / 4) }, (_, i) => (
            <line
              key={i}
              x1={x(i * 4)}
              x2={x(i * 4)}
              y1={0}
              y2={H}
              stroke="#1c1e1b"
            />
          ))}
          {model != null && (
            <line
              x1="0"
              x2={W}
              y1={y(model)}
              y2={y(model)}
              stroke="#7dd3fc"
              strokeDasharray="6 5"
              strokeWidth={2}
            />
          )}
          <line
            x1="0"
            x2={W}
            y1={y(threshold)}
            y2={y(threshold)}
            stroke="#ffb84d"
            strokeDasharray="9 4"
            strokeWidth={1.6}
          />
          {series.map((s) => (
            <polyline
              key={s.kind}
              fill="none"
              stroke={tones[s.kind]}
              strokeWidth={2.5}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              points={s.values
                .slice(start, start + count)
                .map((v, i) => x(i) + "," + y(v / 1000))
                .join(" ")}
            />
          ))}
          {active !== null && (
            <line
              x1={x(active)}
              x2={x(active)}
              y1={0}
              y2={H}
              stroke="#cfdbea"
            />
          )}
        </svg>
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="tick" style={{ bottom: 25 * i + "%" }}>
            {+((max * i) / 4).toFixed(2)}
          </span>
        ))}
        <span
          className="limit"
          style={{ bottom: (threshold / max) * 100 + "%" }}
        >
          {threshold} ms
        </span>
        {series.map((s) =>
          s.values.slice(start, start + count).map((us, i) => {
            const late = sampled ? us > threshold * 1000 : s.flags[start + i];
            return (
              <i
                key={s.kind + i}
                className={late ? "late" : ""}
                style={{
                  left: (100 * x(i)) / W + "%",
                  bottom: (100 * us) / 1000 / max + "%",
                  background: late ? "#ff5e52" : tones[s.kind],
                }}
              />
            );
          }),
        )}
        <div
          className="hover"
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            inspect(
              Math.round(
                Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) *
                  (count - 1),
              ),
            );
          }}
          onPointerLeave={() => inspect(null)}
        />
      </div>
      <div className="scope-controls">
        <button
          aria-label="Previous jobs"
          disabled={!start}
          onClick={() => move(Math.max(0, start - width))}
        >
          <ChevronLeft />
        </button>
        <span>
          Jobs {start + 1}–{start + count} / {length}
        </span>
        <button
          aria-label="Next jobs"
          disabled={start + count >= length}
          onClick={() => move(start + count)}
        >
          <ChevronRight />
        </button>
        <button
          onClick={() => {
            zoom(width === 32 ? 96 : 32);
            move(0);
          }}
        >
          {width === 32 ? "96" : "32"} jobs
        </button>
        <span className="reading">
          {active === null
            ? "Hover to inspect a job"
            : "#" +
              (start + active + 1) +
              " · " +
              series
                .map(
                  (s) =>
                    s.title +
                    " " +
                    (s.values[start + active] != null
                      ? pretty(s.values[start + active] / 1000)
                      : "—"),
                )
                .join(" · ")}
        </span>
      </div>
    </div>
  );
}

function Trace({ g, id, series, kind, repair, choose }) {
  const d = g.nodes.find((n) => n.id === id).data;
  const [threshold, slide] = useState(d.deadline);
  const path = useMemo(() => sendPath(g, id), [g, id]);
  const sim = useMemo(() => simulate(g), [g]);
  const jobs = sim.jobs.filter((j) => j.id === id);
  const complete = jobs.filter((j) => j.finish != null);
  const model = complete.length
    ? Math.max(...complete.map((j) => j.finish - j.start))
    : null;
  const preview = threshold !== d.deadline;
  const high = Math.max(
    10,
    d.deadline,
    ...series.map((s) => Math.min(10000, Math.ceil(s.row.peak))),
  );
  return (
    <div className="scope-columns">
      <div>
        <div className="score">
          <div>
            <small>CPU model · {jobs.length} jobs</small>
            <b>
              {jobs.length
                ? jobs.filter((j) =>
                    preview
                      ? j.finish != null
                        ? j.finish > j.start + threshold
                        : j.start + threshold <= sim.end
                      : j.miss,
                  ).length +
                  (preview ? " above " + threshold + " ms" : " misses")
                : "Unavailable"}
            </b>
            <span>
              {model != null ? "Model peak " + pretty(model) : "No completed jobs"}
            </span>
          </div>
          {series.map((s) => (
            <div key={s.kind}>
              <small>
                {s.title} · {s.row.count} jobs
              </small>
              <b className={preview ? "whatif" : ""}>
                {preview
                  ? overThreshold(s.values, threshold) +
                    " / " +
                    s.row.count +
                    " above " +
                    threshold +
                    " ms"
                  : s.row.misses +
                    " logged " +
                    (s.row.misses === 1 ? "miss" : "misses")}
              </b>
              <span>
                {preview
                  ? "What if · " +
                    s.row.misses +
                    " logged at " +
                    d.deadline +
                    " ms"
                  : "Peak " + pretty(s.row.peak)}
              </span>
            </div>
          ))}
        </div>
        {series.length ? (
          <>
            <Plot {...{ series, model, threshold, id }} deadline={d.deadline} />
            <div className="threshold">
              <div className="heading">
                <div className="threshold-title">
                  <strong>
                    {preview ? "What if" : "Recorded deadline"} · {threshold} ms
                  </strong>
                  <span className={"threshold-badge" + (preview ? " whatif" : "")}>
                    {preview ? "Retrospective" : "Recorded"}
                  </span>
                </div>
                <button onClick={() => slide(d.deadline)}>
                  Reset to {d.deadline} ms
                </button>
              </div>
              <input
                aria-label="Explore deadline in milliseconds"
                type="range"
                min="1"
                max={high}
                step="1"
                value={threshold}
                onChange={(e) => slide(+e.target.value)}
              />
              <small>
                {preview
                  ? "Retrospective only. The exported deadline and recorded flags are unchanged."
                  : "Move the slider to explore other deadlines without editing the workflow."}
              </small>
            </div>
          </>
        ) : (
          <div className="no-run">
            <Activity size={34} />
            <h2>Awaiting a recording</h2>
            <p>
              Export this workflow, build with qcc and run on QNX. Import
              results.csv to plot each job.
            </p>
            <code>Build {fingerprint(g)}</code>
          </div>
        )}
        {series.length > 1 && (
          <p>
            Independent runs aligned by job number. Totals use each full
            recording.
          </p>
        )}
      </div>
      <div className="scope-side">
        {path?.edges.length ? (
          <Chain
            {...{ g, path, repair }}
            startPair={
              kind === "reference" && id === "n1" ? () => choose("send") : null
            }
          />
        ) : (
          <div className="chain">
            <b>
              {path
                ? "No outgoing blocking send"
                : "Resolve the send cycle on Canvas"}
            </b>
            <p>
              {path
                ? "This node does not wait for a reply. Measure it again to check the effect."
                : "A cycle can leave each participant waiting for another reply."}
            </p>
          </div>
        )}
        {kind !== "custom" &&
          id === "n1" &&
          series.map((s) => {
            const medians = phaseMedians(s.values);
            const maxMed = medians.length ? Math.max(...medians) : 0;
            const minMed = medians.length ? Math.min(...medians) : 0;
            return (
              medians.length > 0 && (
                <div className="phase" key={s.kind}>
                  <b>{s.title} · four-job rhythm</b>
                  <p>
                    Median response by position in each group of four jobs, in
                    ms.
                  </p>
                  <div>
                    {medians.map((ms, i) => (
                      <span
                        key={i}
                        className={
                          maxMed > minMed * 1.5 && ms === maxMed
                            ? "peak-phase"
                            : ""
                        }
                      >
                        <small>{i * 20} ms</small>
                        <strong>{ms.toFixed(2)}</strong>
                      </span>
                    ))}
                  </div>
                  <p>
                    Every 80 ms, the clock, sensor and detector are due
                    together. The CSV records completion times but cannot
                    isolate time spent waiting for replies.
                  </p>
                </div>
              )
            );
          })}
      </div>
    </div>
  );
}

export default function Scope({ g, logs, choose, upload, repair }) {
  const [focus, select] = useState(g.nodes[0].id);
  const id = g.nodes.some((n) => n.id === focus) ? focus : g.nodes[0].id;
  const hash = fingerprint(g);
  const kind =
    Object.keys(builds).find((key) => builds[key] === hash) || "custom";
  const paired = ["send", "pulse"].includes(kind);
  const series = (paired ? ["send", "pulse"] : [kind]).flatMap((k) => {
    const log =
      logs[builds[k] || hash] || (k === "reference" ? reference : null);
    if (!log) return [];
    const title =
      log === reference
        ? "QNX 8.0 · QEMU"
        : paired
          ? k === "send"
            ? "Send"
            : "Pulse"
          : "Imported run";
    return [
      {
        kind: k,
        title,
        row: log.rows[id],
        values: log.samples[id],
        flags: log.flags[id],
      },
    ];
  });
  return (
    <main className="page scope">
      <div className="page-inner">
        <div className="heading">
          <div>
            <small>
              03 / RESPONSE SCOPE ·{" "}
              {kind === "custom" ? "Current workflow" : "Wind station"}
            </small>
            <h2>
              Where does the <em>time</em> go?
            </h2>
          </div>
          <div className="presets">
            {Object.keys(names).map((k) => (
              <button key={k} aria-pressed={kind === k} onClick={() => choose(k)}>
                {names[k]}
              </button>
            ))}
          </div>
        </div>
        <div className="scope-bar">
          <select
            aria-label="Inspect node"
            value={id}
            onChange={(e) => select(e.target.value)}
          >
            {g.nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.id} · {n.data.name}
              </option>
            ))}
          </select>
          <span>
            Active build <code>{hash}</code>
          </span>
          <button onClick={upload}>
            <Upload />
            Import{" "}
            {paired
              ? (kind === "send" ? "send" : "pulse") + " CSV"
              : "results.csv"}
          </button>
        </div>
        {paired && (
          <p className="status-pair">
            {["send", "pulse"].map((k) => (
              <span key={k}>
                {names[k]} · {logs[builds[k]] ? "Loaded" : "Awaiting CSV"}
              </span>
            ))}{" "}
            Select a build above to export it or import its recording.
          </p>
        )}
        <Trace {...{ g, id, series, kind, repair, choose }} key={hash + id} />
        <p>
          CPU model peak uses completed jobs in the simulated window. QEMU timings
          are illustrative. Reload to restore bundled recordings. Keep your own
          CSV files.
        </p>
      </div>
    </main>
  );
}
