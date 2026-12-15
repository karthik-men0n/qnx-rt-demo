#!/bin/sh
# Send this run's summary from the QNX target to a webhook as JSON.
# Usage: SYNAPSE_WEBHOOK=https://host/path [SYNAPSE_CACERT=ca.pem] sh report.sh [results.csv]
set -eu
cd "$(dirname "$0")"
csv=${1:-results.csv}
: "${SYNAPSE_WEBHOOK:?Set SYNAPSE_WEBHOOK to the receiving URL}"
test -s "$csv" || { echo "Missing $csv. Run sh run.sh first." >&2; exit 1; }
awk -F, -v os="$(uname -a)" -v expected="fff47400" -v meta='{"nodes":[{"id":"n1","kind":"Timer","name":"Sample clock","period_ms":20,"wcet_ms":1,"deadline_ms":20,"priority":16},{"id":"n2","kind":"Sensor","name":"Wind sensor","period_ms":40,"wcet_ms":3,"deadline_ms":40,"priority":14},{"id":"n3","kind":"Server","name":"Gust detector","period_ms":80,"wcet_ms":6,"deadline_ms":80,"priority":12},{"id":"n4","kind":"Logger","name":"Event log","period_ms":160,"wcet_ms":8,"deadline_ms":160,"priority":10}],"edges":[{"source":"n1","target":"n2","mode":"send"},{"source":"n2","target":"n3","mode":"send"},{"source":"n3","target":"n1","mode":"pulse"},{"source":"n3","target":"n4","mode":"pulse"}]}' '
NR == 1 { sub(/^# synapse /, ""); build = $0; next }
NR == 2 { next }
{
  n = $1
  if (!(n in jobs)) { order[++k] = n; resp[n] = "" }
  jobs[n]++; miss[n] += $5; sum[n] += $4
  if ($4 > peak[n]) peak[n] = $4
  resp[n] = resp[n] (resp[n] == "" ? "" : ",") $4
  sends[n] = $6; pulses[n] = $7
}
END {
  gsub(/["\\]/, "", os)
  printf "{\"source\":\"synapse-qnx\",\"build\":\"%s\",\"expected_build\":\"%s\",\"os\":\"%s\",\"workflow\":%s,\"nodes\":[", build, expected, os, meta
  for (i = 1; i <= k; i++) {
    n = order[i]
    printf "%s{\"id\":\"%s\",\"jobs\":%d,\"misses\":%d,\"peak_us\":%d,\"mean_us\":%d,\"received_sends\":%d,\"received_pulses\":%d,\"response_us\":[%s]}", (i > 1 ? "," : ""), n, jobs[n], miss[n], peak[n], sum[n] / jobs[n], sends[n], pulses[n], resp[n]
  }
  print "]}"
}' "$csv" > report.json
curl -sS -f -m 30 -H 'Content-Type: application/json' ${SYNAPSE_CACERT:+--cacert "$SYNAPSE_CACERT"} --data-binary @report.json "$SYNAPSE_WEBHOOK"
echo
