import React, {useMemo} from 'react';
import {getInputProps} from 'remotion';
import {Stage} from '../three/Stage';
import {Filament} from '../three/Filament';
import {Glow} from '../three/Glow';
import {GlassSheet} from '../three/GlassSheet';
import {ActFrame} from '../ui/Frame';
import {Caption, Label} from '../ui/Text';
import {clamp, easeInOut, lerp, remap, smooth, useTime, window4} from '../lib/anim';
import {lerpCam, type CamSpec} from '../lib/camera';
import {useProjector} from '../lib/useProjector';
import {assertTimelike, worldline, type V3} from '../lib/physics';
import {mulberry32} from '../lib/random';
import {C} from '../theme';
import {actSeconds, cue} from '../timing';

// ACT 3: OUR BLOCK, AND WHOSE 'NOW'?
// One space dimension hidden. The Sun is a straight column; Earth's orbit
// is a helix wound around it. NOW is one slice. Someone moving past slices
// the block at a different angle.

const Y0 = -90;
const Y1 = 46;
const R = 1.5;
// Drawn speed 0.8: steep enough to read as a helix, but never past 45 deg
// (guardrail 2). The real helix is ~32,000x taller than it is wide.
const OMEGA = 0.8 / R;
const earth = (y: number): [number, number] => [R * Math.cos(OMEGA * y), -R * Math.sin(OMEGA * y)];
const HELIX: V3[] = assertTimelike(worldline(earth, Y0, Y1, 4000), 'earth', 0.81);
const SUN: V3[] = [
	[0, Y0, 0],
	[0, Y1, 0],
];
const frac = (y: number) => clamp((y - Y0) / (Y1 - Y0));
const RING: V3[] = Array.from({length: 129}, (_, i) => {
	const a = (i / 128) * Math.PI * 2;
	return [R * Math.cos(a), 0, R * Math.sin(a)];
});

// Simultaneity beat geometry (c = 1).
const MX = 9; // where the two observers meet (x)
const V = 0.45; // relative speed: their NOW tilts with slope V
const THETA = Math.atan(V);
// Distant years sink into the dark.
const DEPTH: [number, number, number] = [30, 95, 0.75];

const CIRCLES = cue('a3.circles');
const SPIRALS = cue('a3.spirals');
const SLICE = cue('a3.slice');
const NOWL = cue('a3.now');
const MOVING = cue('a3.moving');
const HOLDS = cue('a3.holds');
const NEITHER = cue('a3.neither');
const BLOCKL = cue('a3.block');
const END = actSeconds('Act3');
const BEAT = {
	top: [0, 3.2],
	tilt: [3.2, CIRCLES.start],
	dolly: [CIRCLES.start - 0.3, SPIRALS.end + 3.5],
	glide: [SLICE.start - 0.3, NOWL.end + 2.8],
	sim: [MOVING.start - 1.8, NEITHER.end + 1.2],
	block: [BLOCKL.start - 0.6, END],
	observers: [MOVING.start - 0.2, MOVING.end],
	fan: [HOLDS.start - 0.6, HOLDS.end + 0.6],
} as const;

