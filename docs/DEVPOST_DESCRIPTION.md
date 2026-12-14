# Devpost description (draft)

## Inspiration
_TODO: the real problem, who has it, and why deterministic timing matters for it._

## What it does
_TODO: features, as a user would see them._

## How we built it
- Runs on **QNX 8.0** (QNX Everywhere), target: _QEMU x86_64 / Raspberry Pi 5_
- Toolchain: `qcc` from QNX SDP 8.0 (`gcc_ntox86_64` / `gcc_ntoaarch64le`)
- _TODO: architecture — processes, resource managers, message passing, priorities_

## How it uses QNX (for reviewers)
- `src/main.c` — timer pulses via `SIGEV_PULSE_INIT` + `timer_create`, received with `MsgReceivePulse` on a QNX channel
- `src/main.c` — `ClockCycles()` + `SYSPAGE_ENTRY(qtime)` to measure jitter; `SCHED_FIFO` priority
- `Makefile`, `scripts/build.ps1` — QNX `qcc` build; `scripts/qemu-image.sh` — `mkqnximage` target
- Demo video at _mm:ss_ shows it running on QNX (`uname -a`, live output)

## Challenges we ran into
_TODO_

## Accomplishments that we're proud of
_TODO: include measured numbers, e.g. worst-case jitter._

## What we learned
_TODO_

## What's next
_TODO_

## Built with
qnx, c, qemu, _…_
