#!/usr/bin/env bash
# Runs one job of the test and writes pictures plus a log with times into out/<job>/.
job=$1; mkdir -p "out/$job"; O="out/$job"; L="$O/log.txt"
cat walk_head.txt person.txt > walk.pipe
cat clips_head.txt person.txt > clips.pipe
now() { date +%s.%N; }
timed() { local a b; a=$(now); "$@" >>"$L" 2>&1; local rc=$?; b=$(now); echo "TIME $(echo "$b - $a" | bc) s rc=$rc :: ${*: -1} ${*:2:6}" | tee -a "$L"; }
echo "cpu: $(nproc) x $(grep -m1 'model name' /proc/cpuinfo)" >"$L"
case "$job" in
  counter)
    ./bob eval counter.pipe >>"$L" 2>&1
    timed ./bob eval -q --size 540x960 --spp 32 --render "$O/small.png" counter.pipe
    [ "$FULL" = 1 ] && timed ./bob eval -q --render "$O/full.png" counter.pipe ;;
  walk)
    ./bob eval walk.pipe >>"$L" 2>&1
    timed ./bob eval -q --size 360x640 --spp 16 --frames 4 --fps 3 --render "$O/w.png" walk.pipe ;;
  clips)
    ./bob eval clips.pipe --out "$O/person.glb" >>"$L" 2>&1 ;;
esac
ls -la "$O" >>"$L"
exit 0
