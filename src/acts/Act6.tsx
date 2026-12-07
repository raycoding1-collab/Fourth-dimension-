import React, {useMemo} from 'react';
import {Stage} from '../three/Stage';
import {Filament} from '../three/Filament';
import {Glow} from '../three/Glow';
import {GlassSheet} from '../three/GlassSheet';
import {Shards} from '../three/Shards';
import {Threads} from '../three/Threads';
import {ActFrame} from '../ui/Frame';
import {Caption, Label} from '../ui/Text';
import {clamp, easeInOut, lerp, remap, smooth, useTime, window4} from '../lib/anim';
import {lerpCam, type CamSpec} from '../lib/camera';
import {useProjector} from '../lib/useProjector';
import {assertTimelike, ticks, type V3} from '../lib/physics';
import {C} from '../theme';
import {actSeconds, cue, word} from '../timing';

// ACT 6: GRAVITY IS BENT TIME.
// Horizontal = height above the ground, vertical = time (two space
// dimensions hidden). The drawing is an exaggerated version of the weak
// field metric  ds^2 = (1 + g x)^2 dt^2 - dx^2.
//  * A clock at height x ticks at rate (1 + g x): lower clocks tick slower,
//    so their beads are farther apart.
//  * The apple's worldline is the exact geodesic of that same metric, so the
//    bending of its path and the clock rates in the picture agree.

const G = 0.0913; // exaggerated (~1e-16 per metre on Earth)
const alpha = (x: number) => 1 + G * x;
const TOP = 12;
const X_LOW = 0.7;
const X_HIGH = 5.0;
const X_APPLE = 3.6;
const T_DROP = 2.5;
const TICK = 0.8;

const clockLine = (x: number): V3[] => Array.from({length: 241}, (_, i) => [x, (i / 240) * TOP, 0] as V3);
const LOW = clockLine(X_LOW);
const HIGH = clockLine(X_HIGH);
const rate = (p: V3) => alpha(p[0]);
const LOW_TICKS = ticks(LOW, TICK, rate);
const HIGH_TICKS = ticks(HIGH, TICK, rate);

// Geodesic of ds^2 = a(x)^2 dt^2 - dx^2 from rest. In coordinate time:
//   d2x/dt2 = -g a(x) (1 - 2 v^2 / a(x)^2)
// (the Newtonian -g for slow motion, plus the small relativistic terms).
const APPLE: V3[] = (() => {
	const pts: V3[] = [];
	let x = X_APPLE;
	let v = 0;
	const dt = 0.001;
	const acc = (xx: number, vv: number) => -G * alpha(xx) * (1 - (2 * vv * vv) / (alpha(xx) * alpha(xx)));
	for (let i = 0; i * dt <= TOP; i++) {
		const t = i * dt;
		if (i % 40 === 0) pts.push([x, t, 0]);
		if (t >= T_DROP) {
			// RK2 (midpoint)
			const a1 = acc(x, v);
			const xm = x + v * dt * 0.5;
			const vm = v + a1 * dt * 0.5;
			x += vm * dt;
			v += acc(xm, vm) * dt;
		}
		if (x <= 0.12) {
			pts.push([0.12, t, 0]);
			break;
		}
	}
	return pts;
})();
assertTimelike(APPLE, 'apple', 0.95);
const IMPACT = APPLE[APPLE.length - 1][1];
const appleX = (t: number) => {
	if (t <= T_DROP) return X_APPLE;
	for (let i = 1; i < APPLE.length; i++) {
		if (APPLE[i][1] >= t) {
			const f = (t - APPLE[i - 1][1]) / (APPLE[i][1] - APPLE[i - 1][1] || 1);
			return lerp(APPLE[i - 1][0], APPLE[i][0], f);
		}
	}
	return APPLE[APPLE.length - 1][0];
};
// The apple's own (free-fall) coordinates: shift each moment so the apple stays put.
const warp = (p: V3, k: number): V3 => [p[0] + k * (X_APPLE - appleX(p[1])), p[1], p[2]];

