#!/usr/bin/env bash
# run.sh "kind shot size spp ..."   ss shot WxH spp t1,t2  = stills      sf shot WxH spp first count = frames at 24 a second
set -- $1; kind=$1; n=$2; O=out/$n; mkdir -p "$O"; L="$O/log_${kind}_${5%%,*}.txt"; a=$(date +%s)
[ "$kind" = sf ] && T=$(node -e "console.log([...Array($6)].map((_,i)=>($5+i)/24).join())") || T=$5
node man/shot.mjs shots/$n.mjs mm "$T" >"$L" 2>&1; echo "models $(( $(date +%s)-a )) s" >>"$L"; i=0
for t in ${T//,/ }; do cp mm/$i/s.pipe s.pipe
  [ $i = 0 ] && ./bob eval s.pipe 2>&1 | cut -c1-200 >"$O/report_$kind.txt"
  [ "$kind" = sf ] && f="$O/f_$(printf %04d $(($5+i))).png" || f="$O/s_$t.png"
  ./bob eval -q --size $3 --spp $4 --render "$f" s.pipe >>"$L" 2>&1; rm -rf mm/$i; i=$((i+1)); done
if [ "$kind" = sf ]; then command -v ffmpeg >/dev/null || (sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg) >/dev/null 2>&1; if command -v ffmpeg >/dev/null; then for p in "$O"/f_*.png; do ffmpeg -v error -y -i "$p" -qmin 1 -q:v 1 -pix_fmt yuvj444p "${p%.png}.jpg" && rm "$p"; done; fi; fi
echo "TIME $(( $(date +%s)-a )) s :: $*" >>"$L"; tail -5 "$L"; exit 0
