import React, {useMemo} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {Stage} from '../three/Stage';
import {Filament} from '../three/Filament';
import {Glow} from '../three/Glow';
import {GlassSheet} from '../three/GlassSheet';
import {Threads} from '../three/Threads';
import {ActFrame, Backdrop, useUnit} from '../ui/Frame';
import {easeInOut, lerp, remap, smooth, useTime, window4} from '../lib/anim';
import {lerpCam, type CamSpec} from '../lib/camera';
import {useProjector} from '../lib/useProjector';
import {assertTimelike, type V3} from '../lib/physics';
import {mulberry32, noise1} from '../lib/random';
import {pointAt} from '../three/util';
import {Title} from './Act0';
import {C} from '../theme';
import {actSeconds, cue} from '../timing';

// ACT 7: YOU. A person on the shore. Their worldline: a long thread from
// birth upward, touched by other threads (people, places). Then billions
// of worldlines braided into a loom, with NOW drifting up through it.

const TOP = 26;
const MOMENT = cue('a7.moment');
const THREAD = cue('a7.thread');
const END = actSeconds('Act7');
const BEAT = {
	pond: [0, 5],
	thread: [5, 11],
	loom: [11, THREAD.end + 4.5],
	back: [THREAD.end + 4.5, THREAD.end + 6.5],
	blink: THREAD.end + 7.0,
	black: [THREAD.end + 7.9, THREAD.end + 8.4],
	card: [THREAD.end + 8.6, END],
} as const;

const nX = noise1(301);
const nZ = noise1(302);
const own = (y: number): [number, number] => [0.9 * nX(y * 0.16) - 0.9 * nX(0), 0.9 * nZ(y * 0.16) - 0.9 * nZ(0)];
const BIRTH = 1.5;
const DEATH = 23;
const OWN: V3[] = assertTimelike(
	Array.from({length: 400}, (_, i) => {
		const y = BIRTH + ((DEATH - BIRTH) * i) / 399;
		const [x, z] = own(y);
		return [x, y, z] as V3;
	}),
	'you',
);

// Threads that meet yours: they pass through your worldline at an event.
const MEET_Y = [4.2, 7.4, 9.1, 11.8, 13.6, 16.5, 19.2];
const MEETERS: V3[][] = (() => {
	const r = mulberry32(88);
	return MEET_Y.map((ym, j) => {
		const [ox, oz] = own(ym);
		const ang = r() * Math.PI * 2;
		const v = 0.12 + r() * 0.16;
		const curl = (r() - 0.5) * 0.02;
		const y0 = ym - 3 - r() * 4;
		const y1 = ym + 3 + r() * 5;
		const pts: V3[] = [];
		for (let i = 0; i <= 120; i++) {
			const y = y0 + ((y1 - y0) * i) / 120;
			const d = y - ym;
			const a = ang + curl * d * d;
			const wob = 0.35 * Math.sin(0.35 * d + j);
			pts.push([ox + Math.cos(a) * (v * d + wob * Math.min(1, Math.abs(d) / 3)), y, oz + Math.sin(a) * (v * d + wob * Math.min(1, Math.abs(d) / 3))]);
		}
		return assertTimelike(pts, `meeter ${j}`, 0.6);
	});
})();