export const Act3: React.FC = () => {
	const t = useTime();

	// NOW: the present slice drifts upward all act long, faster in the glide.
	const now = lerp(-2, 3, remap(t, 0, BEAT.dolly[1])) + 11 * easeInOut(remap(t, ...BEAT.glide)) + 1.2 * remap(t, BEAT.glide[1], END);
	const yM = now; // the meeting event sits on our NOW during the beat

	const camTop: CamSpec = {pos: [0.01, now + 9, 0.01], target: [0, now, 0], fov: 36};
	const camClose: CamSpec = {pos: [5.5, now + 2, 6.5], target: [0, now - 0.5, 0], fov: 38};
	// The money shot: from above the present, looking down the helix into the past.
	const camWide: CamSpec = (getInputProps() as {cam3?: CamSpec}).cam3 ?? {pos: [10.5, now + 19, 13.5], target: [0, now - 16, 0], fov: 46, shiftY: -0.14};
	const camGlide: CamSpec = {pos: [17, now + 6, 23], target: [0, now - 5, 0], fov: 44};
	const camSim: CamSpec = {pos: [MX + 1, yM + 3.5, 15], target: [MX - 1.5, yM + 0.3, 0], fov: 40};
	const camBlock: CamSpec = {pos: [26, now - 6, 44], target: [4, now - 2, 0], fov: 42};
	let cam: CamSpec;
	if (t < BEAT.tilt[0]) cam = camTop;
	else if (t < BEAT.tilt[1]) cam = lerpCam(camTop, camClose, easeInOut(remap(t, ...BEAT.tilt)));
	else if (t < BEAT.dolly[1]) cam = lerpCam(camClose, camWide, easeInOut(remap(t, ...BEAT.dolly)));
	else if (t < BEAT.glide[1]) cam = lerpCam(camWide, camGlide, easeInOut(remap(t, ...BEAT.glide)));
	else if (t < BEAT.sim[1]) cam = lerpCam(camGlide, camSim, easeInOut(remap(t, BEAT.sim[0], BEAT.observers[1])));
	else cam = lerpCam(camSim, camBlock, easeInOut(remap(t, ...BEAT.block)));
	const project = useProjector(cam);

	// Reveal of the block outward from NOW (into past and future).
	const reveal = 0.6 + 80 * Math.pow(easeInOut(remap(t, BEAT.tilt[0] + 1, BEAT.dolly[1])), 1.6);
	const lo = frac(now - reveal);
	const hi = frac(now + reveal * 0.8);
	const past = frac(now);
	const simOn = window4(t, BEAT.sim[0] + 0.5, BEAT.observers[0] + 0.5, BEAT.block[0] + 3, END - 0.5);
	const helixDim = 1 - 0.55 * simOn;

	const [ex, ez] = earth(now);
	const fan = easeInOut(remap(t, ...BEAT.fan));
	const tilt = THETA * fan;

	// Events scattered through the block near the meeting point.
	const events = useMemo(() => {
		const r = mulberry32(31);
		const ours: V3[] = [];
		const theirs: V3[] = [];
		const other: V3[] = [];
		for (let i = 0; i < 7; i++) ours.push([MX - 5 + r() * 9, 0, -3 + r() * 6]);
		for (let i = 0; i < 7; i++) {
			const x = MX - 5 + r() * 9;
			theirs.push([x, V * (x - MX), -3 + r() * 6]);
		}
		for (let i = 0; i < 26; i++) other.push([MX - 6 + r() * 11, (r() - 0.5) * 7, -3.5 + r() * 7]);
		return {ours, theirs, other};
	}, []);

	const you: V3[] = [
		[MX, yM - 6, 0],
		[MX, yM + 6, 0],
	];
	const them: V3[] = assertTimelike(
		[
			[MX - 6 * V, yM - 6, 0],
			[MX + 6 * V, yM + 6, 0],
		],
		'moving observer',
	);
	const meet = project([MX, yM, 0]);
	const lblYou = project([MX, yM + 5.4, 0]);
	const lblThem = project([MX + 5.4 * V, yM + 5.4, 0]);
	const lblNow = project([MX - 3.2, yM, 3]);
	const lblTheirNow = project([MX + 4.5, yM + V * 4.5, 3]);
	const capHidden = window4(t, 0.6, 2.2, END - 3, END - 0.5);
	const capScale = window4(t, SPIRALS.start, SPIRALS.start + 1.5, BEAT.glide[0] + 2, BEAT.glide[0] + 4);
	const nowLbl = project([R + 2.6, now, -2.6]);

	return (
		<ActFrame>
			<Stage cam={cam} env={{nebula: 0.9, stars: 1, dust: 0.5, dustCenter: [0, now, 0], dustSize: 18, focus: 24, aperture: 1.2, seed: 11}}>
				<Filament points={SUN} start={lo} progress={Math.min(past, hi)} radius={0.07} haloRadius={0.45} halo={0.45} base={1.1 * helixDim} tip={0} color="#FFD49A" endFade={6} fade={DEPTH} />
				<Filament points={SUN} start={past} progress={hi} radius={0.05} haloRadius={0.3} halo={0.3} base={0.4 * helixDim} tip={0} color="#FFD49A" endFade={6} fade={DEPTH} />
				<Filament points={HELIX} start={lo} progress={Math.min(past, hi)} radius={0.04} haloRadius={0.26} halo={0.45} base={helixDim} tip={0} endFade={8} fade={DEPTH} />
				<Filament points={HELIX} start={past} progress={hi} radius={0.03} haloRadius={0.18} halo={0.25} base={0.3 * helixDim} tip={0} endFade={8} fade={DEPTH} />
				<Glow position={[0, now, 0]} size={2.4} color="#FFD49A" intensity={1.1 * helixDim} core={22} />
				<Glow position={[ex, now, ez]} size={1.25} color={C.white} intensity={1.2 * helixDim} core={40} />
				{/* Earth's orbit, as it is NOW: a ring on the present slice */}
				<group position={[0, now, 0]}>
					<Filament points={RING} color={C.white} radius={0.008} halo={0.2} base={0.45 * helixDim} tip={0} />
				</group>
				{/* NOW */}
				<GlassSheet position={[MX * 0.4 * simOn, now, 0]} size={[8 + 18 * simOn, 8 + 2 * simOn]} tint={C.white} edgeColor={C.white} edge={0.8 + 0.3 * simOn} face={0.75 + 0.6 * simOn} edgeW={0.04} seed={2} sheenPos={4} />
				{/* the simultaneity beat */}
				{simOn > 0 ? (
					<>
						<Filament points={you} radius={0.035} base={simOn} progress={smooth(remap(t, BEAT.observers[0], BEAT.observers[0] + 2.5))} />
						<Filament points={them} radius={0.035} base={simOn} progress={smooth(remap(t, BEAT.observers[0] + 1.2, BEAT.observers[1]))} />
						<Glow position={[MX, yM, 0]} size={0.9} color={C.white} intensity={simOn * (0.8 + 0.5 * Math.exp(-Math.pow(t - BEAT.fan[0], 2)))} />
						<group position={[MX, yM, 0]} rotation={[0, 0, tilt]}>
							<GlassSheet position={[0, 0, 0]} size={[13, 8]} tint="#FFE2B8" edgeColor="#FFE2B8" edge={1.0 * simOn * fan} face={1.3 * simOn * fan} edgeW={0.04} seed={6} opacity={fan > 0 ? 1 : 0} />
						</group>
						{events.ours.map((p, i) => (
							<Glow key={`o${i}`} position={[p[0], yM, p[2]]} size={0.45} color={C.white} intensity={simOn * (0.35 + 0.65 * (1 - fan * 0.4))} core={60} />
						))}
						{events.theirs.map((p, i) => (
							<Glow key={`t${i}`} position={[p[0], yM + V * (p[0] - MX), p[2]]} size={0.45} color={C.amber} intensity={simOn * (0.3 + 0.7 * fan)} core={60} />
						))}
						{events.other.map((p, i) => (
							<Glow key={`e${i}`} position={[p[0], yM + p[1], p[2]]} size={0.3} color={C.cyan} intensity={simOn * 0.3} core={70} hot={0.3} />
						))}
					</>
				) : null}
			</Stage>
			<Label x={nowLbl.x} y={nowLbl.y} size={18} weight={500} tracking={0.4} opacity={window4(t, NOWL.start - 0.3, NOWL.start + 0.6, BEAT.glide[1] - 1, BEAT.glide[1])} glow={C.white} align="left">
				now
			</Label>
			<Label x={lblYou.x} y={lblYou.y} size={14} opacity={simOn * 0.85} dy={-16} dx={-14} align="right">
				you
			</Label>
			<Label x={lblThem.x} y={lblThem.y} size={14} opacity={simOn * 0.85} dy={-16} dx={14} align="left">
				someone moving past
			</Label>
			<Label x={lblNow.x} y={lblNow.y} size={14} opacity={simOn * 0.85} align="right" color={C.white}>
				your now
			</Label>
			<Label x={lblTheirNow.x} y={lblTheirNow.y} size={14} opacity={simOn * fan * 0.85} align="left" dx={10} color="#FFE2B8">
				their now
			</Label>
			<Label x={meet.x} y={meet.y} size={12} opacity={simOn * window4(t, BEAT.observers[1] - 0.5, BEAT.observers[1] + 0.5, BEAT.fan[1], BEAT.fan[1] + 1.5) * 0.7} dy={30} dx={22} align="left">
				where they meet
			</Label>
			<Caption pos="tl" opacity={capHidden}>
				One dimension of space hidden, so we can see time.
			</Caption>
			<Caption pos="bl" opacity={capScale} maxWidth={620}>
				Not to scale. At true scale, each turn would be 1 light-year tall and only ~16 light-minutes across: an almost perfectly straight thread.
			</Caption>
		</ActFrame>
	);
};
