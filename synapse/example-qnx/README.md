# SYNAPSE · QNX 8.0 benchmark fff47400

Use an isolated, single-vCPU x86-64 QNX 8.0 guest with a writable directory.
Build on the host in a QNX SDP 8.0 shell (source ~/qnx800/qnxsdp-env.sh).

    make clean all
    # Copy all binaries (n1, n2, n3, n4), run.sh to the same target folder.
    # In that folder on QNX
    sh run.sh

For ARM64 build with make clean all VARIANT=gcc_ntoaarch64le. Use a guest
with permission to set the chosen FIFO priorities, publish local names,
create channels and send pulses. Run one instance at a time. The launcher
ends benchmark processes after a fixed window. Do not run overload tests on
shared hardware. Use a disposable VM. A stopped guest or starvation can
require external intervention. Each process logs its own CSV.

Copy results.csv back to the Schedule view. The first line identifies this
configuration. Miss compares completion against the ideal absolute release
plus deadline. Response includes dispatch delay, synthetic CPU work and
outgoing IPC. Received message and notification counts are cumulative.
Inspect counts and sample totals before interpreting peaks. Queued or lost
timer pulses can skew release estimates. The first sample is job 1.
QEMU timing is not a hard real-time guarantee. The host model excludes
kernel costs, preemption overhead, blocking, inheritance and logging.

Each label denotes a periodic synthetic workload, not a physical device.
Incoming sends are acknowledged immediately when serviced. Pulses carry a
sequence number, have no reply and never trigger additional outgoing work.
All nodes publish on their own timer, in edge insertion order. Incoming
traffic may wait behind a running job. No server timeout is implemented.

## Process map

- n1 · Timer · Sample clock
- n2 · Sensor · Wind sensor
- n3 · Server · Gust detector
- n4 · Logger · Event log
