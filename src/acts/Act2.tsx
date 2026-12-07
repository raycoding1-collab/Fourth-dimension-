import React, {useMemo} from 'react';
import {Stage} from '../three/Stage';
import {Filament} from '../three/Filament';
import {Glow} from '../three/Glow';
import {GlassSheet} from '../three/GlassSheet';
import {ActFrame} from '../ui/Frame';
import {Label} from '../ui/Text';
import {clamp, easeInOut, remap, settle, smooth, useTime} from '../lib/anim';
import {lerpCam, type CamSpec} from '../lib/camera';
import {useProjector} from '../lib/useProjector';
import {assertTimelike, worldline, type V3} from '../lib/physics';
import {noise1} from '../lib/random';
import {C} from '../theme';
import {actSeconds, cue} from '../timing';

// ACT 2: THE FLATLANDERS. A 2D creature on the pond's surface. Each moment
// is one glass sheet; stacked, its whole history is one spiraling filament.

const W = 4.2; // sheet width
const H = 18; // block height (flatland time)
const N = 54; // sheets (moments)
const DT = H / N;

const nA = noise1(5);
const nB = noise1(9);
// The flat firefly's wander: a drifting spiral. Speed stays below 0.8,
// so its worldline never tilts past ~35 degrees (guardrail 2).
const pos2d = (t: number): [number, number] => {
	const a = 0.85 * t + 0.12 * nA(t * 0.3);
	const r = 0.72 + 0.12 * nB(t * 0.25);
	return [r * Math.cos(a), r * Math.sin(a)];
};
const WL: V3[] = assertTimelike(worldline(pos2d, 0, H, 700), 'flatlander', 0.85);

const SHEET = cue('a2.sheet');
const STACK = cue('a2.stack');
const TIME = cue('a2.time');
const US = cue('a2.us');
const END = actSeconds('Act2');
const BEAT = {
	topdown: [0, SHEET.start],
	tilt: [SHEET.start - 0.4, SHEET.end + 1.6],
	stack: [STACK.start - 0.3, TIME.start - 0.6],
	pull: [TIME.start - 1.2, US.start + 0.5],
	out: [US.end, END],
} as const;

// Sheets arrive faster and faster: the k-th sheet lands at time T(k).
const landTime = (k: number) => BEAT.stack[0] + (BEAT.stack[1] - BEAT.stack[0]) * Math.pow(k / N, 0.62);

