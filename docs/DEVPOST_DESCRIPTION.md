# Devpost description

**Project name:** SYNAPSE
**Tagline:** Design visually. Detect problems. Generate native QNX code.
**Category:** Developer Tooling & Host Tools
**Repository:** https://github.com/karthik-men0n/qnx-rt-demo
**Video:** _TODO: public YouTube link (<3 min)_

---

## Inspiration
QNX systems are built from small processes that talk through synchronous message passing. A sender blocks until the receiver replies, and every process runs at a fixed real-time priority. That model is why QNX is predictable, and it also creates two classes of bugs that are hard to see in code review:

- **Send cycles that deadlock.** QNX's own guidance is the *send hierarchy*: messages flow one way, and notifications flow back as pulses.
- **Priority and timing designs that miss deadlines** under load.

Both bugs are architectural, but today they are usually found on the target, late. We wanted a tool that catches them while the design is still a diagram.

## What it does
SYNAPSE is a browser-based studio for designing QNX process graphs.

1. **Draw the system.** Nodes are periodic processes with a period, worst-case execution time, deadline and priority. Each edge is a blocking **send** or a non-blocking **pulse**.
2. **Catch deadlocks before code exists.** SYNAPSE finds blocking send cycles, highlights the exact loop and blocks export. One click, **Use a pulse instead**, turns the feedback edge into a pulse, applying the send-hierarchy rule.
3. **Check timing.** It runs rate-monotonic utilisation analysis against the Liu & Layland bound and flags priority-ordering review points. A fixed-priority preemptive simulator draws one hyperperiod as a Gantt timeline, so you can watch a deadline miss happen and fix it.
4. **Generate native QNX code.** **Export QNX** produces a ZIP with one C program per node, a shared QNX runtime, a `Makefile` for `qcc` and a launcher script.
5. **Close the loop with real measurements.** The generated programs log the response time of every job on the target. You import that CSV back into SYNAPSE and compare the model against what QNX actually did. Scope plots each response, lets you explore other deadlines and overlays the two matched configurations when both recordings are available.
6. **Report from the target to the cloud.** The generated `report.sh` lets the QNX target send its own run summary over verified HTTPS to an **n8n** workflow. n8n stores every run in a data table and hands runs with deadline misses to a **Trigger.dev** task. That task finds which release offsets miss and which nodes are released at the same moment, traces the blocking send path and recommends a fix. For our send build it replied: *"Sample clock misses at 0 and 80 ms of every 160 ms cycle, when n2 and n3 also release. It blocks on n2 → n3 … make n1 → n2 a pulse."* The real-time work stays on QNX. Reporting and analysis happen off the target, so they can never delay a deadline.

## How we built it
- **Studio:** React, React Flow, JSZip and Prism, bundled with esbuild into a single offline HTML file. The analysis, simulator and generator are plain JavaScript modules covered by 17 Node tests.
- **Generated runtime (QNX 8.0, C11):** each node is its own process. It publishes a named channel with `name_attach`, finds its peers with `name_open` and sets its own `SCHED_FIFO` priority. A `timer_create` timer delivers periodic pulses (`SIGEV_PULSE_INIT`, absolute `timer_settime` from a shared epoch). A single `MsgReceive` loop handles timer ticks, synchronous sends (answered with `MsgReply`), pulses and disconnects. Synthetic CPU work is timed with `CLOCK_THREAD_CPUTIME_ID`.
- **Target → cloud:** `report.sh` (awk + curl on QNX) → n8n Cloud workflow (webhook, Code, data table, HTTP) → Trigger.dev v4 task `synapse-deadline-miss` deployed to Production with retries. The n8n workflow source and the task live in `synapse/integrations/`, and the task's analysis is unit-tested against the recorded QNX CSVs.
- **Toolchain and target:** QNX SDP 8.0 `qcc` (`gcc_ntox86_64`, `gcc_ntoaarch64le`) and a QNX 8.0 x86-64 image built with `mkqnximage`, running under QEMU.

