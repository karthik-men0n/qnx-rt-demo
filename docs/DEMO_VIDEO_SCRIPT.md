# SYNAPSE demo · 80 seconds

Record the [paired experiment](../synapse/EXPERIMENT.md) on the same guest first. Use measured values from the recordings. Show the correct denominator for each run. Keep “QNX 8.0 · QEMU software emulation” visible on guest and recording shots.

| Time | Show | Say |
| --- | --- | --- |
| 0–7 s | Scope, Send at 5 ms. Enlarge n1's model and logged miss counts. | “Can our highest-priority clock meet a five-millisecond deadline?” |
| 7–16 s | Hover across four consecutive jobs. Hold on the phase medians. | “SYNAPSE compares our CPU model with measurements from QNX.” |
| 16–28 s | Select n1 on Canvas. Trace n1 → n2 → n3. Play the simulated send and reply. | “The clock sends a message and waits. The sensor it calls can be waiting too.” |
| 28–38 s | Click Make n1 → n2 a pulse. Show the dashed edge and generated n1.c. | “This clock only needs to notify the sensor. A pulse removes the wait for a reply.” |
| 38–49 s | Show Export QNX, then the real qcc build for both configurations. | “Same workload. Same deadline. One connection changes.” |
| 49–64 s | Show uname and sh run-pair.sh on the QNX guest. Hold on both totals. | “We ran both builds on the same QNX guest.” |
| 64–77 s | Import the two CSVs, overlay both traces and show logged totals and sample counts. | Read the observed change in miss rate. If the result is mixed, state that. |
| 77–80 s | SYNAPSE and the repository URL. | Leave silent. |

## Measured values to read out

| n1, 5 ms deadline | Send | Pulse |
| --- | ---: | ---: |
| Logged misses | 76 / 304 | 0 / 304 |
| Peak response | 12.52 ms | 2.72 ms |

All 76 send-build misses fall at the 0 ms offset of each 80 ms cycle. Source: `synapse/measurements/qemu-x86_64-5ms-*.csv`.

## Recording the paired run on the guest (exe.dev VM)

Both builds are already on the guest in `/data/home/root/pair1`, but `run-pair.sh` refuses to overwrite earlier results. Copy them to a fresh directory without the old CSVs, then run:

```bash
ssh qnx-rt-demo.exe.xyz
cd ~/qnx
pgrep -f qemu-system || ./boot-qnx.sh    # wait ~60 s for "Startup complete"
python3 qnx_console.py output/console.sock "uname -a" \
  "rm -rf /data/home/root/pair2 && mkdir /data/home/root/pair2 && cd /data/home/root/pair1 && for v in send pulse; do mkdir ../pair2/\$v; cp \$v/n1 \$v/n2 \$v/n3 \$v/n4 \$v/run.sh ../pair2/\$v/; done; cp run-pair.sh ../pair2/" \
  "cd /data/home/root/pair2 && sh run-pair.sh 2>/dev/null"
```

`2>/dev/null` hides the two harmless shutdown messages that the send run prints while `run.sh` is stopping its nodes. A new recording will differ slightly from the bundled one, so read out the values it prints.

## If only the reference is available

Open on the 20 ms reference and drag the threshold to 5 ms. Say “The clock met every 20 millisecond deadline. But 75 of 304 responses took longer than five milliseconds.” Keep the hypothetical label in frame. Show the reference guest run if recorded. End with the proposed pulse experiment and avoid any claim of measured improvement.

## Reference recording only (exe.dev VM)

```bash
ssh qnx-rt-demo.exe.xyz
cd ~/qnx
pgrep -f qemu-system || ./boot-qnx.sh    # wait ~60 s for "Startup complete"
python3 qnx_console.py output/console.sock "uname -a" "cd /data/home/root/syn && sh run.sh | tail -8"
```

Confirm that the reference binaries are still in `/data/home/root/syn` on the guest. Mention on screen that this is QEMU in software emulation, so the timings are illustrative.

Recording tips: use OBS Studio for screen and voice, and no copyrighted music. Upload to YouTube as **Public**.
