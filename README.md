# THE THICKNESS OF NOW

A ~5.5 minute animated film, built entirely in code, about time as the fourth
dimension of spacetime.

> You are not a 3D object moving through time. You are a 4D shape, and "now"
> is just the slice you happen to be looking through.

## Status

Steps 2–4 are done: narration, cue-driven timing, sound design and a placeholder
score, and the full 1080p30 review cut with audio and subtitles
(`out/the-thickness-of-now_1080p.mp4`, built by `npm run film`). The 4K60
master (step 5) waits for approval.

Current style frames are in `docs/style-frames/` (`contact-sheet.png` shows all
eight).

Placeholders to swap:

- **Voice**: Kokoro-82M (open-weights TTS, voice `af_heart`), run locally. To
  use another TTS, replace `synth()` in `scripts/narrate.py`: everything
  downstream reads `timing/narration.json`.
- **Music**: `public/audio/music.wav` is a procedural placeholder score with the
  brief's three crescendos. To use the licensed track, mix it in place of
  `build_music()` in `scripts/sound.py`; the ducking under the voice still
  applies.

## Pipeline

- **Remotion 4 + React Three Fiber** (`@remotion/three`). One composition per act
  (`Act0` … `Act7`), assembled in `Film`.
- **Deterministic**: every animation is a function of the frame number (written
  in seconds, so 30 fps previews and the 60 fps master are the same film). All
  randomness is seeded (`src/lib/random.ts`).
- **Rendering**: software WebGL (SwiftShader via ANGLE) in headless Chromium, so
  it renders anywhere without a GPU.
- **Glass**: fresnel-edge shader with chromatic edge dispersion and frost noise
  (`src/three/GlassSheet.tsx`). This is the spec's sanctioned fallback for
  transmission: dozens of stacked sheets stay cheap and look the same in every
  renderer.
- **Filaments**: tube geometry with an emissive core, a soft halo tube and a
  bright leading tip (`src/three/Filament.tsx`).
- **Bloom**: only emitters glow. Light is drawn with pure additive blending, so
  glass and glow brighten the dark and never darken it.
- **Equations**: TeX typeset to SVG glyph paths by `scripts/build-equations.mjs`.
  It uses MathJax rather than KaTeX because KaTeX emits HTML with web fonts, and
  those have no paths to draw stroke by stroke. Terms are tagged with
  `\class{t-…}` so each can glow as the narrator names it.

## Narration drives the timing

`timing/script.json` holds the narration, one line per beat, with the pause
after each line (the real silences after key lines live here).
`scripts/narrate.py` synthesises each line and writes:

- `public/audio/narration.wav`
- `timing/narration.json`: the start and end of every line and every word
- `timing/subtitles.srt`

Acts never hard-code when something happens. They ask `cue('a5.minus')` or
`word('a5.minus', 'minus')` (`src/timing.ts`), so a re-recorded line moves its
animation with it. The act durations come from the narration too.

Word times come from phoneme-proportional estimates within each line, snapped
to energy minima in the audio. That is accurate to roughly ±80 ms. A forced
aligner such as whisper would tighten it, but its model host was not reachable
from the build machine.

## Sound

- `scripts/sound-events.ts` derives every sound event from the same cues the
  picture uses. Examples:
  - a tink for each sheet that lands in the Flatland stack, pitched up as the
    stack grows
  - a clock tick for each proper-time bead as it appears, 10 for the hovering
    firefly and 8 for the traveller
  - glass breaking at both shatters
  - a low hit on the minus sign
- `scripts/sound.py` synthesises the sound design and the score, adds
  convolution reverb, and ducks the music about 9 dB under the voice with
  look-ahead. It masters the mix to −16 LUFS / −1.5 dBTP
  (`public/audio/mix.wav`). Everything is seeded, so the mix is identical on
  every run.
- The score's energy curve peaks at the brief's three crescendos: the Act 3
  helix, the Act 5 reunion and minus sign, and the Act 7 loom.

## Look

- Deep space: a procedural nebula and galactic band (`src/three/Space.tsx`).
  It also includes 7,000 twinkling stars with diffraction spikes and dust
  motes with depth-of-field bokeh.
- A subtle, deterministic hand-held drift on every camera.
- Post (`src/three/Post.tsx`): HDR clamp, bloom, and a lens pass with
  chromatic aberration, plus film grain and a vignette over the frame.

## Physics guardrails in code

- `src/lib/physics.ts`: `assertTimelike` throws during render if any worldline
  tilts past 45° (c = 1). The film cannot be exported with a violation.
- Clock beads are never placed by hand: `ticks()` integrates proper time along
  each worldline.
- Act 5 checks at load time that the hovering clock shows 10 ticks and the
  traveller 8 (= 10·√(1−0.6²)), matching the equation on screen.
- Act 6 draws an exaggerated weak-field metric `ds² = (1+gx)² dt² − dx²`. The
  clock rates *and* the apple's geodesic both come from it, so they agree.
- Light cones have radius = height by construction (`LightCone` has no angle
  parameter).

## Commands

```bash
npm install
npm run equations   # re-typeset equations
npm run stills      # render style frames into out/stills/
npm run studio      # interactive preview
npm run narrate     # TTS -> narration.wav, narration.json, subtitles (needs the Kokoro venv)
npm run sound       # sound events -> sfx, score, final mix
npm run keyframes   # 4-frame contact sheet per act in out/keyframes/
npm run film        # 1080p30 review cut with audio + subtitles
```

The TTS venv needs `kokoro-onnx` and `soundfile` from PyPI. It also needs the
model files `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the kokoro-onnx GitHub
releases.
