# SYNAPSE integrations: QNX target → n8n → Trigger.dev

The real-time work stays on QNX. Reporting, history and slower analysis run off the target, so they can never delay a deadline.

```
QNX 8.0 target                       n8n Cloud                                  Trigger.dev (Production)
sh run.sh  → results.csv
sh report.sh ──HTTPS POST JSON──►  webhook "SYNAPSE · QNX run reports"
                                     ├─ Summarise run (verdict, worst node)
                                     ├─ Save run history → data table synapse_qnx_runs
                                     ├─ Deadline misses? ──yes──► POST /api/v1/tasks/synapse-deadline-miss/trigger
                                     │                                          └─ analyse(): phase pattern, co-released
                                     │                                             nodes, blocking send path, fix
                                     └─ Reply to QNX target ◄── {verdict, summary, trigger_run}
```

## 1. On the QNX target: `report.sh`

Every SYNAPSE export now includes `report.sh` next to `run.sh`. The `run.sh` launcher and the measured builds are unchanged. On the target, `report.sh` turns `results.csv` into JSON with `awk`. The JSON holds the build fingerprint, `uname -a`, the workflow (periods, WCET, deadlines, priorities, edges) and each node's jobs, misses, peak and per-job response times. It then posts that JSON with `curl`.

```sh
SYNAPSE_WEBHOOK=https://<your-n8n>/webhook/synapse-qnx-run \
SYNAPSE_CACERT=/data/home/root/ca.pem \
sh report.sh            # defaults to ./results.csv
```

- **Nothing is sent unless you set `SYNAPSE_WEBHOOK`.**
- **TLS is always verified.** The QNX 8.0 QEMU image has no CA store, so give it a CA bundle (for example a Linux host's `/etc/ssl/certs/ca-certificates.crt`) with `SYNAPSE_CACERT`. The script never uses `-k` / `--insecure`, and a test enforces this.

## 2. n8n workflow

`n8n/workflow.sdk.ts` is the n8n Workflow SDK source used to create the workflow.

| Node | Does |
| --- | --- |
| QNX run report | Webhook: `POST /webhook/synapse-qnx-run`, replies through the last node |
| Summarise run | Builds the verdict (`ok`, `deadline_misses`, `build_mismatch`, `invalid`), the worst node by miss rate and a one-line summary |
| Save run history | Adds a row to the n8n data table `synapse_qnx_runs` |
| Deadline misses? | Hands only failing runs to Trigger.dev |
| Hand off to Trigger.dev | HTTP POST to the task's trigger endpoint. Bearer credential holding a Production, **trigger-only** key; 3 tries; continues on error |
| Reply to QNX target | Returns `{verdict, summary, build, trigger_run}` to `report.sh` |

To set it up yourself:
1. Create the data table `synapse_qnx_runs` with these columns: `build`, `build_matches`, `os`, `verdict`, `total_jobs`, `total_misses`, `worst_node`, `worst_miss_rate`, `worst_peak_ms`, `summary`, `received_at`.
2. Import the workflow.
3. Add a Bearer Auth credential containing your Trigger.dev Production key, ideally limited to the domain `api.trigger.dev`.
4. Publish the workflow.

## 3. Trigger.dev task `synapse-deadline-miss`

The task lives in `trigger/`. `src/trigger/analyse.js` is a pure function with no I/O, unit-tested against the recorded QNX CSVs (`npm test`). The task wrapper (`synapse-deadline-miss.ts`) logs each finding and returns the analysis. Retries are set to 3 attempts.

For the recorded 5 ms send run, the analysis returns:

> Sample clock misses at 0 and 80 ms of every 160 ms cycle, when n2 and n3 also release. It blocks on n2 → n3 (10 ms of CPU along the send path) but has a 5 ms deadline. If n1 needs no reply, make n1 → n2 a pulse (MsgSendPulse).

The phases come from the job index and each node's period over the hyperperiod (160 ms here), not from timestamps. For the pulse run, the analysis returns `ok`.

```bash
cd synapse/integrations/trigger
npm install
npm test                          # 2 tests on the real QNX recordings
npx trigger.dev login
TRIGGER_PROJECT_REF=proj_… npx trigger.dev deploy --env prod
```

## Verified end to end

On 15 Dec 2026, on the QNX 8.0.0 x86-64 guest (QEMU, software emulation), `sh report.sh` ran on the recorded send build `6ed71a91`, and n8n replied:

```json
{"verdict":"deadline_misses","summary":"Sample clock (n1) missed 76 of 304 deadlines, peak 12.80 ms (6ed71a91)","build":"6ed71a91","trigger_run":"run_06h7f26vaddck2fqfnai67sna2"}
```

The run was stored in `synapse_qnx_runs`, and n8n started the Trigger.dev Production task `synapse-deadline-miss` (deployment version `20261215.1`).

**Cost:** each run is a short task, well inside Trigger.dev's free monthly credit.