const SHATTER = word('a6.forget', 'trampoline').start + 0.25;
const EVERYDAY = cue('a6.everyday');
const BENT = cue('a6.time');
const CLOCKS = cue('a6.clocks');
const APPLE_L = cue('a6.apple');
const FOLLOWS = cue('a6.follows');
const STRAIGHTEST = word('a6.follows', 'straightest');
const SPACETIME = word('a6.follows', 'spacetime');
const BECAUSE = word('a6.follows', 'because');
const BENDS = word('a6.follows', 'bends');
const SLOWER = word('a6.follows', 'slower');
const END = actSeconds('Act6');
// The apple's worldline is drawn bottom-up over [A0, A1]; it lets go
// (diagram time T_DROP) just as the narrator says "isn't pulled down".
const A1 = STRAIGHTEST.start - 0.2;
const DROP_AT = APPLE_L.start + 0.5;
const F = 2.5 / 12;
const A0 = (DROP_AT - F * A1) / (1 - F);
const BEAT = {
	tramp: [0, SHATTER],
	shatter: SHATTER,
	diagram: [SHATTER + 0.5, EVERYDAY.start + 2.5],
	clocks: [CLOCKS.start - 0.6, CLOCKS.end + 2.4],
	apple: [A0, A1],
	grid: [STRAIGHTEST.start - 0.4, SPACETIME.end],
	morph: [STRAIGHTEST.start, SPACETIME.end + 0.3],
	unmorph: [BECAUSE.start, BENDS.start + 0.2],
} as const;

// The rubber-sheet cliché (we break it).
const TRAMP = (() => {
	const pos: number[] = [];
	const al: number[] = [];
	const n = 15;
	const S = 4.2;
	const h = (x: number, z: number) => -1.4 * Math.exp(-(x * x + z * z) / 2.2);
	for (let i = 0; i <= n; i++) {
		const c = -S + (2 * S * i) / n;
		for (let k = 0; k < 60; k++) {
			const a = -S + (2 * S * k) / 60;
			const b = -S + (2 * S * (k + 1)) / 60;
			pos.push(a, h(a, c), c, b, h(b, c), c, c, h(c, a), a, c, h(c, b), b);
			al.push(0.5, 0.5, 0.5, 0.5);
		}
	}
	return {positions: new Float32Array(pos), alphas: new Float32Array(al)};
})();
const TRAMP_C: V3 = [2.5, 4.8, 0];

