# QNX Global Hackathon — submission checklist

**Deadline: Dec 15, 2026, 2:00 pm EST.** Rules: <https://qnx.devpost.com/rules>

## Repository
- [x] Public repo on GitHub: https://github.com/karthik-men0n/qnx-rt-demo
- [x] Open-source `LICENSE` at the repo root (MIT, detected by GitHub)
- [x] All source, assets, build and run instructions to reproduce the project (root `README.md`, `synapse/README.md`)
- [x] Proves it **builds for and runs on QNX 8.0**: QNX APIs in `synapse/src/runtime.h`, a `qcc` Makefile, and measured output in `synapse/measurements/`
- [x] README states the **QNX version** (SDP 8.0), the **target** (x86-64 QEMU image from `mkqnximage`; aarch64 build only) and the **toolchain** (`qcc`)
- [ ] README video link filled in

## Devpost form
- [x] Text description drafted: [DEVPOST_DESCRIPTION.md](DEVPOST_DESCRIPTION.md)
- [x] Description names the files and output that show the QNX connection
- [ ] Category selected: **Developer Tooling & Host Tools** (only this one)
- [x] Demo video URL (public YouTube, **under 3 minutes**), plus the `mm:ss` timestamp in the description: https://youtu.be/G2jw2tgRezc, QNX run at 1:07
- [ ] Optional bonus: codelab or tutorial URL for *Best Codelab / Tutorial*

## Demo video ([DEMO_VIDEO_SCRIPT.md](DEMO_VIDEO_SCRIPT.md))
- [x] Shows the generated code running on QNX: `uname -a` on the guest, then `sh run.sh`
- [x] Paired 5 ms runs recorded on the guest: send 76/304 misses, pulse 0/304 (`synapse/measurements/`)
- [ ] Label the 20 ms reference slider as hypothetical, and keep "QEMU software emulation" visible on the measured 5 ms results
- [x] Under 3:00 (2:20)
- [ ] No third-party trademarks or copyrighted music without permission
- [x] Uploaded to YouTube as **Public**

## Judging criteria to address
- **Technological implementation:** generated multi-process QNX code with real message passing, verified on QNX 8.0
- **Design:** a complete loop of design, analyse, simulate, generate, run and compare
- **Potential impact:** catches send-hierarchy deadlocks and timing conflicts before they reach a target
- **Innovation:** a QNX-specific deadlock rule, plus a model-vs-measurement comparison that revealed a repeating latency pattern in the first run
