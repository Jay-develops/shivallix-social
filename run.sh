#!/usr/bin/env bash
# run.sh "kind script args..."
#   stills  s.pipe WxH spp t1,t2,..      one picture per time
#   frames  s.pipe WxH spp first count    frames of a clip at 24 fps (T0 is the start time)
#   glb     s.pipe                        model for three.js
set -- $1; kind=$1; s=$2; n=$(basename "$s" .pipe); O=out/$n; mkdir -p "$O" tmp; L="$O/log_$kind${6:+_$5}.txt"
now() { date +%s; }; a=$(now)
case "$kind" in
  stills) ./bob eval "$s" >"$O/report.txt" 2>&1; for t in ${5//,/ }; do ./bob eval -q --size $3 --spp $4 --set "T0=$t" --render "$O/s_$t.png" "$s" >>"$L" 2>&1; done ;;
  frames) ./bob eval -q --size $3 --spp $4 --frames $6 --fps 24 --set "T0=$5/24" --render tmp/x.png "$s" >>"$L" 2>&1
    for i in $(seq 0 $(($6-1))); do mv "tmp/x_$(printf %04d $i).png" "$O/f_$(printf %04d $(($5+i))).png"; done ;;
  glb) ./bob eval "$s" --out "$O/$n.glb" >"$O/report_glb.txt" 2>&1; for q in 0 0.17 0.35 0.52; do ./bob eval -q --set "T0=$q;clip0=1" --render "$O/c_$q.png" "$s" >>"$L" 2>&1 || ./bob eval -q --set "T0=$q" --render "$O/c_$q.png" "$s" >>"$L" 2>&1; done ;;
esac
echo "TIME $(( $(now)-a )) s :: $*" >>"$L"; tail -20 "$L" "$O"/report*.txt 2>/dev/null; exit 0
