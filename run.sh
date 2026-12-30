#!/usr/bin/env bash
# run.sh "<film> <start> <step> <count>" : renders these frames into out/<film>/<frame>.jpg
set -e; read -r P A S N <<<"$1"; cd a; mkdir -p "../out/$P" "films/$P/w"; t0=$(date +%s); node chunk.mjs "$P" "$A" "$S" "$N"; echo "TIME $(( $(date +%s)-t0 )) s for $N frames"
