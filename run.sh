#!/usr/bin/env bash
# run.sh "kind script args..."
#   stills  s.pipe WxH spp t1,t2,..      one picture per time
#   frames  s.pipe WxH spp first count    frames of a clip at 24 fps (T0 is the start time)
#   glb     s.pipe                        model for three.js
set -- $1; kind=$1; s=$2; n=$(basename "$s" .pipe); O=out/$n; mkdir -p "$O" tmp; L="$O/log_$kind${6:+_$5}.txt"
now() { date +%s; }; a=$(now)
[ "$n" = rope ] && { node man/obj.mjs tex tex; node man/obj.mjs hand h; }
case "$kind" in
  stills) ./bob eval "$s" >"$O/report.txt" 2>&1; for t in ${5//,/ }; do ./bob eval -q --size $3 --spp $4 --set "T0=$t" --render "$O/s_$t.png" "$s" >>"$L" 2>&1; done ;;
  frames) ./bob eval -q --size $3 --spp $4 --frames $6 --fps 24 --set "T0=$5/24" --render tmp/x.png "$s" >>"$L" 2>&1
    for i in $(seq 0 $(($6-1))); do mv "tmp/x_$(printf %04d $i).png" "$O/f_$(printf %04d $(($5+i))).png"; done ;;
  mstills) node man/obj.mjs tex tex; node man/obj.mjs mm "$5"; i=0; for t in ${5//,/ }; do rm -rf m; cp -r mm/$i m; [ $i = 0 ] && ./bob eval --set "T0=$t" "$s" >"$O/report.txt" 2>&1; ./bob eval -q --size $3 --spp $4 --set "T0=$t" --render "$O/s_$t.png" "$s" >>"$L" 2>&1; i=$((i+1)); done ;;
  mframes) node man/obj.mjs tex tex; T=$(node -e "console.log([...Array($6)].map((_,i)=>($5+i)/24).join())"); node man/obj.mjs mm "$T"; i=0; for t in ${T//,/ }; do rm -rf m; cp -r mm/$i m; ./bob eval -q --size $3 --spp $4 --set "T0=$t" --render "$O/f_$(printf %04d $(($5+i))).png" "$s" >>"$L" 2>&1; i=$((i+1)); done ;;
  glb) ./bob eval "$s" --out "$O/$n.glb" >"$O/report_glb.txt" 2>&1 ;;
esac
echo "TIME $(( $(now)-a )) s :: $*" >>"$L"; tail -20 "$L" "$O"/report*.txt 2>/dev/null; exit 0
