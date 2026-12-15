# SYNAPSE — a visual development studio for QNX 8.0

> Entry for the [QNX Global Hackathon](https://qnx.devpost.com/) · **Category:** Developer Tooling & Host Tools
> **Demo video (<3 min, public YouTube):** [youtu.be/G2jw2tgRezc](https://youtu.be/G2jw2tgRezc) · 2:20, [QNX run starts at 1:07](https://youtu.be/G2jw2tgRezc?t=67)

**Design visually. Detect problems. Generate native QNX code.**

QNX applications are built from processes that talk through synchronous message passing (`MsgSend` / `MsgReceive` / `MsgReply`) and run at fixed real-time priorities. Two mistakes are easy to make and hard to find after deployment:

- **Send cycles.** A sender blocks until its message is replied to. If A sends to B, B to C and C back to A, the three processes can deadlock. QNX's design rule, the *send hierarchy*, forbids this.
- **Timing conflicts.** Too much CPU work at high priorities makes lower-priority tasks miss their deadlines.

SYNAPSE is a browser-based studio for designing QNX process graphs. You draw the graph, and SYNAPSE checks it against those rules before any code exists. It also simulates the schedule and generates a QNX 8.0 C project that builds with `qcc` and runs on the target. That generated project logs per-job timings, and you import them back into the studio to compare the model with the real run.

**Try the timing experiment.** Open the offline studio, choose **Scope → Reference · 20 ms** and slide the threshold to 5 ms. Then choose **Send · 5 ms** to overlay [the paired QNX experiment](synapse/EXPERIMENT.md). On the same QNX 8.0 guest, at the same 5 ms deadline, a blocking send from the clock gave **76 of 304 misses**. Changing only that one edge to a pulse gave **0 of 304**.

## What it does

| Feature | Detail |
| --- | --- |
| Visual workflow editor | React Flow graph of periodic nodes (period, WCET, deadline, priority). Each edge is either a blocking **send** or a non-blocking **pulse**. |
| Send-cycle detection | Finds blocking send cycles and highlights the cycle. Export is blocked until the cycle is broken. A one-click fix, **Use a pulse instead**, applies QNX's send-hierarchy rule. |
| Schedulability analysis | Rate-monotonic utilisation against the Liu & Layland bound, plus priority-order review points. |
| Scheduling simulator | Fixed-priority preemptive simulation over one hyperperiod, shown as a Gantt timeline with simulated deadline misses. |
| QNX code generator | One C process per node plus a shared `runtime.h`, a `Makefile` for `qcc` and a `run.sh` launcher. Exported as a ZIP. |
| Model vs. measurement | Imports the `results.csv` from a QNX run, checks it against the workflow's fingerprint, and compares measured and modelled response times. |
| Target → cloud reporting | The QNX target posts its own run summary with the generated `report.sh` (`curl`, verified TLS) to an **n8n** workflow. n8n keeps the run history and hands deadline-miss runs to a **Trigger.dev** task that diagnoses the cause off the real-time target. See [synapse/integrations](synapse/integrations/README.md). |

Open [`synapse/dist/Synapse.html`](synapse/dist/Synapse.html) in a desktop browser. No server, account or hardware is needed for the editor. See [synapse/README.md](synapse/README.md) for the walkthrough and the model's limits.

## How it uses QNX

The generated code compiles only for QNX (`#error` unless `__QNXNTO__`). Each node is a separate QNX process that uses:

| QNX feature | Where |
| --- | --- |
| Named channels: `name_attach`, `name_open` | [synapse/src/runtime.h](synapse/src/runtime.h) |
| Synchronous messages: `MsgSend`, `MsgReceive`, `MsgReply`, `MsgError` | [synapse/src/runtime.h](synapse/src/runtime.h) |
| Pulses: `MsgSendPulse`, `_PULSE_CODE_DISCONNECT` handling | [synapse/src/runtime.h](synapse/src/runtime.h) |
| Timer → pulse delivery: `SIGEV_PULSE_INIT`, `timer_create`, absolute `timer_settime` | [synapse/src/runtime.h](synapse/src/runtime.h) |
| `SCHED_FIFO` priorities per process | [synapse/src/runtime.h](synapse/src/runtime.h) |
| Per-thread CPU clock for synthetic WCET: `CLOCK_THREAD_CPUTIME_ID` | [synapse/src/runtime.h](synapse/src/runtime.h) |
| Generator that emits the above per node | [synapse/src/export.js](synapse/src/export.js) |
| `qcc` build of the generated project | [synapse/example-qnx/Makefile](synapse/example-qnx/Makefile) |

### Verified on QNX 8.0

The bundled example in [`synapse/example-qnx/`](synapse/example-qnx/) is what the studio exports for its demo workflow, a four-process wind station.

- **Build:** compiled with QNX SDP 8.0 `qcc` for `gcc_ntox86_64` and `gcc_ntoaarch64le` under `-Wall -Wextra`, with zero warnings.
- **Run:** executed on a QNX 8.0.0 x86-64 guest (`uname`: `QNX qnxdemo 8.0.0 … x86pc x86_64`) under QEMU in software emulation. The run produced 570 job samples with 0 deadline misses, and every logged send was acknowledged.
- **Data:** the raw results are in [synapse/measurements/qemu-x86_64-results.csv](synapse/measurements/qemu-x86_64-results.csv). [synapse/README.md](synapse/README.md#qnx-proof-run) gives the per-node numbers and explains what the counters do and do not prove.
- **Model vs. measurement:** the highest-priority node measured up to 13.6 ms against a 1 ms CPU-only model, and can wait on synchronous sends. These measurements alone cannot tell us how much time was spent waiting.
- **Paired 5 ms experiment:** two more generated builds ran on the same guest, identical except for the n1 → n2 edge. With a send, the clock missed 76/304 jobs (all at the 80 ms coincident release, peak 12.52 ms). With a pulse it missed 0/304 (peak 2.72 ms). The data is in [synapse/measurements/](synapse/measurements/), and [synapse/EXPERIMENT.md](synapse/EXPERIMENT.md) has the details and caveats.
- **Timing caveat:** the emulated guest had no KVM. Treat its timings as illustrative, not hard real-time results.
- **Not run on hardware:** the aarch64 build was not run on a Raspberry Pi 5.

## Build environment

| | |
| --- | --- |
| **QNX version** | QNX SDP 8.0 (QNX Everywhere, non-commercial licence) |
| **Toolchain** | `qcc` (GCC-based), variants `gcc_ntox86_64` and `gcc_ntoaarch64le` |
| **Target (verified)** | QNX 8.0 x86-64 QEMU image from `mkqnximage` |
| **Target (build only)** | aarch64le, for example a Raspberry Pi 5 |
| **Studio** | Node 22+ to rebuild or test. The built `Synapse.html` needs only a browser. |
| **Host** | Windows 10/11, Linux (Ubuntu 22.04/24.04) or WSL2 |

### 1. Install QNX SDP 8.0 (once)

1. Get a free licence at **QNX Everywhere**: <https://qnx.software/en/developers/get-started/qnx-everywhere>
2. Install **QNX Software Center**, sign in, and install **QNX SDP 8.0**. The default location is `~/qnx800`, or `%USERPROFILE%\qnx800` on Windows.

### 2. Use the studio

```bash
cd synapse
npm ci
npm test          # 17 host tests: cycle detection, analysis, simulator, generator
npm run build     # rebuilds dist/Synapse.html
npm run demo      # regenerates example-qnx/ from the demo workflow
```

Or just open `synapse/dist/Synapse.html`.

### 3. Build an exported project with qcc

Linux / WSL2:

```bash
source ~/qnx800/qnxsdp-env.sh
cd synapse/example-qnx        # or an unpacked export ZIP
make                           # x86_64
make clean                     # remove the x86_64 executables first
make VARIANT=gcc_ntoaarch64le  # aarch64
```

Windows (`cmd`): run `%USERPROFILE%\qnx800\qnxsdp-env.bat`, then `make` in the same folder. The SDP ships `make.exe`.

### 4. Get a QNX target and run

QEMU on Linux, with no hardware needed: run `./scripts/qemu-image.sh`, a `mkqnximage` wrapper. Copy the `nN` binaries and `run.sh` to one directory on the target, then:

```sh
sh run.sh      # runs ~9 s, writes results.csv
```

Import `results.csv` in the studio's **Schedule** tab. `synapse/scripts/verify-guest.sh` automates the build, copy, run and fetch steps for a guest with working SSH.

## Also in this repo: `rt-demo`

[`src/main.c`](src/main.c) is a standalone periodic real-time loop that measures timer jitter and prints a histogram. It uses `ChannelCreate`, `MsgReceivePulse`, `ClockCycles`, `SYSPAGE_ENTRY(qtime)`, `ClockPeriod` and `SCHED_FIFO`. It was the starting point for SYNAPSE's runtime. Build it with `make` or `scripts\build.ps1` (Windows), then run `rt-demo -p <period_us> -n <cycles> -r <priority>` on the target. It also ran on the same QNX 8.0 guest.

## Project layout

```
synapse/src/            studio: model.js (analysis, simulator), export.js (generator), app.jsx (UI), runtime.h (QNX runtime)
synapse/dist/           single-file built studio (Synapse.html)
synapse/example-qnx/    generated QNX project for the demo workflow
synapse/measurements/   results from the QNX 8.0 guest run
synapse/test/           host tests
synapse/integrations/   n8n workflow source and Trigger.dev task for target → cloud run reports
src/main.c, Makefile    rt-demo jitter benchmark
scripts/                rt-demo build, QEMU image and deploy helpers
docs/                   Devpost submission material
```

## License

MIT — see [LICENSE](LICENSE). Studio dependency licences are in [synapse/THIRD_PARTY.txt](synapse/THIRD_PARTY.txt).
