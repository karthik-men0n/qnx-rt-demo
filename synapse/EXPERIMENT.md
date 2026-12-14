# Can a notification remove a deadline miss?

The recorded QNX 8.0 x86-64 QEMU reference used a 20 ms deadline. It logged zero misses. Its sample clock took more than 5 ms on 75 of 304 jobs. That is a retrospective observation, so we then ran the two 5 ms configurations below on QNX.

## Result (measured)

Both builds ran back to back with `sh run-pair.sh` on the same QNX 8.0.0 x86-64 guest (`QNX qnxdemo 8.0.0 2026/10/30-09:10:05EDT x86pc x86_64`; QEMU 8.2 TCG, 2 vCPU, no KVM). Each run covered the same ~6 s window. They were built with QNX SDP 8.0 `qcc -Vgcc_ntox86_64` on a Windows host using `node scripts/pair.mjs build`, and stored with `pair.mjs collect`, which validates the fingerprints, deadline flags and traffic.

| n1 · Sample clock, 5 ms deadline | Send (6ed71a91) | Pulse (c9fb29d0) |
| --- | ---: | ---: |
| Jobs | 304 | 304 |
| Logged misses | **76 (25%)** | **0** |
| Peak response | 12.52 ms | 2.72 ms |
| Median at offset 0 / 20 / 40 / 60 ms of each 80 ms cycle | 7.87 / 1.25 / 3.67 / 1.32 ms | 2.12 / 2.01 / 2.10 / 2.09 ms |

- **Misses with send:** all 76 fell at offset 0, the job that coincides with the n2 and n3 releases, and every one of those 76 jobs missed. None of the other 228 jobs did.
- **With the pulse,** the four-job rhythm disappears and n1 has no misses. n2, n3 and n4 logged no misses in either run.
- **Quiet-phase cost:** at the quiet offsets, the pulse build's median (about 2.1 ms) is higher than the send build's (about 1.3 ms). The CSV cannot say why. Concurrent execution on the second vCPU and VM scheduling are plausible causes. The pulse removes the long waits, not all overhead.
- **Data:** `measurements/qemu-x86_64-5ms-send.csv` and `measurements/qemu-x86_64-5ms-pulse.csv`. `npm run build` bundles them into Scope.
- **Shutdown errors:** the send run printed `MsgSendPulse: Bad file descriptor` and `MsgSend: No such process` to stderr while `run.sh` was stopping the nodes. All four nodes had already logged their full job counts. These come from a node messaging a peer that `run.sh` had already killed, not from a failure during measurement.
- **Repeat:** a second pair on the same guest gave send 78/306 misses and pulse 0/305. Its CSVs are not stored. The job counts differ slightly because the run window is set by `sleep`.
- **Caveat:** these are two pairs of runs on an emulated guest. It shows the effect of changing one edge under identical conditions. It is not a hard real-time guarantee, and other hardware may differ in magnitude.

## See the pattern offline

1. Open `dist/Synapse.html` and select **Scope → Reference · 20 ms**. This loads the wind station with its return edge already set to pulse. Save any custom workflow before switching presets.
2. Drag the slider to 5 ms. The red diamonds mark responses above the selected threshold. The counts cover the full recording. The chart pages through jobs in groups of 32 or 96.
3. The clock, sensor and detector run every 20, 40 and 80 ms. At offsets of 0, 20, 40 and 60 ms in an 80 ms cycle, median clock responses were 8.14, 1.48, 3.87 and 1.56 ms. This is consistent with coincident releases and synchronous waits. The log cannot separate IPC waits from VM scheduling or other delays.
4. On **Canvas**, select n1 to see its longest send path by CPU budget. A single job at each step totals 1 + 3 + 6 ms. The downstream portion is 9 ms. These sums are neither a bound on blocking nor a prediction of elapsed time. Jobs may overlap, queue or repeat. Priority inheritance can change scheduling but cannot make a single thread receive while it is already doing other work.
5. **Play** steps through the CPU simulator's segments and illustrates sends, replies and pulses after completed jobs. Animation speed has no timing meaning. A red frozen cycle illustrates a possible deadlock. Playback does not trace the target.

## Generate and run the controlled pair

Use the same isolated QNX 8.0 x86-64 QEMU guest, vCPU count, load and measurement window for both runs. Both use the feedback pulse n3 → n1. Only the n1 → n2 edge changes. The clock needs no returned data in this synthetic benchmark.

| Scope preset | n1 deadline | n1 → n2 | Fingerprint |
| --- | ---: | --- | --- |
| Reference | 20 ms | Send | fff47400 |
| Send | 5 ms | Send | 6ed71a91 |
| Pulse | 5 ms | Pulse | c9fb29d0 |

On the SDK host, start in `synapse/` with Node 22+ and QNX SDP 8.0 activated. On Windows use `qnxsdp-env.bat` from a command prompt. On Linux source `~/qnx800/qnxsdp-env.sh`.

    node scripts/pair.mjs build

This regenerates both source directories and compiles them separately. Use `node scripts/pair.mjs prepare` for source only. These commands do not require npm dependencies.

### Serial console or other transfer

Transfer `pair-qnx/run-pair.sh` and each of the two subdirectories `send/` and `pulse/` with their respective n1, n2, n3, n4 and run.sh files. Use a fresh guest directory. Preserve relative paths and LF endings. Run the following on QNX from that directory.

    sh run-pair.sh

The launcher prints the OS and per-run n1 totals. It refuses to overwrite previous results. Bring both CSVs back as `pair-qnx/send/results.csv` and `pair-qnx/pulse/results.csv`. On the host, run

    node scripts/pair.mjs collect pair-qnx/send/results.csv pair-qnx/pulse/results.csv

### Guest with working SSH

On a Bash host with SDP activated, SSH and SCP, the existing guest helper can run the whole sequence instead.

    TARGET_IP=your-guest-address node scripts/pair.mjs ssh

Set TARGET_USER and TARGET_PORT if needed. Archive any earlier results before rerunning.

## Compare and record

Collection validates the two fingerprints, samples, deadline flags and incoming traffic, and stores the files as `measurements/qemu-x86_64-5ms-send.csv` and `measurements/qemu-x86_64-5ms-pulse.csv`. Use `npm ci` once, then `npm run build` to include them in the offline HTML. Alternatively, select **Send · 5 ms** in Scope and import its CSV, then select **Pulse · 5 ms** and import the second. The traces align by job number. They are independent runs. Compare the fraction of missed jobs as well as totals and peaks. Do not assume the pulse run has zero misses.

For a short video, open on the actual send miss count, trace the path, change n1 → n2 to a pulse and show the matched rerun. Include the command prompt and QNX guest for provenance. If either run is missing, use the labelled 20 ms exploration and describe the pulse change as a hypothesis. Keep the QEMU caveat visible.