// The loom: braided families of worldlines.
const LOOM = (() => {
	const r = mulberry32(2024);
	const pos: number[] = [];
	const al: number[] = [];
	const families = 620;
	for (let f = 0; f < families; f++) {
		const rad = 1.0 + Math.pow(r(), 0.8) * 12.5;
		const th = r() * Math.PI * 2;
		const bx = Math.cos(th) * rad;
		const bz = Math.sin(th) * rad;
		const nx = noise1(1000 + f);
		const nz = noise1(5000 + f);
		const strands = 3 + Math.floor(r() * 4);
		const fy0 = -2 + r() * 6;
		const fy1 = TOP - 2 + r() * 6;
		const omega = 0.8 + r() * 1.2;
		const br = 0.08 + r() * 0.1;
		for (let s = 0; s < strands; s++) {
			const phase = (s / strands) * Math.PI * 2;
			const y0 = fy0 + r() * 10;
			const y1 = Math.min(fy1, y0 + 6 + r() * 16);
			const n = Math.max(8, Math.round((y1 - y0) / 0.22));
			const base = r() < 0.06 ? 0.25 : 0.05 + r() * 0.08;
			let prev: V3 | null = null;
			for (let i = 0; i <= n; i++) {
				const y = y0 + ((y1 - y0) * i) / n;
				const p: V3 = [
					bx + 1.6 * nx(y * 0.09) + br * Math.cos(omega * y + phase),
					y,
					bz + 1.6 * nz(y * 0.09) + br * Math.sin(omega * y + phase),
				];
				const edge = Math.min(1, (y - y0) / 1.2, (y1 - y) / 1.2);
				if (prev) {
					pos.push(...prev, ...p);
					al.push(base * Math.max(0, edge), base * Math.max(0, edge));
				}
				prev = p;
			}
		}
	}
	return {positions: new Float32Array(pos), alphas: new Float32Array(al)};
})();

// A standing figure, in a 100 x 260 box.
const PERSON =
	'M50 40C30 42 24 52 22 70L16 140C15 146 22 148 24 142L30 92L30 150L34 250C34 256 44 256 44 250L48 160L52 160L56 250C56 256 66 256 66 250L70 150L70 92L76 142C78 148 85 146 84 140L78 70C76 52 70 42 50 40Z';