export const Act2: React.FC = () => {
	const t = useTime();

	// Camera: top-down onto the pond -> tilt to reveal sheets -> crane up with
	// the stack -> pull back outside the block.
	const top: CamSpec = {pos: [0.01, 9.5, 0.01], target: [0, 0, 0], fov: 38};
	const tilt: CamSpec = {pos: [7, 5.2, 8], target: [0, 1.2, 0], fov: 38};
	const high: CamSpec = {pos: [10, 15, 12], target: [0, 9, 0], fov: 40};
	const out: CamSpec = {pos: [19, 14.5, 24], target: [0, 8.6, 0], fov: 40, shiftX: -0.04};
	let cam = top;
	if (t < BEAT.tilt[0]) cam = top;
	else if (t < BEAT.tilt[1]) cam = lerpCam(top, tilt, easeInOut(remap(t, ...BEAT.tilt)));
	else if (t < BEAT.pull[0]) cam = lerpCam(tilt, high, easeInOut(remap(t, BEAT.stack[0] + 2, BEAT.stack[1])));
	else cam = lerpCam(high, out, easeInOut(remap(t, ...BEAT.pull)));
	const project = useProjector(cam);

	// How many sheets have landed, and how high the worldline reaches.
	let landed = 0;
	for (let k = 1; k <= N; k++) if (t >= landTime(k)) landed = k;
	const nowFlat = t < BEAT.stack[0] ? (t / BEAT.stack[0]) * 2.0 : 0;
	const top_t = t < BEAT.stack[0] ? 0 : Math.min(H, landed * DT + clamp((t - landTime(landed)) / Math.max(0.05, landTime(landed + 1) - landTime(landed))) * DT);
	const progress = top_t / H;

	// While still flat: the creature wanders on the single sheet.
	const flatPos = pos2d(nowFlat);
	const head: V3 = t < BEAT.stack[0] ? [flatPos[0], 0, flatPos[1]] : (() => {
		const [x, z] = pos2d(top_t);
		return [x, top_t, z];
	})();

	const flatTrail = useMemo(() => worldline(pos2d, 0, 2.0, 120).map(([x, , z]) => [x, 0.002, z] as V3), []);
	const flatProg = t < BEAT.stack[0] ? nowFlat / 2.0 : 0;

	const sheets: React.ReactNode[] = [];
	for (let k = 0; k <= Math.min(landed, N); k++) {
		const age = t - landTime(k);
		const s = k === 0 ? 1 : settle(clamp(age / 0.7));
		const y = k * DT + (1 - s) * 0.5;
		const isTop = k === landed;
		const [gx, gz] = pos2d(k * DT);
		sheets.push(
			<React.Fragment key={k}>
				<GlassSheet
					position={[0, y, 0]}
					size={[W, W]}
					opacity={k === 0 ? 1 : clamp(age / 0.25)}
					edge={isTop ? 0.9 : 0.42}
					face={k === 0 ? 1.4 : isTop ? 0.9 : 0.42}
					tint={k === 0 ? '#9FB2FF' : '#B9C8FF'}
					seed={k * 1.7}
					sheenPos={2 + Math.sin(k * 0.7) * 1.5}
				/>
				{k > 0 ? <Glow position={[gx, k * DT, gz]} size={0.28} intensity={0.55 * clamp(age / 0.3)} core={60} hot={0.6} /> : null}
			</React.Fragment>,
		);
	}

	const axesOn = smooth(remap(t, BEAT.pull[0], BEAT.pull[0] + 3));
	const tl = project([W / 2 + 0.5, H * 0.55, -W / 2]);
	const sx = project([0, -0.35, W / 2 + 0.45]);
	const sz = project([W / 2 + 0.45, -0.35, 0]);
	const fade = 1 - smooth(remap(t, ...BEAT.out));

	return (
		<ActFrame>
			<Stage cam={cam} env={{nebula: 0.55, stars: 0.8, dust: 0.45, dustCenter: [0, 7, 0], dustSize: 13, focus: 26, aperture: 1.1, seed: 7}}>
				{sheets}
				{t < BEAT.stack[0] + 1 ? (
					<Filament points={flatTrail} progress={flatProg} start={Math.max(0, flatProg - 0.35)} radius={0.02} base={0.6} tip={0.8} opacity={1 - smooth(remap(t, BEAT.stack[0], BEAT.stack[0] + 1))} />
				) : null}
				<Filament points={WL} progress={progress} radius={0.03} halo={0.5} base={1} tip={1.2} opacity={fade} />
				<Glow position={head} size={0.75} intensity={1.2 * fade} core={45} />
				{/* the time axis */}
				<Filament
					points={[
						[W / 2 + 0.5, 0, -W / 2],
						[W / 2 + 0.5, H + 0.6, -W / 2],
					]}
					color={C.white}
					radius={0.008}
					halo={0.2}
					base={0.6}
					progress={axesOn}
					opacity={axesOn * fade}
				/>
				<Glow position={[W / 2 + 0.5, H + 0.6, -W / 2]} size={0.25} color={C.white} intensity={axesOn * 0.7 * fade} />
			</Stage>
			<Label x={tl.x} y={tl.y} align="left" dx={22} size={17} opacity={axesOn * 0.85 * fade}>
				time ↑
			</Label>
			<Label x={sx.x} y={sx.y} size={14} opacity={axesOn * 0.6 * fade}>
				space
			</Label>
			<Label x={sz.x} y={sz.y} size={14} opacity={axesOn * 0.6 * fade}>
				space
			</Label>
		</ActFrame>
	);
};
