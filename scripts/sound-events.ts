// Builds timing/sound-events.json: every sound-design hit and every music
// cue, in seconds from the start of the film. Like the picture, the sound is
// driven by the narration timing: each event below mirrors the beat in the
// act that it scores (src/acts/ActN.tsx), computed from the same cues.
//
// Run: npm run sound:events (esbuild bundles this file for node).
import {writeFileSync} from 'node:fs';
import {ACTS, actSeconds, cue, word, PREVIEW_FPS} from '../src/timing';
import {easeInOut, remap, smooth} from '../src/lib/anim';

type Ev = {t: number; kind: string; [k: string]: number | string};
const events: Ev[] = [];

// Act start times as the Film composition places them (whole frames).
const startOf: Record<string, number> = {};
let f = 0;
for (const a of ACTS) {
	startOf[a.id] = f / PREVIEW_FPS;
	f += Math.round(a.seconds * PREVIEW_FPS);
	const drift = startOf[a.id] - a.start;
	if (Math.abs(drift) > 0.05) console.warn(`${a.id}: picture/narration drift ${drift.toFixed(3)} s`);
}
const at = (act: string, t: number, kind: string, extra: Record<string, number | string> = {}) =>
	events.push({t: +(startOf[act] + t).toFixed(4), kind, act, ...extra});

/** First time in [a,b] at which g(t) >= y (g monotone), by bisection. */
const solve = (g: (t: number) => number, y: number, a: number, b: number) => {
	let lo = a;
	let hi = b;
	for (let i = 0; i < 50; i++) {
		const m = (lo + hi) / 2;
		if (g(m) >= y) hi = m;
		else lo = m;
	}
	return hi;
};

// ---- Act 0: cold open ------------------------------------------------------
{
	const PHOTO = cue('a0.photo');
	const WHEN = cue('a0.when');
	for (const t of [1.6, 3.6, 5.4]) at('Act0', t, 'blink');
	at('Act0', PHOTO.start - 1.2, 'shimmer', {dur: PHOTO.end - PHOTO.start + 1.0, pitch: 0});
	at('Act0', WHEN.end + 0.9, 'title');
}

// ---- Act 1: climbing the dimensions ---------------------------------------
{
	const LR = cue('a1.lr');
	const FB = cue('a1.fb');
	const UD = cue('a1.ud');
	const FOURTH = cue('a1.fourth');
	const POINT = cue('a1.point');
	const TRAVEL = cue('a1.travel');
	at('Act1', 0.4, 'ping', {pitch: 0});
	at('Act1', LR.start - 0.2, 'extrude', {pitch: 0});
	at('Act1', FB.start - 0.2, 'extrude', {pitch: 3});
	at('Act1', UD.start - 0.2, 'extrude', {pitch: 7});
	at('Act1', FOURTH.start + 0.2, 'shudder', {dur: POINT.end + 0.4 - FOURTH.start - 0.2});
	at('Act1', TRAVEL.start + 0.3, 'shimmer', {dur: 3.5, pitch: 5});
}

// ---- Act 2: Flatlanders ------------------------------------------------------
{
	const SHEET = cue('a2.sheet');
	const STACK = cue('a2.stack');
	const TIME = cue('a2.time');
	const N = 54;
	const s0 = STACK.start - 0.3;
	const s1 = TIME.start - 0.6;
	at('Act2', SHEET.start - 0.4, 'whoosh', {dur: 2.4});
	// One tink per landing sheet, pitched up as the stack grows.
	for (let k = 1; k <= N; k++) at('Act2', s0 + (s1 - s0) * Math.pow(k / N, 0.62), 'tink', {i: k, n: N});
	at('Act2', TIME.start - 1.2, 'whoosh', {dur: 3.2});
}

