# Can a notification remove a deadline miss?

The recorded QNX 8.0 x86-64 QEMU reference used a 20 ms deadline. It logged zero misses. Its sample clock took more than 5 ms on 75 of 304 jobs. That is a retrospective observation. The two new configurations below require their own measurements.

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