export const Act6: React.FC = () => {
	const t = useTime();
	const camT: CamSpec = {pos: [4, 11.5, 13], target: [2.5, 4.2, 0], fov: 40};
	const camD: CamSpec = {pos: [5.8, 6.9, 22], target: [2.4, 6.0, 0], fov: 40, shiftX: 0.1};
	const cam = lerpCam(camT, camD, easeInOut(remap(t, SHATTER - 0.6, SHATTER + 4.5)));
	const project = useProjector(cam);

	const tramp = 1 - smooth(remap(t, BEAT.shatter, BEAT.shatter + 0.15));
	const diag = smooth(remap(t, ...BEAT.diagram));
	const clockY = TOP * easeInOut(remap(t, ...BEAT.clocks));
	const appleY = lerp(0, TOP, remap(t, BEAT.apple[0], BEAT.apple[1]));
	const grid = smooth(remap(t, ...BEAT.grid));
	const k = easeInOut(remap(t, ...BEAT.morph)) * (1 - easeInOut(remap(t, ...BEAT.unmorph)));

	const w = (pts: V3[]) => (k > 0 ? pts.map((p) => warp(p, k)) : pts);
	const lowW = useMemo(() => w(LOW), [k]);
	const highW = useMemo(() => w(HIGH), [k]);
	const appleW = useMemo(() => w(APPLE), [k]);
	const groundW = useMemo(() => w(clockLine(0)), [k]);
	// Straight lines of the apple's free-fall frame, seen in the lab frame:
	// parallel copies of the apple's own path.
	const gridLines = useMemo(
		() =>
			[-2.4, -1.2, 1.2, 2.4].map((d) =>
				w(
					APPLE.filter((p) => p[1] >= T_DROP - 2.5)
						.map((p) => [p[0] + d, p[1], p[2]] as V3)
						.filter((p) => p[0] > 0.05),
				),
			),
		[k],
	);

	const beads = (list: V3[], key: string, until: number, color: string, mag: number) =>
		list
			.filter((p) => p[1] <= until)
			.map((p, i) => <Glow key={`${key}${i}`} position={warp(p, k)} size={0.55 + 0.4 * Math.exp(-(until - p[1]) * 3)} color={color} intensity={1.2 * diag} core={70} hot={1 - mag * 0.3} />);

	const lowLbl = project(warp([X_LOW, TOP + 0.6, 0], k));
	const highLbl = project(warp([X_HIGH, TOP + 0.6, 0], k));
	const groundLbl = project([-0.3, -0.4, 0]);
	const appleLbl = project(warp([appleX(T_DROP + 5), T_DROP + 5, 0], k));
	const timeLbl = project([-1.6, TOP * 0.7, 0]);
	const heightLbl = project([3, -0.75, 0]);

	return (
		<ActFrame>
			<Stage cam={cam} env={{nebula: 0.6, stars: 0.9, dust: 0.45, dustCenter: [2.5, 6, 0], dustSize: 12, focus: 19, aperture: 1.1, seed: 19}}>
				{/* the cliche */}
				{tramp > 0 ? (
					<group position={TRAMP_C}>
						<Threads positions={TRAMP.positions} alphas={TRAMP.alphas} color={C.white} opacity={tramp * smooth(remap(t, 0, 0.6))} />
						<Glow position={[0, -0.9, 0]} size={1.6} color={C.white} intensity={tramp} core={12} hot={0.4} />
					</group>
				) : null}
				{t > BEAT.shatter
					? [-2.5, 0, 2.5].flatMap((x) =>
							[-2.5, 0, 2.5].map((z) => (
								<Shards
									key={`${x}${z}`}
									origin={[TRAMP_C[0] + x, TRAMP_C[1] - 1.4 * Math.exp(-(x * x + z * z) / 2.2), TRAMP_C[2] + z]}
									t={t - BEAT.shatter}
									count={26}
									seed={Math.round(x * 10 + z * 3 + 50)}
									spread={1.4}
									scale={0.22}
									color={C.white}
									opacity={1 - smooth(remap(t, BEAT.shatter + 1, BEAT.shatter + 3))}
								/>
							)),
						)
					: null}

				{/* Earth's surface: a wall of worldlines, magenta for gravity */}
				<group>
					<GlassSheet position={[-0.06, TOP / 2, 0]} rotation={[0, Math.PI / 2, 0]} size={[3.2, TOP + 1]} tint={C.magenta} edgeColor="#FF7FB0" opacity={diag} edge={0.5} face={1.2} seed={3} />
					<GlassSheet position={[-0.7, TOP / 2, 0]} rotation={[0, Math.PI / 2, 0]} size={[3.2, TOP + 1]} tint={C.magenta} edgeColor="#FF7FB0" opacity={diag * 0.5} edge={0.3} face={0.9} seed={5} />
				</group>
				<Filament points={groundW} color={C.magenta} radius={0.02} halo={0.4} base={diag * 0.8} tip={0} endFade={0.6} />
				{/* gravity's real effect: a gradient of slow time near the ground */}
				{(() => {
					const swell = 1 + 1.6 * (window4(t, BENT.start, BENT.start + 0.4, BENT.end + 0.6, BENT.end + 2) + window4(t, SLOWER.start - 0.2, SLOWER.start + 0.2, SLOWER.end + 0.8, SLOWER.end + 2));
					return [0.25, 0.9, 1.6].map((x, i) => (
					<Filament key={i} points={w(clockLine(x))} color={C.magenta} radius={0.004} halo={0.22} haloRadius={0.45 - i * 0.12} base={diag * (0.25 - i * 0.07) * swell} tip={0} endFade={0.8} />
					));
				})()}
				{/* free-fall coordinates: the apple's own straight lines */}
				{grid > 0 ? gridLines.map((p, i) => <Filament key={`g${i}`} points={p} color={C.magenta} radius={0.005} halo={0.2} base={0.6 * grid} tip={0} endFade={1.2} />) : null}
				{/* clocks */}
				<Filament points={lowW} progress={clockY / TOP} radius={0.02} halo={0.28} base={0.7 * diag} tip={1} endFade={0.5} />
				<Filament points={highW} progress={clockY / TOP} radius={0.02} halo={0.28} base={0.7 * diag} tip={1} endFade={0.5} />
				{beads(LOW_TICKS, 'l', clockY, C.amber, 1)}
				{beads(HIGH_TICKS, 'h', clockY, C.amber, 0)}
				{/* the apple */}
				<Filament points={appleW} progress={clamp(appleY / IMPACT)} radius={0.026} halo={0.4} base={0.95 * diag} tip={1.2} color="#FFC56E" endFade={0.6} />
				{appleY > 0 && appleY < IMPACT + 0.5 ? <Glow position={warp([appleX(Math.min(appleY, IMPACT)), Math.min(appleY, IMPACT), 0], k)} size={0.9} intensity={1.1} core={35} /> : null}
				{appleY >= IMPACT ? <Glow position={warp([0.12, IMPACT, 0], k)} size={1.3} color={C.white} intensity={0.9 * Math.exp(-(appleY - IMPACT) * 0.8) + 0.3} core={30} /> : null}
			</Stage>
			<Label x={highLbl.x} y={highLbl.y} size={14} opacity={diag * 0.85}>
				higher clock
			</Label>
			<Label x={lowLbl.x} y={lowLbl.y} size={14} opacity={diag * 0.85}>
				lower clock
			</Label>
			<Label x={lowLbl.x} y={lowLbl.y} dy={24} size={11} opacity={diag * smooth(remap(t, CLOCKS.start + 1, CLOCKS.end)) * 0.9} color="#FF8DB9">
				ticks slower
			</Label>
			<Label x={groundLbl.x} y={groundLbl.y} size={13} opacity={diag * 0.7} color="#FF8DB9">
				ground
			</Label>
			<Label x={appleLbl.x} y={appleLbl.y} dx={24} align="left" size={13} opacity={smooth(remap(t, DROP_AT, DROP_AT + 1)) * 0.85 * (1 - k)}>
				the apple
			</Label>
			<Label x={appleLbl.x} y={appleLbl.y} dx={24} align="left" size={13} opacity={k * 0.85}>
				straight, in the apple's own coordinates
			</Label>
			<Label x={timeLbl.x} y={timeLbl.y} size={13} opacity={diag * 0.6}>
				time ↑
			</Label>
			<Label x={heightLbl.x} y={heightLbl.y} size={13} opacity={diag * 0.6}>
				height →
			</Label>
			<Caption pos="tl" opacity={window4(t, BEAT.diagram[0], BEAT.diagram[1], END - 2, END - 0.3)} accent={C.magenta}>
				Two dimensions of space hidden: only height is shown.
			</Caption>
			<Caption pos="bl" opacity={window4(t, CLOCKS.start, CLOCKS.start + 1.5, END - 2, END - 0.3)} accent={C.magenta} maxWidth={720}>
				Exaggerated. A clock at Earth's surface runs slow by only about 1 part in a billion compared with one far out in space.
			</Caption>
		</ActFrame>
	);
};