export const Act7: React.FC = () => {
	const t = useTime();
	const u = useUnit();
	const {width, height} = useVideoConfig();

	const now = lerp(11, 16.5, remap(t, BEAT.thread[0], BEAT.back[1]));
	const camA: CamSpec = {pos: [2.2, now + 0.6, 4.2], target: [own(now)[0], now - 0.2, own(now)[1]], fov: 38};
	const camB: CamSpec = {pos: [19, now + 10, 27], target: [0, now - 3.5, 0], fov: 46};
	const cam = lerpCam(camA, camB, easeInOut(remap(t, BEAT.thread[1] - 1, BEAT.loom[1])));
	const project = useProjector(cam);

	const loomOn = smooth(remap(t, BEAT.thread[1] - 1, BEAT.loom[0] + 4)) * (1 - smooth(remap(t, ...BEAT.back)));
	const spaceOn = smooth(remap(t, BEAT.thread[0] + 2, BEAT.thread[0] + 5)) * (1 - smooth(remap(t, ...BEAT.back)));
	const pondOn = 1 - smooth(remap(t, BEAT.thread[0] + 1, BEAT.thread[0] + 4)) + smooth(remap(t, ...BEAT.back));
	const ownProg = smooth(remap(t, BEAT.thread[0] + 2, BEAT.thread[1] + 2));

	// Pond shot: pull back from the firefly to the person on the shore.
	const zoom = lerp(3.2, 1, easeInOut(remap(t, 0.3, 6)));
	const ffx = 0.27 * width;
	const ffy = 0.47 * height;
	const blink = Math.exp(-Math.pow((t - BEAT.blink) / 0.25, 2));
	const ffGlow = (0.5 + 0.5 * Math.sin(t * 2.3)) * (t < BEAT.back[0] ? 1 : 0) + blink;
	const black = smooth(remap(t, ...BEAT.black));
	// "You are the whole thread": the thread lights end to end.
	const whole = window4(t, THREAD.start, THREAD.start + 0.8, BEAT.back[0], BEAT.back[1]);

	const meetPts = useMemo(() => MEET_Y.map((y) => [...own(y)] as [number, number]).map(([x, z], i) => [x, MEET_Y[i], z] as V3), []);
	const ownHead = pointAt(OWN, ownProg);

	return (
		<ActFrame>
			<AbsoluteFill style={{opacity: spaceOn}}>
				<Stage cam={cam} env={{nebula: 1, stars: 1, dust: 0.55, dustCenter: [0, now, 0], dustSize: 16, focus: 30, aperture: 1.2, seed: 23, bloom: 0.65}}>
					<Threads positions={LOOM.positions} alphas={LOOM.alphas} opacity={loomOn * 1.25} now={now} nowW={0.35} nowK={2.5} fade={[24, 62, 0.8]} />
					<Filament points={OWN} progress={ownProg} radius={0.022} haloRadius={0.18} halo={0.3 + 0.25 * whole} base={0.8 + 0.4 * whole} tip={1.2} endFade={1.5} />
					{MEETERS.map((p, i) => (
						<Filament key={i} points={p} radius={0.009} halo={0.22} endFade={2.5} base={0.5 * smooth(remap(ownProg * (DEATH - BIRTH) + BIRTH, MEET_Y[i] - 2, MEET_Y[i]))} tip={0} color="#FFD08A" />
					))}
					{meetPts.map((p, i) => (
						<Glow key={i} position={p} size={0.55} color={C.white} intensity={smooth(remap(ownProg * (DEATH - BIRTH) + BIRTH, MEET_Y[i] - 0.2, MEET_Y[i] + 0.3))} core={50} />
					))}
					{ownProg < 1 ? <Glow position={ownHead} size={0.7} intensity={1} core={40} /> : null}
					<GlassSheet position={[0, now, 0]} size={[30, 30]} tint={C.white} edgeColor={C.white} edge={0.9} edgeW={0.06} face={1.2} opacity={loomOn} seed={8} sheenPos={10} />
					<Glow position={[own(now)[0], now, own(now)[1]]} size={1.1} color={C.white} intensity={0.9 * spaceOn} core={40} />
				</Stage>
			</AbsoluteFill>

			{/* the pond at dusk, and the person on the shore */}
			{pondOn > 0.001 ? (
				<AbsoluteFill style={{opacity: Math.min(1, pondOn)}}>
					<Backdrop dusk={1} horizon={0.6} />
					<AbsoluteFill style={{transform: `scale(${zoom})`, transformOrigin: `${ffx}px ${ffy}px`}}>
						<svg width={width} height={height} style={{position: 'absolute', inset: 0}}>
							<defs>
								<radialGradient id="ff">
									<stop offset="0" stopColor="#FFF4DC" stopOpacity="1" />
									<stop offset="0.15" stopColor={C.amber} stopOpacity="0.8" />
									<stop offset="1" stopColor={C.amber} stopOpacity="0" />
								</radialGradient>
								<linearGradient id="shore" x1="0" x2="1">
									<stop offset="0" stopColor="#05060F" />
									<stop offset="0.45" stopColor="#070918" />
									<stop offset="0.7" stopColor="#070918" stopOpacity="0" />
								</linearGradient>
							</defs>
							{/* shoreline */}
							<path d={`M0 ${height * 0.6} C ${width * 0.15} ${height * 0.585}, ${width * 0.3} ${height * 0.59}, ${width * 0.5} ${height * 0.605} L ${width * 0.5} ${height} L 0 ${height} Z`} fill="url(#shore)" />
							<g transform={`translate(${width * 0.2}, ${height * 0.6 - 150 * u}) scale(${0.58 * u})`}>
								<path d={PERSON} fill="#04050C" stroke="rgba(255,179,71,0.25)" strokeWidth={1.5} />
								<circle cx={50} cy={22} r={16} fill="#04050C" stroke="rgba(255,179,71,0.25)" strokeWidth={1.5} />
							</g>
							<circle cx={ffx} cy={ffy} r={26 * u} fill="url(#ff)" opacity={ffGlow} />
							<circle cx={ffx} cy={height * 1.2 - ffy * 0.4} r={20 * u} fill="url(#ff)" opacity={ffGlow * 0.25} />
						</svg>
					</AbsoluteFill>
				</AbsoluteFill>
			) : null}

			<AbsoluteFill style={{background: '#000', opacity: black}} />
			<Title t={remap(t, BEAT.card[0], BEAT.card[0] + 1.6)} out={1} y={height * 0.5} width={width} size={58} />
		</ActFrame>
	);
};
