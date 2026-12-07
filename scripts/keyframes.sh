#!/usr/bin/env bash
# Renders 4 frames spread across each act (or the acts in $ONLY) and tiles
# them into out/keyframes/<Act>.png for review.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p out/keyframes
npx remotion bundle src/index.ts --out-dir build >/dev/null
for id in ${ONLY:-Act0 Act1 Act2 Act3 Act4 Act5 Act6 Act7}; do
	dur=$(node -e "const n=require('./timing/narration.json');console.log(n.acts.find(a=>a.id==='$id').duration)")
	files=()
	for f in ${FRACS:-0.12 0.38 0.64 0.9}; do
		fr=$(node -e "console.log(Math.floor($dur*$f*30))")
		out="out/keyframes/${id}_$fr.png"; files+=("$out")
		npx remotion still build "$id" "$out" --frame="$fr" --log=error &
		while [ "$(jobs -r | wc -l)" -ge 4 ]; do sleep 0.3; done
	done
	wait
	ffmpeg -loglevel error -y $(printf -- '-i %s ' "${files[@]}") -filter_complex "$(for i in "${!files[@]}"; do printf '[%d]scale=960:-1[v%d];' $i $i; done)[v0][v1]hstack[a];[v2][v3]hstack[b];[a][b]vstack" "out/keyframes/$id.png"
done
