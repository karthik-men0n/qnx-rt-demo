# Devpost submission

**Project name:** SYNAPSE
**Elevator pitch:** Design QNX 8.0 processes visually, catch deadlocks before code exists, then generate native C and prove it on QNX. One connection changed: 76 missed deadlines became 0.
**Category:** Developer Tooling & Host Tools
**Repository:** https://github.com/karthik-men0n/qnx-rt-demo
**Video:** https://youtu.be/G2jw2tgRezc
**Thumbnail:** `docs/brand/synapse-thumbnail.png`
**Built with:** qnx, qnx-sdp-8.0, c, qcc, qemu, javascript, react, react-flow, esbuild, node.js, n8n, trigger.dev, typescript

Everything below the line goes in "About the project".

---

## Inspiration

QNX systems are built from small processes that talk by synchronous message passing. `MsgSend` blocks until the receiver replies. That makes two kinds of bug hard to see in code review:

- **Deadlocks**, when blocking sends form a loop.
- **Missed deadlines**, when an urgent process waits on a slower one.

Both are design mistakes, yet they are usually found late, on the target. We wanted to catch them while the design is still a diagram.

## What it does

SYNAPSE is a browser-based studio for designing, generating and measuring QNX process graphs.

1. **Design:** draw processes with a period, execution time, deadline and priority. Connect them with blocking **sends** or non-blocking **pulses**.
2. **Detect:** SYNAPSE highlights blocking send cycles and refuses to export them. One click turns the feedback connection into a pulse, following the QNX send hierarchy.
3. **Simulate:** a rate-monotonic check and a fixed-priority preemptive simulator show the CPU-only schedule.
4. **Generate:** export one native C program per process, with a `Makefile` for `qcc` and a launcher.
5. **Measure:** the programs log every job on QNX. Import the CSV, and Scope overlays the real response times on the model.
6. **Report:** the QNX target can send its run summary to n8n. Runs with missed deadlines go to a Trigger.dev task that finds when the misses happen and recommends a fix.

## The result: 76 missed deadlines became 0

The simulator said every deadline would be met. QNX disagreed.

We ran two builds on the same QNX 8.0 guest, with the same workload and the same 5 ms deadline. They differ in one connection:

| | CPU simulation | QNX, blocking send | QNX, pulse |
|---|---:|---:|---:|
| Missed deadlines (of 304 measured jobs) | 0 | **76** | **0** |
| Peak response | 1 ms | 12.52 ms | 2.72 ms |

Every miss happened when the clock was released together with the processes it waits on. SYNAPSE showed the blocking path, and changing that connection to a pulse removed the misses.

*Measured under QEMU software emulation, so the timings are illustrative, not hardware performance.*

## How it uses QNX

- **Target:** QNX 8.0.0 x86-64 guest, built with `mkqnximage` and run in QEMU.
- **Toolchain:** QNX SDP 8.0 `qcc`. The example builds with no warnings for x86-64 and AArch64; only x86-64 has been run.
- **Message passing:** `name_attach`, `name_open`, `MsgSend`, `MsgReceive`, `MsgReply`, `MsgSendPulse`.
- **Real-time behaviour:** `SCHED_FIFO` priorities, and `timer_create` with `SIGEV_PULSE_INIT` for periodic pulses.
- **Where to look:** `synapse/src/runtime.h` (QNX runtime), `synapse/src/export.js` (generator), `synapse/example-qnx/` (generated project) and `synapse/measurements/` (recorded runs).
- **In the video:** [the QNX run starts at 1:07](https://youtu.be/G2jw2tgRezc?t=67).

## How we built it

- **Studio:** React and React Flow, bundled with esbuild into a single offline HTML file. 17 automated tests cover the studio.
- **Generated runtime:** C11. Each process has one `MsgReceive` loop that handles timer ticks, sends and pulses.
- **Cloud reporting:** `report.sh` on QNX posts over verified HTTPS to an n8n workflow, which hands runs with missed deadlines to a Trigger.dev task. Reporting runs after the measurement, outside the real-time processes.

## Challenges we ran into

- **The QNX shell broke our launcher.** `/bin/sh` on QNX is pdksh, which already defines `stop` as an alias, so our `stop()` function was a syntax error. We renamed it and added a regression test.
- **The emulated guest had no working SSH.** We moved files in with `curl` and drove QNX from the serial console.
- **The QNX image had no CA certificates.** Instead of turning off TLS checks, `report.sh` accepts a certificate bundle, and a test rejects any use of `--insecure`.

## Accomplishments that we're proud of

- The generated code runs on QNX 8.0, not only in a simulator.
- A controlled experiment traced the missed deadlines to one connection, and changing it fixed them.
- The full loop works: design, generate, run on QNX, measure, diagnose and repair.

## What we learned

- **Blocking messages link timing across priorities.** A high-priority process can inherit the delay of everything it waits on.
- **A CPU-only schedule is not enough.** Passing the model did not mean passing on QNX.
- **Generated scripts must be tested on the target's own shell.**

## What's next

- Model message blocking and priority inheritance in the simulator.
- Run on Raspberry Pi 5 hardware for real timing results.
- Support multi-threaded servers and resource managers.
- Send alerts, for example to Slack, when a run misses deadlines.
