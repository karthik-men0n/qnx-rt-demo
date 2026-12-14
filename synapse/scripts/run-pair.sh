#!/bin/sh
# Run inside a fresh directory on the same isolated QNX guest for both builds.
set -eu
cd "$(dirname "$0")"
uname -a
for variant in send pulse; do
  for item in run.sh n1 n2 n3 n4; do
    test -s "$variant/$item" || { echo "Missing $variant/$item" >&2; exit 1; }
  done
  test ! -e "$variant/results.csv" || { echo "Archive $variant/results.csv first" >&2; exit 1; }
done
for variant in send pulse; do
  echo "Running $variant with a 5 ms sample-clock deadline"
  (
    cd "$variant"
    chmod +x n1 n2 n3 n4
    sh run.sh >/dev/null
    head -1 results.csv
    jobs=0
    misses=0
    while IFS=, read -r node job lag response miss sends pulses; do
      if test "$node" = n1; then
        jobs=$((jobs + 1))
        misses=$((misses + miss))
      fi
    done < results.csv
    test "$jobs" -gt 0
    echo "n1   jobs $jobs   misses $misses"
  )
done
echo "Copy send/results.csv and pulse/results.csv back to the host."
