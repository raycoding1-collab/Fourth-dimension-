#!/usr/bin/env bash
# Renders one style-frame still per act (1920x1080 PNG) into out/stills/.
# Still times come from src/timing.ts (functions of narration cues).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p out/stills
npx remotion bundle src/index.ts --out-dir build >/dev/null
node scripts/still-frames.mjs | while read -r id frame; do
	if [ -n "${ONLY:-}" ] && [[ " $ONLY " != *" $id "* ]]; then continue; fi
	npx remotion still build "$id" "out/stills/$id.png" --frame="$frame" --log=error &
	while [ "$(jobs -r | wc -l)" -ge 3 ]; do sleep 0.5; done
done
wait
