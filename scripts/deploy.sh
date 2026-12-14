#!/usr/bin/env bash
# Copy rt-demo to a running QNX target and run it.
#   TARGET_IP=192.168.122.10 ./scripts/deploy.sh            # x86_64 build
#   TARGET_IP=10.0.0.42 ARCH=aarch64 ./scripts/deploy.sh    # Raspberry Pi 5
set -euo pipefail

: "${TARGET_IP:?Set TARGET_IP to the QNX target address}"
ARCH="${ARCH:-x86_64}"
TARGET_USER="${TARGET_USER:-root}"
BIN="build/$ARCH/rt-demo"

[[ -f "$BIN" ]] || { echo "$BIN not found; run 'make ARCH=$ARCH' first" >&2; exit 1; }

scp "$BIN" "$TARGET_USER@$TARGET_IP:/tmp/rt-demo"
ssh "$TARGET_USER@$TARGET_IP" "chmod +x /tmp/rt-demo && uname -a && /tmp/rt-demo $*"
