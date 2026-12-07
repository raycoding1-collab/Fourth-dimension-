#!/usr/bin/env bash
# Renders one style-frame still per act (1920x1080 PNG) into out/stills/.
# The still time for each act is defined in src/timing.ts.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p out/stills
npx remotion bundle src/index.ts --out-dir build >/dev/null
node -e '
const src = require("fs").readFileSync("src/timing.ts", "utf8");
for (const m of src.matchAll(/id: .(Act\d)., title: .*?, seconds: [\d.]+, still: ([\d.]+)/g)) console.log(m[1], Math.round(parseFloat(m[2]) * 30));
' | while read -r id frame; do
	if [ -n "${ONLY:-}" ] && [[ " $ONLY " != *" $id "* ]]; then continue; fi
	echo "rendering $id @ frame $frame"
	npx remotion still build "$id" "out/stills/$id.png" --frame="$frame" --log=error
done
