#!/usr/bin/env bash
# Runs one job of the test and writes pictures plus a log with times into out/<job>/.
job=$1; mkdir -p "out/$job"; O="out/$job"; L="$O/log.txt"
cat walk_head.txt person.txt > walk.pipe
cat clips_head.txt person.txt > clips.pipe
now() { date +%s.%N; }
timed() { local a b; a=$(now); "$@" >>"$L" 2>&1; local rc=$?; b=$(now); echo "TIME $(echo "$b - $a" | bc) s rc=$rc :: ${*: -1} ${*:2:6}" | tee -a "$L"; }
# a few frames of the 2 second clip: chunk <script> <frames> <samples>
chunk() { local k=$((10#${job:1})) n=$2 a; a=$((k*n)); mkdir -p "out/f_${job:0:1}" tmp
  timed ./bob eval -q --size 720x1280 --spp $3 --frames $n --fps 24 --set "T0=$a/24" --render tmp/x.png $1
  for i in $(seq 0 $((n-1))); do mv "tmp/x_$(printf %04d $i).png" "out/f_${job:0:1}/$(printf %04d $((a+i))).png"; done; }
echo "cpu: $(nproc) x $(grep -m1 'model name' /proc/cpuinfo)" >"$L"
case "$job" in
  counter)
    ./bob eval counter.pipe >>"$L" 2>&1
    timed ./bob eval -q --size 540x960 --spp 32 --render "$O/small.png" counter.pipe
    [ "$FULL" = 1 ] && timed ./bob eval -q --render "$O/full.png" counter.pipe ;;
  walk)
    ./bob eval walk.pipe >>"$L" 2>&1
    timed ./bob eval -q --size 360x640 --spp 16 --frames 4 --fps 3 --render "$O/w.png" walk.pipe ;;
  cfull) timed ./bob eval -q --spp 128 --set T0=0.7 --render "$O/full.png" counter.pipe ;;
  c[0-9]*) chunk counter.pipe 4 40 ;;
  w[0-9]*) chunk walk.pipe 8 40 ;;
  clips)
    ./bob eval clips.pipe --out "$O/person.glb" >>"$L" 2>&1 ;;
esac
ls -la "$O" >>"$L"
exit 0
