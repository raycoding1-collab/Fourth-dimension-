#!/usr/bin/env bash
# Renders the 1080p30 review cut: each act on its own (resumable, skips acts
# already rendered unless FORCE=1), joins them, then muxes the final mix and
# the subtitles.  Output: out/the-thickness-of-now_1080p.mp4
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p out/acts
npx remotion bundle src/index.ts --out-dir build >/dev/null
: > out/acts/list.txt
for id in Act0 Act1 Act2 Act3 Act4 Act5 Act6 Act7; do
	f="out/acts/$id.mp4"
	if [ ! -s "$f" ] || [ "${FORCE:-0}" = 1 ]; then
		echo "[$(date +%T)] rendering $id"
		npx remotion render build "$id" "$f.tmp.mp4" --codec=h264 --crf=16 --muted --concurrency=2 --log=error
		mv "$f.tmp.mp4" "$f"
	fi
	echo "file '$id.mp4'" >> out/acts/list.txt
done
echo "[$(date +%T)] joining"
ffmpeg -loglevel error -y -f concat -safe 0 -i out/acts/list.txt -c copy out/film_silent.mp4
ffmpeg -loglevel error -y -i out/film_silent.mp4 -i public/audio/mix.wav -i timing/subtitles.srt \
	-map 0:v -map 1:a -map 2:s -c:v libx264 -preset medium -crf 22 -pix_fmt yuv420p -c:a aac -b:a 256k -c:s mov_text -metadata:s:s:0 language=eng \
	-t "$(node -e "console.log(require('./timing/narration.json').total)")" -movflags +faststart out/the-thickness-of-now_1080p.mp4
echo "[$(date +%T)] done"
