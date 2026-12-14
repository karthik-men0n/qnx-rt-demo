#!/usr/bin/env bash
# Build and boot a QNX 8.0 x86_64 QEMU target with mkqnximage (Linux host or WSL2 Ubuntu).
# Requires: QNX SDP 8.0 sourced, qemu-system-x86_64, and (for networking) bridge/tap setup
# as described in the QNX "Quick Start" guide.
#
#   ./scripts/qemu-image.sh          # build image (first time) and run it
#   ./scripts/qemu-image.sh --clean  # rebuild from scratch
set -euo pipefail

: "${QNX_HOST:?Source qnxsdp-env.sh first (e.g. source ~/qnx800/qnxsdp-env.sh)}"

IMG_DIR="${IMG_DIR:-$HOME/qnx-images/qemu-x86_64}"
mkdir -p "$IMG_DIR"
cd "$IMG_DIR"

if [[ "${1:-}" == "--clean" ]]; then
  mkqnximage --clean
fi

# --ssh-ident lets you scp/ssh into the target with your own key.
SSH_ID="$HOME/.ssh/id_ed25519.pub"
SSH_ARGS=()
[[ -f "$SSH_ID" ]] && SSH_ARGS=(--ssh-ident="$SSH_ID")

mkqnximage --type=qemu --arch=x86_64 "${SSH_ARGS[@]}" --build
echo "Image built in $IMG_DIR. Booting... (target IP: run 'mkqnximage --getip' in $IMG_DIR)"
mkqnximage --run