// ---- Act 3: our block, whose now --------------------------------------------
{
	const CIRCLES = cue('a3.circles');
	const SPIRALS = cue('a3.spirals');
	const SLICE = cue('a3.slice');
	const NOWL = cue('a3.now');
	const MOVING = cue('a3.moving');
	const HOLDS = cue('a3.holds');
	const BLOCKL = cue('a3.block');
	at('Act3', 3.2, 'whoosh', {dur: CIRCLES.start - 3.2});
	at('Act3', SPIRALS.start - 0.3, 'shimmer', {dur: 5, pitch: 0});
	at('Act3', SLICE.start - 0.3, 'whoosh', {dur: NOWL.end + 2.8 - SLICE.start});
	at('Act3', NOWL.start, 'ping', {pitch: 12});
	at('Act3', MOVING.start - 0.2, 'shimmer', {dur: 3, pitch: 7});
	at('Act3', HOLDS.start - 0.6, 'sweep', {dur: 1.8});
	at('Act3', BLOCKL.start - 0.6, 'swell', {dur: 6});
}

// ---- Act 4: speed limit ------------------------------------------------------
{
	const NOTHING = cue('a4.nothing');
	const FUT = cue('a4.future');
	at('Act4', 3.7, 'flash');
	at('Act4', 4.3, 'whoosh', {dur: 4.5});
	at('Act4', NOTHING.start - 3.2, 'riser', {dur: NOTHING.end + 0.5 - (NOTHING.start - 3.2)});
	at('Act4', NOTHING.end + 0.5, 'glass', {size: 0.6});
	at('Act4', FUT.start - 0.3, 'shimmer', {dur: 4.5, pitch: 3});
}

// ---- Act 5: twins ------------------------------------------------------------
{
	const ALWAYS = cue('a5.always');
	const MOVE = cue('a5.move');
	const CLOCK = cue('a5.clock');
	const MINUS_W = word('a5.minus', 'minus');
	const MOST = cue('a5.most');
	const fly: [number, number] = [ALWAYS.start - 0.4, MOVE.end + 1.6];
	const T = 10;
	const yDrawn = (t: number) => T * easeInOut(remap(t, ...fly));
	at('Act5', 0.5, 'ping', {pitch: 5});
	// The beads appear as the worldlines are drawn: hovering ticks at y = k,
	// the traveller's (constant 0.6 c, so every 1/0.8 = 1.25) at y = 1.25 k.
	for (let k = 1; k <= 10; k++) at('Act5', solve(yDrawn, k - 1e-6, fly[0], fly[1]), 'tick', {voice: 0});
	for (let k = 1; k <= 8; k++) at('Act5', solve(yDrawn, 1.25 * k - 1e-6, fly[0], fly[1]), 'tick', {voice: 1});
	at('Act5', fly[1], 'reunion');
	at('Act5', CLOCK.start - 0.8, 'chalk', {dur: CLOCK.end - CLOCK.start + 0.6});
	at('Act5', CLOCK.end + 1.6, 'chalk', {dur: 1.6});
	at('Act5', CLOCK.end + 3.8, 'sweep', {dur: 1.2});
	at('Act5', CLOCK.end + 5.2, 'chalk', {dur: MINUS_W.start - CLOCK.end - 5.4});
	at('Act5', MINUS_W.start, 'minus');
	at('Act5', MOST.start, 'swell', {dur: 4});
}

// ---- Act 6: gravity ----------------------------------------------------------
{
	const SHATTER = word('a6.forget', 'trampoline').start + 0.25;
	const CLOCKS = cue('a6.clocks');
	const APPLE_L = cue('a6.apple');
	const STRAIGHTEST = word('a6.follows', 'straightest');
	const BECAUSE = word('a6.follows', 'because');
	const SLOWER = word('a6.follows', 'slower');
	at('Act6', SHATTER, 'glass', {size: 1});
	// Two clocks: the lower one ticks slower (exaggerated, as captioned).
	const c0 = CLOCKS.start - 0.6;
	const c1 = CLOCKS.end + 2.4;
	for (let t = c0 + 0.4; t < c1; t += 0.62) at('Act6', t, 'tick', {voice: 1, gain: 0.55});
	for (let t = c0 + 0.4; t < c1; t += 0.62 / 0.72) at('Act6', t, 'tick', {voice: 2, gain: 0.7});
	at('Act6', APPLE_L.start + 0.5, 'drop');
	at('Act6', STRAIGHTEST.start, 'sweep', {dur: 2});
	at('Act6', BECAUSE.start, 'sweep', {dur: 1.6});
	at('Act6', SLOWER.start - 0.2, 'swell', {dur: 3, tone: 'magenta'});
}

