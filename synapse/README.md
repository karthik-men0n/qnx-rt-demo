# SYNAPSE · QNX 8.0 workflow studio

A standalone browser editor and source generator for exploring periodic workloads and message passing. Place this directory beside `src/` in [qnx-rt-demo](https://github.com/karthik-men0n/qnx-rt-demo) or use it on its own. It makes no changes to the starter. No web server, credentials or hardware are needed for the editor.

## Explore the 5 ms experiment

Open **Scope → Reference · 20 ms** and move the slider to 5 ms. Of the 304 clock jobs, 75 responses exceeded that threshold. The original run logged zero misses at its configured 20 ms deadline. **Send · 5 ms** and **Pulse · 5 ms** select separate exportable builds. Both were run on the same QNX 8.0 guest and their recordings are bundled. With a blocking send from n1 to n2, the clock missed 76 of 304 deadlines (peak 12.52 ms). Changing only that edge to a pulse gave 0 of 304 (peak 2.72 ms). See [the paired experiment](EXPERIMENT.md) for details and caveats. **Play** on Canvas illustrates message passing using simulated CPU completions.

## Try the demonstration

1. Open **dist/Synapse.html** in a desktop browser. The **Example** button restores the wind station if you have changed the graph.
2. Follow the three highlighted sends. Each participant can block before it services another request. Export is disabled while any synchronous cycle remains.
3. The sample clock only needs a notification from the gust detector. Choose **Use a pulse instead**. The return path now carries no reply. For a request that needs a result, redesign the protocol instead of using this shortcut.
4. Open **Schedule**. In the CPU-only model the example releases 15 jobs in 160 ms at 25% utilisation. Four worst modelled response times are 1, 4, 10 and 18 ms. Set the event log deadline to 12 ms to see a simulated miss, then restore 160 ms.
5. Open **Code**, review the generated files and choose **Export QNX**. The bundled `example-qnx/` directory is the same corrected example. Every node has a C entry point. Common QNX calls live in `runtime.h`.
6. Build and run in a guest using the instructions below. Import the resulting **results.csv** in **Schedule**. Inspect the number of received messages and pulses and compare measured responses with the CPU model. A reference run from a QNX 8.0 guest is in `measurements/`.

Drag nodes to move them. Connect two handles to add a send. Click a connection to change its mode or remove it. The toolbar saves and loads workflow JSON. The browser also attempts to remember the last valid graph locally. Use the JSON export for reliable storage.

## Target → cloud reporting

Each export includes `report.sh`. On the QNX target it posts the run summary as JSON to a webhook, using verified TLS. [integrations/](integrations/README.md) has the n8n workflow, which keeps run history and escalates deadline misses, and the Trigger.dev task, which diagnoses misses off the target. The whole chain was verified from the QNX 8.0 guest.

## Host build and tests

Node 22+ and npm. From this directory run

    npm ci
    npm run build
    npm run demo
    npm test

The example-generation script overwrites generated sources in example-qnx. Use another directory for your own edits.

## QNX proof run

**Verification status** · The bundled `example-qnx/` project was built with QNX SDP 8.0 `qcc` on a Windows host for `gcc_ntox86_64` and `gcc_ntoaarch64le` with `-Wall -Wextra` and produced zero warnings. The x86-64 binaries ran on a QNX 8.0.0 x86-64 guest (`mkqnximage` image, QEMU 8.2 TCG, 2 vCPU, no KVM) with `sh run.sh`. The image's sshd crashed at boot under TCG, so `verify-guest.sh` could not be used. Instead the guest fetched the binaries with `curl` over QEMU user networking, and the commands were typed on the serial console. The run exited 0 with 570 samples, saved in [measurements/qemu-x86_64-results.csv](measurements/qemu-x86_64-results.csv).

| Node | Period / WCET / prio | Jobs | Misses | Mean response | Max response | Model worst | Received |
|---|---|---|---|---|---|---|---|
| n1 Sample clock | 20 / 1 / 16 | 304 | 0 | 3.8 ms | 13.6 ms | 1 ms | 76 pulses |
| n2 Wind sensor | 40 / 3 / 14 | 152 | 0 | 5.9 ms | 13.4 ms | 4 ms | 302 sends |
| n3 Gust detector | 80 / 6 / 12 | 76 | 0 | 7.7 ms | 13.1 ms | 10 ms | 150 sends |
| n4 Event log | 160 / 8 / 10 | 38 | 0 | 11.6 ms | 13.2 ms | 18 ms | 74 pulses |

The job counts keep the 8:4:2:1 rate ratio. What the logs do and do not show about delivery:

- **Sends are confirmed for every logged sender job.** `MsgSend` returns only after the receiver calls `MsgReply`. The runtime exits on any send error, and a sender logs a job only after its sends return. So each of the 304 logged n1 jobs and 152 logged n2 jobs had its send serviced and acknowledged.
- **Pulse delivery is consistent with the counters but not proven.** `MsgSendPulse` succeeding means only that the pulse was queued. The receiver counters are cumulative and are sampled only when the receiver logs its own job. Pulses that arrive after its last logged job are therefore not counted, and the log does not record which sequence numbers arrived. n1's final count of 76 matches n3's 76 jobs. n4's count of 74 trails them by 2, which is consistent with n3's last two jobs falling after n4's last logged job, but the data cannot rule out a lost pulse. Proving delivery would need per-sequence logging on the receiver.
- **Receive counters lag sender job counts for the same reason.** For example, n2 shows 302 sends against n1's 304 jobs.

The difference between model and measurement is expected and is what the comparison view is for. n1 is the highest priority, yet its response time steps through roughly 1.5 / 3.9 / 8.1 ms. A synchronous send from n1 can wait for n2, which in turn may be waiting for n3. These recordings do not isolate the time spent in IPC. The CPU-only model deliberately omits this send-blocking chain. QEMU TCG timing is not a hard real-time result.

To reproduce in another QNX SDP 8.0 environment:

Use a disposable x86-64 QNX 8.0 guest, preferably one vCPU. The guest needs SSH and file transfer, a writable executable /tmp, a shell, and permission for the requested priorities and local names. Use the existing rt-demo image helper if configured. On Linux or WSL, run these commands from synapse/ in Bash, replacing the address with the guest's actual address.

    source ~/qnx800/qnxsdp-env.sh
    export TARGET_IP=192.0.2.1
    bash scripts/verify-guest.sh example-qnx

For a new export, unpack the ZIP into a fresh directory and pass its path instead. Use only files you trust. Set TARGET_PORT and TARGET_USER if needed. The defaults are 22 and root. The script invokes qcc through make, transfers the binaries, runs the benchmark in a new target directory, retrieves results.csv and checks for activity. The target directory is preserved for inspection. The SSH connection uses your normal host verification settings.

For manual or offline deployment, see **example-qnx/README.md**. The browser accepts data only for a matching timing and connection configuration. Its short fingerprint catches accidental mismatches and does not authenticate the data.

## Interpretation and limits

- Nodes represent periodic benchmark processes. Their names and icons describe roles. No physical sensors or weather algorithms are implemented. On each tick the process spends its configured synthetic CPU budget and then publishes tokens. Incoming messages receive an acknowledgement. Incoming pulses are counted without a reply.
- Blocking send cycles are potential deadlocks in this single-worker design. The editor conservatively rejects them. Acyclic graphs can still suffer from overload, delayed replies or server failure. A lower base server priority is a review point because QNX normally inherits message priority.
- The single-core preemptive model uses integer milliseconds, fixed priorities and FIFO ordering for equal priority. It runs for one hyperperiod capped at 10 seconds or declines workloads above 8,000 releases. The model omits IPC waits, interrupts, timer resolution, logging and OS overhead. Timing estimates do not prove schedulability.
- The rate-monotonic sufficient bound requires independent periodic jobs, deadline equal to period and shorter periods assigned higher priorities. A workload above the bound may still meet all deadlines. The editor reports synchronous IPC separately. CPU use above 100% is unsustainable on one core.
- The launcher uses a shared monotonic start and writes per-node CSV logs. Each measured response includes any time waiting for a reply. Timer backlog, VM scheduling, differing sample windows and instrumentation can affect results. The benchmark intentionally has no production recovery mechanisms. Use only an isolated test guest. Inspect partial runs before trusting results.
- Inputs support 1–24 nodes and integer values of 1–10,000 ms with priorities 1–63. Actual permitted priorities depend on the guest policy. Keep the demonstration workload modest.

## References

[QNX send hierarchy](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.getting_started/topic/s1_msg_sendhierarchy.html) · [Message priority inheritance](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.sys_arch/topic/ipc_Priority_inheritance_messages.html) · [QNX named server example](https://www.qnx.com/developers/docs/8.0/com.qnx.doc.neutrino.lib_ref/topic/n/name_attach.html) · [Liu and Layland, 1973](https://doi.org/10.1145/321738.321743)

The host editor and generator use the starter's MIT licence. Dependency licences are collected in THIRD_PARTY.txt.