## How it uses QNX (for reviewers)
- `synapse/src/runtime.h`: all QNX calls (`name_attach`, `name_open`, `MsgSend`, `MsgReceive`, `MsgReply`, `MsgSendPulse`, `SIGEV_PULSE_INIT`, `timer_create`, `SCHED_FIFO`). It refuses to compile without `__QNXNTO__`.
- `synapse/src/export.js`: the generator that emits one QNX process per node, plus the `Makefile` and `run.sh`.
- `synapse/example-qnx/`: the exported demo project, built with `qcc` for x86_64 and aarch64 with zero warnings.
- `synapse/measurements/qemu-x86_64-results.csv`: 570 job samples from a run on QNX 8.0.0 (`uname -a`: `QNX qnxdemo 8.0.0 … x86pc x86_64`).
- **Video:** _TODO mm:ss_ shows `uname -a` on the QNX guest and the generated processes running.

## Challenges we ran into
- **The launcher failed on QNX.** QNX's `/bin/sh` is pdksh, which predefines `stop` as an alias for `kill -STOP`. So the generated `stop() { … }` function broke with a syntax error. We renamed it in the generator and added a regression test that rejects pdksh alias names.
- **No SSH into the emulated guest.** The guest's `sshd` crashed at boot under software emulation, and the cloud VM had no KVM. We fetched binaries into the guest with `curl` over QEMU user networking and drove it from the serial console.
- **TLS from a minimal target.** The QNX QEMU image has `curl` but no CA certificate store. Rather than turning verification off, `report.sh` takes a CA bundle with `SYNAPSE_CACERT`, and a test fails the build if `--insecure` ever appears.
- **Being honest about the measurements.** The generated counters prove that every logged send was acknowledged, because `MsgSend` returns only after `MsgReply`. They cannot prove every pulse arrived, since a pulse is fire-and-forget and the counters are sampled at job boundaries. We document that limit instead of over-claiming.

## Accomplishments that we're proud of
- **The generated code runs on real QNX 8.0.** It builds with zero warnings on two architectures. The guest run produced 570 job samples across 4 processes, with 0 deadline misses and the expected 8:4:2:1 job ratio.
- **The model-vs-measurement view earned its place on its first run.** The highest-priority node's measured response reached 13.6 ms against a 1 ms CPU-only model. In Scope, 75 of the 304 clock responses exceed a hypothetical 5 ms threshold. The recorded deadline was 20 ms. We tested the hypothesis that the sends cause this. We generated two 5 ms builds, identical except for the clock's first edge, and ran them back to back on the same QNX guest. With a blocking `MsgSend`, the clock missed **76 of 304** deadlines, every one at the 80 ms point where its receivers are due too. With a `MsgSendPulse` it missed **0 of 304**, and its peak fell from 12.52 ms to 2.72 ms. One edge changed, and the misses disappeared.
- **The deadlock check is QNX-specific.** It is built on the send-hierarchy rule, not a generic graph lint.

## What we learned
- **Synchronous message passing couples timing across priorities.** A high-priority sender inherits the latency of whoever it sends to. The schedule cannot be analysed per process.
- **Emulated targets are fine for verifying function, not for timing claims.** Every number from QEMU in software emulation needs that caveat.
- **Target shells differ.** The generated scripts have to be tested on the target's own shell, not just a desktop one.

## What's next
- **Model IPC blocking in the simulator,** including priority inheritance, so the model predicts send-blocking chains.
- **Per-sequence pulse logging,** to prove delivery.
- **Multi-threaded servers and resource-manager node types.**
- **Run on Raspberry Pi 5 hardware** (the aarch64 build is ready).
- **Live metrics streaming** from the target into the studio, and alerts (for example Slack) from the n8n workflow when a deadline-miss run arrives.

## Built with
qnx, qnx-sdp-8.0, c, qcc, qemu, javascript, react, react-flow, esbuild, node.js, n8n, trigger.dev, typescript
