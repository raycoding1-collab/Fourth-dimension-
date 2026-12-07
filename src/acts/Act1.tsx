import React from 'react';
import {Stage} from '../three/Stage';
import {Filament} from '../three/Filament';
import {Glow} from '../three/Glow';
import {GlassSheet} from '../three/GlassSheet';
import {ActFrame, useUnit} from '../ui/Frame';
import {Label} from '../ui/Text';
import {easeInOut, remap, settle, smooth, useTime, window4} from '../lib/anim';
import {noise1} from '../lib/random';
import {useProjector} from '../lib/useProjector';
import type {CamSpec} from '../lib/camera';
import type {V3} from '../lib/physics';
import {C, FONT} from '../theme';
import {actSeconds, cue} from '../timing';

// ACT 1: CLIMBING THE DIMENSIONS.
// Point -> line -> square -> cube, each extrusion leaving a stroboscopic
// ghost trail. Then the cube tries to extrude once more, and shudders:
// there is no new direction in space to go.

// Each extrusion lands on the words that name its direction.
const LR = cue('a1.lr');
const FB = cue('a1.fb');
const UD = cue('a1.ud');
const FOURTH = cue('a1.fourth');
const POINT = cue('a1.point');
const TRAVEL = cue('a1.travel');
const BEAT = {
	point: [0.4, 2.4],
	line: [LR.start - 0.2, LR.end + 1.3],
	square: [FB.start - 0.2, FB.end + 1.5],
	cube: [UD.start - 0.2, UD.end + 2.0],
	shudder: [FOURTH.start + 0.2, POINT.end + 0.4],
	time: [TRAVEL.start + 0.3, TRAVEL.end],
} as const;

const S = 1; // half side
const P0: V3 = [-S, -S, S];

const NOISE = [11, 23, 37, 41, 53, 67].map((s) => noise1(s));

