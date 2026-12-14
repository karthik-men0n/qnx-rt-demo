#!/bin/sh
set -eu
cd "$(dirname "$0")"
nodes="n1 n2 n3 n4"
pids=""
stop_nodes() {
  for p in $pids; do kill "$p" 2>/dev/null || :; done
  for p in $pids; do wait "$p" 2>/dev/null || :; done
  pids=""
}
trap 'stop_nodes' 0
trap 'exit 1' INT TERM
rm -f results.csv
epoch=$(./n1 --epoch)
for n in $nodes; do
  ./"$n" "$epoch" > "$n.csv" &
  pids="$pids $!"
done
sleep 9
for p in $pids; do kill -0 "$p" || exit 1; done
stop_nodes
echo '# synapse fff47400' > results.tmp
echo 'node,job,start_lag_us,response_us,miss,received_sends,received_pulses' >> results.tmp
for n in $nodes; do
  test -s "$n.csv" || { echo "Missing samples for $n" >&2; exit 1; }
  cat "$n.csv" >> results.tmp
done
mv results.tmp results.csv
cat results.csv