// ---- Act 7: you --------------------------------------------------------------
{
	const THREAD = cue('a7.thread');
	const END = actSeconds('Act7');
	const BIRTH = 1.5;
	const DEATH = 23;
	const MEET_Y = [4.2, 7.4, 9.1, 11.8, 13.6, 16.5, 19.2];
	const y = (t: number) => smooth(remap(t, 7, 13)) * (DEATH - BIRTH) + BIRTH;
	at('Act7', 5, 'shimmer', {dur: 5, pitch: 0});
	MEET_Y.forEach((ym, i) => at('Act7', solve(y, ym, 7, 13), 'meet', {i}));
	at('Act7', THREAD.end + 7.0, 'blink');
	at('Act7', THREAD.end + 8.6, 'title');
	void END;
}

events.sort((a, b) => a.t - b.t);

// Music: a cue sheet of sections and the three crescendos the brief asks for.
const A = (id: string, t: number) => +(startOf[id] + t).toFixed(3);
const music = {
	total: +(f / PREVIEW_FPS).toFixed(3),
	// [time, intensity 0..1]: the score's energy envelope, interpolated.
	energy: [
		[0, 0],
		[A('Act0', 6), 0.18],
		[A('Act0', 14), 0.3],
		[A('Act1', 2), 0.22],
		[A('Act1', 15), 0.3],
		[A('Act1', 22), 0.38],
		[A('Act2', 4), 0.25],
		[A('Act2', 24), 0.42],
		[A('Act2', 32), 0.3],
		[A('Act3', 6), 0.28],
		[A('Act3', cue('a3.spirals').start - 2), 0.45],
		[A('Act3', cue('a3.spirals').start + 1.5), 1.0], // crescendo: the helix
		[A('Act3', cue('a3.spirals').end + 6.5), 0.75],
		[A('Act3', cue('a3.slice').start + 2), 0.35],
		[A('Act3', cue('a3.block').start), 0.4],
		[A('Act3', cue('a3.block').end + 2), 0.55],
		[A('Act4', 2), 0.22],
		[A('Act4', 8), 0.45],
		[A('Act4', cue('a4.nothing').end + 0.5), 0.6],
		[A('Act4', cue('a4.nothing').end + 2.5), 0.3],
		[A('Act4', cue('a4.future').end + 2), 0.45],
		[A('Act5', 3), 0.25],
		[A('Act5', cue('a5.move').end + 0.6), 0.55],
		[A('Act5', cue('a5.move').end + 2.0), 0.95], // crescendo: the reunion
		[A('Act5', cue('a5.move').end + 5.5), 0.45],
		[A('Act5', cue('a5.clock').end), 0.3],
		[A('Act5', word('a5.minus', 'minus').start - 1.5), 0.4],
		[A('Act5', word('a5.minus', 'minus').start + 0.4), 1.0], // crescendo: the minus sign
		[A('Act5', word('a5.minus', 'minus').start + 4.0), 0.55],
		[A('Act5', cue('a5.most').end + 2), 0.6],
		[A('Act6', 1), 0.3],
		[A('Act6', 12), 0.3],
		[A('Act6', 24), 0.45],
		[A('Act6', cue('a6.follows').end + 2), 0.55],
		[A('Act7', 2), 0.25],
		[A('Act7', 9), 0.45],
		[A('Act7', 13), 0.8],
		[A('Act7', cue('a7.thread').end + 3.0), 1.0], // crescendo: the loom
		[A('Act7', cue('a7.thread').end + 6.5), 0.55],
		[A('Act7', cue('a7.thread').end + 7.9), 0.12],
		[A('Act7', actSeconds('Act7') - 0.5), 0.0],
	],
	// Harmony changes: [time, chord index] into the progression in sound.py.
	chords: ACTS.map((a, i) => [A(a.id, 0), i]),
	// Big moments that get a low "bloom" hit under the crescendo.
	hits: [A('Act3', cue('a3.spirals').start + 0.8), A('Act5', cue('a5.move').end + 1.6), A('Act5', word('a5.minus', 'minus').start), A('Act7', cue('a7.thread').end + 2.2)],
};

writeFileSync('timing/sound-events.json', JSON.stringify({events, music}, null, 1));
console.log(`${events.length} sound events, ${music.energy.length} energy points`);
