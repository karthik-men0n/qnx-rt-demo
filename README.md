# rt-demo — QNX 8.0 real-time starter

> Entry for the [QNX Global Hackathon](https://qnx.devpost.com/).
> **Category:** _TODO: pick one — Robotics & Medical · Automotive & Mobility · Low-level Software · Developer Tooling & Host Tools · Open-Source Contribution & Ports_
> **Demo video (<3 min, public YouTube):** _TODO: link_

_TODO: one paragraph on what the project does and the real problem it solves._

## How it uses QNX

| QNX feature | Where |
| --- | --- |
| Message passing: `ChannelCreate`, `ConnectAttach`, `MsgReceivePulse` | [src/main.c](src/main.c) |
| Timer → pulse delivery: `SIGEV_PULSE_INIT`, `timer_create` | [src/main.c](src/main.c) |
| Cycle-accurate timing: `ClockCycles`, `SYSPAGE_ENTRY(qtime)` | [src/main.c](src/main.c) |
| Tick resolution: `ClockPeriod` | [src/main.c](src/main.c) |
| `SCHED_FIFO` real-time priority | [src/main.c](src/main.c) |
| QNX toolchain (`qcc -Vgcc_ntox86_64` / `-Vgcc_ntoaarch64le`) | [Makefile](Makefile), [scripts/build.ps1](scripts/build.ps1) |
| QNX QEMU system image (`mkqnximage`) | [scripts/qemu-image.sh](scripts/qemu-image.sh) |

The code does not compile on anything but QNX (`#error` unless `__QNXNTO__`).

## Build environment

| | |
| --- | --- |
| **QNX version** | QNX SDP 8.0 (QNX Everywhere, non-commercial licence) |
| **Toolchain** | `qcc` (GCC-based), variants `gcc_ntox86_64` and `gcc_ntoaarch64le` |
| **Targets** | QEMU x86_64 (`mkqnximage`) · Raspberry Pi 5 (aarch64le) |
| **Host** | Windows 10/11, Linux (Ubuntu 22.04/24.04) or WSL2 |

### 1. Install QNX SDP 8.0 (once)

1. Get a free licence at **QNX Everywhere**: <https://qnx.software/en/developers/get-started/qnx-everywhere>
2. Install **QNX Software Center**, sign in, and install **QNX SDP 8.0** (default location `~/qnx800`, on Windows `%USERPROFILE%\qnx800`).
3. Follow the [QNX SDP 8.0 Quick Start Guide](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.qnxsdp.quickstart/topic/about.html) to get a target running.

### 2. Build

Linux / WSL2:

```bash
source ~/qnx800/qnxsdp-env.sh
make                 # x86_64 → build/x86_64/rt-demo
make ARCH=aarch64    # Raspberry Pi 5 → build/aarch64/rt-demo
```

Windows (PowerShell):

```powershell
.\scripts\build.ps1                 # x86_64
.\scripts\build.ps1 -Arch aarch64   # Raspberry Pi 5
```

### 3. Get a target

**QEMU (no hardware):** on Linux or WSL2 with `qemu-system-x86_64` installed:

```bash
./scripts/qemu-image.sh
```

**Raspberry Pi 5:** flash the QNX 8.0 Raspberry Pi 5 image from QNX Software Center (see the Quick Start Guide) and note its IP address.

### 4. Deploy and run

```bash
TARGET_IP=<target-ip> ./scripts/deploy.sh                    # x86_64 / QEMU
TARGET_IP=<target-ip> ARCH=aarch64 ./scripts/deploy.sh -p 500  # Pi 5, 2 kHz
```

Options: `-p period_us` (default 1000), `-n cycles` (default 5000), `-r priority` (default 50).

Example output shape:

```
system tick: 1000000 ns
period: 1000 us, cycles: 5000, priority: 50, cycles/sec: ...
jitter vs. ideal period (5000 samples)
  min -x.xx us   max +x.xx us   mean |dev| x.xx us
  <1 us : ...
```

## Project layout

```
src/main.c             QNX real-time loop (replace do_work() with your job)
Makefile               qcc build for x86_64 / aarch64
scripts/build.ps1      Windows build wrapper
scripts/qemu-image.sh  build + boot QEMU target with mkqnximage
scripts/deploy.sh      scp to target and run
docs/                  Devpost submission material
```

## License

MIT — see [LICENSE](LICENSE).
