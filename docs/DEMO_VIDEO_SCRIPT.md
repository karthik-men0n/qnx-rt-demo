# SYNAPSE demo video plan (keep under 3:00)

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:15 | Title card: SYNAPSE, the tagline and the category | "A visual studio that catches QNX design bugs before you write code, then generates the code." |
| 0:15–0:35 | `Synapse.html` with the wind-station example and the send cycle highlighted in red | "MsgSend blocks until reply. This loop of three sends can deadlock, which breaks QNX's send-hierarchy rule. Export is blocked." |
| 0:35–0:50 | Click **Use a pulse instead**. The warning clears. | "The feedback only needs a notification, so it becomes a pulse, which never waits." |
| 0:50–1:15 | **Schedule** tab. Set the event-log deadline to 12 ms to show the miss, then restore it. | "Rate-monotonic analysis and a preemptive simulator show deadline misses before deployment." |
| 1:15–1:30 | **Code** tab, then **Export QNX** | "One QNX process per node: named channels, MsgSend/MsgReply, pulse timers, SCHED_FIFO." |
| 1:30–1:50 | Windows terminal: `qnxsdp-env.bat`, then `make` builds the 4 nodes | "Built with QNX SDP 8.0 qcc, with no warnings." |
| 1:50–2:25 | QNX serial console: `uname -a`, then `sh run.sh`, then the `results.csv` tail | "Running on QNX 8.0. Four processes talking through message passing, zero deadline misses." |
| 2:25–2:50 | Import `results.csv` in **Schedule** and point at n1: model 1 ms, measured 13.6 ms | "The model says 1 ms. QNX says up to 13.6, because the top-priority sender waits on its receivers. That is what this tool exists to show." |
| 2:50–3:00 | Repo URL and what's next | Close |

## Recording the QNX part (exe.dev VM)

```bash
ssh qnx-rt-demo.exe.xyz
cd ~/qnx
pgrep -f qemu-system || ./boot-qnx.sh    # wait ~60 s for "Startup complete"
python3 qnx_console.py output/console.sock "uname -a" "cd /data/home/root/syn && sh run.sh | tail -8"
```

The binaries are already in `/data/home/root/syn` on the guest. Mention on screen that this is QEMU in software emulation, so the timings are illustrative.

Recording tips: use OBS Studio for screen and voice, and no copyrighted music. Upload to YouTube as **Public**.