const seg = (a: V3, b: V3): V3[] => [a, b];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export const Act1: React.FC = () => {
	const t = useTime();
	const u = useUnit();

	const kx = easeInOut(remap(t, ...BEAT.line)) * 2 * S;
	const kz = easeInOut(remap(t, ...BEAT.square)) * 2 * S;
	const ky = easeInOut(remap(t, ...BEAT.cube)) * 2 * S;

	// Slow orbit; a slight push-in when the cube struggles.
	// One slow orbit around the growing figure; the camera leans in while
	// the cube struggles, then eases back.
	const orbit = 0.25 + 0.75 * easeInOut(remap(t, 0, BEAT.cube[1] + 2)) + 0.012 * t;
	const dist = 11.5 - 2.6 * easeInOut(remap(t, 0, BEAT.cube[1])) - 1.3 * smooth(remap(t, BEAT.shudder[0] - 1, BEAT.shudder[0] + 3)) + 1.6 * smooth(remap(t, BEAT.shudder[1], BEAT.time[1] + 1));
	const cam: CamSpec = {
		pos: [Math.sin(orbit) * dist, 2.2 + 1.6 * easeInOut(remap(t, 0, BEAT.cube[1])), Math.cos(orbit) * dist],
		target: [-1.1, -0.15, 0],
		fov: 34,
		shiftX: 0,
	};
	const project = useProjector(cam);

	// The shudder: the whole figure tries to move in "new" directions and can't.
	const sh = window4(t, BEAT.shudder[0], BEAT.shudder[0] + 1.2, BEAT.shudder[1] - 1.5, BEAT.shudder[1]);
	const jit = (i: number) => (NOISE[i % 6](t * 9 + i * 3.1) * 0.5 + NOISE[(i + 2) % 6](t * 23 + i) * 0.25) * sh;
	const flick = 1 - sh * 0.35 * (0.5 + 0.5 * NOISE[5](t * 31));

	// Vertices of the growing figure.
	const corner = (x: number, y: number, z: number): V3 => [P0[0] + x * kx, P0[1] + y * ky, P0[2] - z * kz];
	const edges: [V3, V3][] = [];
	if (t > BEAT.line[0]) edges.push([corner(0, 0, 0), corner(1, 0, 0)]);
	if (t > BEAT.square[0]) edges.push([corner(0, 0, 1), corner(1, 0, 1)], [corner(0, 0, 0), corner(0, 0, 1)], [corner(1, 0, 0), corner(1, 0, 1)]);
	if (t > BEAT.cube[0]) {
		edges.push(
			[corner(0, 1, 0), corner(1, 1, 0)],
			[corner(0, 1, 1), corner(1, 1, 1)],
			[corner(0, 1, 0), corner(0, 1, 1)],
			[corner(1, 1, 0), corner(1, 1, 1)],
		);
		for (const [x, z] of [[0, 0], [1, 0], [0, 1], [1, 1]]) edges.push([corner(x, 0, z), corner(x, 1, z)]);
	}

	// Ghost trails: stroboscopic copies left behind by each extrusion.
	const ghosts: React.ReactNode[] = [];
	const N = 7;
	for (let i = 1; i < N; i++) {
		const f = i / N;
		if (t > BEAT.line[0] && f * 2 * S < kx) {
			ghosts.push(<Glow key={`gp${i}`} position={[P0[0] + f * 2 * S, P0[1], P0[2]]} size={0.25} color={C.white} intensity={0.25 * (1 - f * 0.5)} hot={0.3} />);
		}
		if (t > BEAT.square[0] && f * 2 * S < kz) {
			ghosts.push(
				<Filament key={`gl${i}`} points={seg([P0[0], P0[1], P0[2] - f * 2 * S], [P0[0] + 2 * S, P0[1], P0[2] - f * 2 * S])} color={C.white} radius={0.006} halo={0.15} base={0.35} tip={0} />,
			);
		}
		if (t > BEAT.cube[0] && f * 2 * S < ky) {
			ghosts.push(<GlassSheet key={`gs${i}`} position={[0, P0[1] + f * 2 * S, 0]} size={[2 * S, 2 * S]} opacity={0.55} edge={0.35} face={0.25} seed={i} />);
		}
	}

	// Copies of the cube trying to step into a direction that isn't there.
	const tries: React.ReactNode[] = [];
	if (sh > 0) {
		for (let c = 0; c < 4; c++) {
			const off: V3 = [jit(c) * 0.5, jit(c + 1) * 0.35, jit(c + 2) * 0.5];
			const col = c % 2 ? C.cyan : C.amber;
			edges.forEach(([a, b], j) =>
				tries.push(<Filament key={`t${c}-${j}`} points={seg(add(a, off), add(b, off))} color={col} radius={0.007} halo={0.16} base={0.32 * sh} tip={0} endFade={0.01} />),
			);
		}
	}

	const axisAt = [BEAT.line[0], BEAT.square[0], BEAT.cube[0]];
	const axesOn = 1 - 0.55 * smooth(remap(t, BEAT.time[0], BEAT.time[0] + 2));
	const AX = 1.7;
	const o: V3 = [-S - 2.4, -S, S + 0.2];
	const axes: {dir: V3; label: string}[] = [
		{dir: [1, 0, 0], label: 'left · right'},
		{dir: [0, 0, -1], label: 'forward · back'},
		{dir: [0, 1, 0], label: 'up · down'},
	];
	// The fourth arrow flickers in and breaks apart.
	const fourth = sh * (0.7 + 0.3 * NOISE[4](t * 40)) * (NOISE[3](t * 6) > -0.55 ? 1 : 0.15);
	const d4: V3 = [-0.62, 0.55, 0.56];
	const pieces = [0, 0.22, 0.46, 0.7].map((a, i) => {
		const b = a + 0.14;
		const wob = jit(i + 7) * 0.5;
		return seg(
			[o[0] + d4[0] * a * AX + wob, o[1] + d4[1] * a * AX, o[2] + d4[2] * a * AX - wob],
			[o[0] + d4[0] * b * AX + wob, o[1] + d4[1] * b * AX + wob * 0.5, o[2] + d4[2] * b * AX],
		);
	});

	const stage = ['point', 'line', 'square', 'cube', '?'];
	const active = t < BEAT.line[0] ? 0 : t < BEAT.square[0] ? 1 : t < BEAT.cube[0] ? 2 : t < BEAT.shudder[0] ? 3 : 4;
	// "You can only travel along it": the ? becomes time, which is not drawn
	// as an arrow in space (guardrail 6). Instead the cube's clock pulses.
	const timeOn = smooth(remap(t, ...BEAT.time));
	const pulse = timeOn * Math.pow(0.5 + 0.5 * Math.cos((t - BEAT.time[0]) * Math.PI * 2 * 0.75), 6);
	const tip = project([o[0] + d4[0] * AX * 0.9, o[1] + d4[1] * AX * 0.9, o[2] + d4[2] * AX * 0.9]);

	return (
		<ActFrame>
			<Stage cam={cam} env={{nebula: 0.7, stars: 0.9, dust: 0.55, dustSize: 9, focus: Math.max(4, dist - 1), aperture: 1.2, seed: 5}}>
				<Glow position={[0, 0, 0]} size={5.5} color={C.amber} intensity={0.35 * pulse} core={6} hot={0} />
				<Glow position={P0} size={0.6} color={C.white} intensity={smooth(remap(t, ...BEAT.point)) * (t > BEAT.cube[1] ? 0.4 : 1) * flick} core={45} />
				{ghosts}
				{edges.map(([a, b], i) => (
					<Filament key={i} points={seg(a, b)} color={C.white} radius={0.011} halo={0.3} base={0.85 * flick} tip={0} endFade={0.01} />
				))}
				{t > BEAT.cube[0]
					? [
							<GlassSheet key="top" position={[0, P0[1] + ky, 0]} size={[2 * S, 2 * S]} opacity={0.9 * flick} edge={0} face={0.9} seed={9} />,
							<GlassSheet key="bot" position={[0, P0[1], 0]} size={[2 * S, 2 * S]} opacity={0.9} edge={0} face={0.9} seed={3} />,
							<GlassSheet key="f" position={[0, P0[1] + ky / 2, S]} rotation={[0, 0, 0]} size={[2 * S, Math.max(0.001, ky)]} opacity={0.7 * flick} edge={0} face={0.8} seed={5} />,
							<GlassSheet key="r" position={[S, P0[1] + ky / 2, 0]} rotation={[0, Math.PI / 2, 0]} size={[2 * S, Math.max(0.001, ky)]} opacity={0.7 * flick} edge={0} face={0.8} seed={7} />,
						]
					: null}
				{t > BEAT.square[0] && t <= BEAT.cube[0] ? <GlassSheet position={[P0[0] + kx / 2, P0[1], P0[2] - kz / 2]} size={[Math.max(0.001, kx), Math.max(0.001, kz)]} opacity={settle(remap(t, BEAT.square[0], BEAT.square[1]))} /> : null}
				{tries}
				{axesOn > 0
					? axes.map((a, i) => (
							<React.Fragment key={i}>
								<Filament
									points={seg(o, [o[0] + a.dir[0] * AX, o[1] + a.dir[1] * AX, o[2] + a.dir[2] * AX])}
									color={C.white}
									radius={0.008}
									halo={0.25}
									base={0.7}
									progress={smooth(remap(t, axisAt[i], axisAt[i] + 1.4))}
									opacity={axesOn * (t > axisAt[i] ? 1 : 0)}
								/>
								<Glow position={[o[0] + a.dir[0] * AX, o[1] + a.dir[1] * AX, o[2] + a.dir[2] * AX]} size={0.22} color={C.white} intensity={axesOn * 0.8 * smooth(remap(t, axisAt[i] + 1, axisAt[i] + 1.4))} />
							</React.Fragment>
						))
					: null}
				{fourth > 0.05 ? pieces.map((p, i) => <Filament key={`f${i}`} points={p} color={C.white} radius={0.011} halo={0.45} base={1.3 * fourth} tip={0} endFade={0.02} />) : null}
			</Stage>
			{axes.map((a, i) => {
				const p = project([o[0] + a.dir[0] * (AX + 0.35), o[1] + a.dir[1] * (AX + 0.3), o[2] + a.dir[2] * (AX + 0.35)]);
				return (
					<Label key={i} x={p.x} y={p.y} size={15} weight={400} opacity={axesOn * 0.8 * smooth(remap(t, axisAt[i] + 0.6, axisAt[i] + 1.4))}>
						{a.label}
					</Label>
				);
			})}
			<Label x={tip.x} y={tip.y} size={34} weight={200} opacity={fourth * 0.9} dx={-20} dy={-20} glow={C.white}>
				?
			</Label>
			{/* the dimension ladder */}
			<div
				style={{
					position: 'absolute',
					left: 0,
					right: 0,
					bottom: 80 * u,
					display: 'flex',
					justifyContent: 'center',
					gap: 54 * u,
					fontFamily: FONT,
					fontSize: 15 * u,
					letterSpacing: '0.32em',
					textTransform: 'uppercase',
					color: C.white,
					opacity: smooth(remap(t, 1, 3)) * (1 - smooth(remap(t, actSeconds('Act1') - 1.5, actSeconds('Act1')))),
				}}
			>
				{stage.map((s, i) => (
					<span
						key={s}
						style={{
							opacity: i === active ? (i === 4 ? 0.6 + 0.4 * fourth : 0.95) : i < active ? 0.5 : 0.18,
							fontWeight: i === active ? 400 : 300,
							textShadow: i === active ? `0 0 ${12 * u}px rgba(244,241,234,0.6)` : undefined,
						}}
					>
						{i < 4 ? (
							`${i}D ${s}`
						) : (
							<span style={{position: 'relative'}}>
								<span style={{opacity: 1 - timeOn}}>?</span>
								<span style={{position: 'absolute', left: 0, top: 0, opacity: timeOn, color: C.amber, whiteSpace: 'nowrap'}}>time · not a direction in space</span>
							</span>
						)}
					</span>
				))}
			</div>
		</ActFrame>
	);
};
