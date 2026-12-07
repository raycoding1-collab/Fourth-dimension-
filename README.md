# THE THICKNESS OF NOW

A ~5.5 minute animated film, built entirely in code, about time as the fourth
dimension of spacetime.

> You are not a 3D object moving through time. You are a 4D shape, and "now"
> is just the slice you happen to be looking through.

## Status

Step 1 of the workflow is done: one style frame per act, in `docs/style-frames/`
(`contact-sheet.png` shows all eight). Awaiting approval before narration and
timing (step 2).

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
```
