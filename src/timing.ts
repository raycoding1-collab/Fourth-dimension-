// All scene timing is driven by the narration (timing/narration.json,
// produced by scripts/narrate.py from word-level TTS timing). Acts never
// hard-code when a line is spoken: they ask for cues.
import narration from '../timing/narration.json';

type Word = {w: string; start: number; end: number};
type Line = {id: string; text: string; start: number; end: number; words: Word[]};
type Act = {id: string; start: number; duration: number; lines: Line[]};

const N = narration as unknown as {total: number; acts: Act[]};

/** Style-frame time for each act, as a function of its cues. */
const STILL: Record<string, (c: typeof cue) => number> = {
	Act0: (c) => c('a0.when').end + 4.6,
	Act1: (c) => c('a1.notspace').start + 0.6,
	Act2: (c) => c('a2.time').start,
	Act3: (c) => c('a3.spirals').end + 2.5,
	Act4: (c) => c('a4.nothing').end + 1.6,
	Act5: (c) => c('a5.minus').end + 0.8,
	Act6: (c) => c('a6.follows').start + 5.5,
	Act7: (c) => c('a7.thread').start + 0.6,
};

const TITLES: Record<string, string> = {
	Act0: 'Cold open',
	Act1: 'Climbing the dimensions',
	Act2: 'The Flatlanders',
	Act3: "Our block, and whose 'now'?",
	Act4: 'The cosmic speed limit',
	Act5: 'The strange geometry of time',
	Act6: 'Gravity is bent time',
	Act7: 'You',
};

const LINES: Record<string, Line> = {};
for (const a of N.acts) for (const l of a.lines) LINES[l.id] = l;

/** A narration line's start/end, in seconds from the start of its act. */
export function cue(id: string): {start: number; end: number} {
	const l = LINES[id];
	if (!l) throw new Error(`unknown cue ${id}`);
	return {start: l.start, end: l.end};
}

/** When a given word of a line is spoken (seconds from act start). */
export function word(id: string, w: string): {start: number; end: number} {
	const l = LINES[id];
	const hit = l?.words.find((x) => x.w.toLowerCase() === w.toLowerCase());
	if (!hit) throw new Error(`word "${w}" not in cue ${id}`);
	return {start: hit.start, end: hit.end};
}

export const ACTS = N.acts.map((a) => ({id: a.id, title: TITLES[a.id], seconds: a.duration, start: a.start, still: STILL[a.id](cue)}));
export const FILM_SECONDS = N.total;
export type ActId = (typeof ACTS)[number]['id'];
export const actSeconds = (id: string) => ACTS.find((a) => a.id === id)!.seconds;
export const PREVIEW_FPS = 30;
