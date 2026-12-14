#!/usr/bin/env bash
# Host side. Run from synapse/ with SDP activated and a trusted QNX guest.
set -euo pipefail
: "${TARGET_IP:?Set TARGET_IP to your QNX guest address}"
command -v qcc >/dev/null || { echo 'Source qnxsdp-env.sh first.' >&2; exit 2; }
port=${TARGET_PORT:-22}
target="${TARGET_USER:-root}@$TARGET_IP"
folder=${1:-example-qnx}
cd "$folder"
remote="/tmp/synapse-$(date +%s)-$$"
make clean
make VARIANT=gcc_ntox86_64
programs=()
for source in n[0-9]*.c; do
    [[ "$source" =~ ^n[0-9]+\.c$ ]] || exit 1
    programs+=("${source%.c}")
done
ssh -p "$port" "$target" "uname -a && mkdir '$remote'"
scp -P "$port" run.sh "${programs[@]}" "$target:$remote/"
ssh -p "$port" "$target" "cd '$remote' && chmod +x ${programs[*]} && sh run.sh >/dev/null"
scp -P "$port" "$target:$remote/results.csv" ./results.csv
node --input-type=module - "$OLDPWD" <<'JS'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
const {parseLog}=await import(pathToFileURL(process.argv[2]+'/src/export.js'))
const g=JSON.parse(fs.readFileSync('workflow.json','utf8'))
const {rows}=parseLog(g,fs.readFileSync('results.csv','utf8'))
console.table(rows)
for(const edge of g.edges){
 const k=edge.mode==='send'?'sends':'pulses'
 if(!rows[edge.target][k])throw Error('No '+k+' received at '+edge.target)
}
JS
echo "Import $PWD/results.csv in Schedule. Guest run preserved in $remote."
