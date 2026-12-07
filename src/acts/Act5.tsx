import React from 'react';
import {Stage} from '../three/Stage';
import {Filament} from '../three/Filament';
import {Glow} from '../three/Glow';
import {GlassSheet} from '../three/GlassSheet';
import {ActFrame, useUnit} from '../ui/Frame';
import {Caption, Label} from '../ui/Text';
import {Equation} from '../ui/Equation';
import {clamp, easeInOut, lerp, remap, smooth, useTime, window4} from '../lib/anim';
import type {CamSpec} from '../lib/camera';
import {useProjector} from '../lib/useProjector';
import {assertTimelike, properTimes, ticks, worldline, type V3} from '../lib/physics';
import {C, FONT} from '../theme';

// ACT 5: THE STRANGE GEOMETRY OF TIME.
// Two fireflies hatch from one event. One hovers; one flies a loop at a
// constant speed v = 0.6 c and comes back. Their clocks are beads placed
// by integrating proper time along each worldline (guardrail 4), so at
// the reunion the hovering one has 10 ticks and the traveller has
//   10 * sqrt(1 - 0.6^2) = 8,
// exactly what the equation on screen says.

const T = 10; // coordinate time between hatch and reunion
const V = 0.6;
const L = V * T; // the loop's length in space

// An elongated loop through the origin, rescaled to length exactly L and
// traversed at constant speed V (arc length s = V t).
const LOOP2D = (() => {
	const n = 4000;
	const a = 1.15;
	const b = 1.0;
	const raw: [number, number][] = [];
	for (let i = 0; i <= n; i++) {
		const th = Math.PI + (i / n) * Math.PI * 2; // start at the leftmost point (origin)
		// teardrop: wider near the far end, so it reads as "out and back"
		const bb = b * (0.75 + 0.25 * Math.cos(th + Math.PI));
		raw.push([a + a * Math.cos(th), bb * Math.sin(th)]);
	}
	let len = 0;
	const cum = [0];
	for (let i = 1; i <= n; i++) {
		len += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
		cum.push(len);
	}
	const k = L / len;
	return (s: number): [number, number] => {
		const target = clamp(s / L) * len;
		let lo = 0;
		let hi = n;
		while (hi - lo > 1) {
			const m = (lo + hi) >> 1;
			if (cum[m] <= target) lo = m;
			else hi = m;
		}
		const f = (target - cum[lo]) / (cum[hi] - cum[lo] || 1);
		return [(raw[lo][0] + (raw[hi][0] - raw[lo][0]) * f) * k, (raw[lo][1] + (raw[hi][1] - raw[lo][1]) * f) * k];
	};
})();

const HOVER: V3[] = worldline(() => [0, 0], 0, T, 400);
const TRAVEL: V3[] = assertTimelike(worldline((t) => LOOP2D(V * t), 0, T, 3000), 'traveller', 0.61);
const HOVER_TICKS = ticks(HOVER, 1);
const TRAVEL_TICKS = ticks(TRAVEL, 1);
const TAU_TRAVEL = properTimes(TRAVEL).at(-1)!;
if (HOVER_TICKS.length !== 11 || TRAVEL_TICKS.length !== 9 || Math.abs(TAU_TRAVEL - 8) > 0.01) {
	throw new Error(`[guardrail 4] bead count mismatch: ${HOVER_TICKS.length - 1} vs ${TRAVEL_TICKS.length - 1} (tau=${TAU_TRAVEL})`);
}

const BEAT = {
	hatch: [0.5, 3],
	fly: [5, 21],
	reunion: 21,
	dilation: [25, 34],
	pyth: [35, 38],
	flip: [38.5, 40.5],
	morph: [41, 44],
	minus: [44.5, 47.5],
	straight: [49, 54],
} as const;

export const Act5: React.FC = () => {
	const t = useTime();
	const u = useUnit();

	const cam: CamSpec = {
		pos: [8.6 + 0.6 * Math.sin(t * 0.03), 9.6, 15.8],
		target: [1.0, 4.9, 0],
		fov: 42,
		shiftX: lerp(0, -0.2, easeInOut(remap(t, BEAT.reunion + 1, BEAT.dilation[0] + 1))),
	};
	const project = useProjector(cam);

	const yDrawn = T * easeInOut(remap(t, ...BEAT.fly));
	const prog = yDrawn / T;
	const hatch = smooth(remap(t, ...BEAT.hatch));
	const reunion = Math.exp(-Math.pow((t - BEAT.reunion) / 0.5, 2));
	const nH = HOVER_TICKS.filter((p) => p[1] <= yDrawn + 1e-6).length - 1;
	const nT = TRAVEL_TICKS.filter((p) => p[1] <= yDrawn + 1e-6).length - 1;
	const straightGlow = window4(t, BEAT.straight[0], BEAT.straight[0] + 1, BEAT.straight[1], BEAT.straight[1] + 1);

	const bead = (p: V3, i: number, key: string, color: string) => {
		const age = (yDrawn - p[1]) * 2.2;
		if (age < 0) return null;
		const pop = 1 + 0.8 * Math.exp(-age * 3);
		return <Glow key={key} position={p} size={0.62 * pop} color={color} intensity={1.25} core={70} hot={1} />;
	};
	const [lx, lz] = LOOP2D(V * clamp(yDrawn / T) * T);
	const reunionP = project([0, T, 0]);
	const hatchP = project([0, 0, 0]);
	const countH = project([0, T * 0.55, 0]);
	const countT = project([...((): [number, number, number] => {
		const [x, z] = LOOP2D(V * T * 0.5);
		return [x, T * 0.5, z];
	})()]);

	// Equations
	const eqX = 1080 * u;
	const dil = remap(t, ...BEAT.dilation);
	const dilDim = 1 - 0.55 * smooth(remap(t, BEAT.pyth[0], BEAT.pyth[0] + 1));
	const pyth = remap(t, BEAT.pyth[0], BEAT.pyth[1]);
	const flip = smooth(remap(t, ...BEAT.flip));
	const morph = remap(t, ...BEAT.morph);
	const minus = remap(t, ...BEAT.minus);
	const minusPulse = minus > 0 ? 0.6 + 0.4 * Math.cos((t - BEAT.minus[0]) * 3.2) * Math.exp(-(t - BEAT.minus[0]) * 0.25) : 0;

	return (
		<ActFrame lift={0.6}>
			<Stage cam={cam}>
				{/* hatch and reunion events */}
				<GlassSheet position={[0.9, 0, 0]} size={[5, 3.2]} opacity={0.6 * hatch} edge={0.5} face={0.6} seed={1} />
				<GlassSheet position={[0.9, T, 0]} size={[5, 3.2]} opacity={smooth(remap(t, BEAT.reunion - 1, BEAT.reunion + 0.5)) * 0.6} edge={0.5} face={0.6} seed={4} />
				<Glow position={[0, 0, 0]} size={1.4} color={C.white} intensity={hatch * (0.7 + 0.8 * Math.exp(-Math.pow((t - BEAT.hatch[1]) / 0.4, 2)))} core={30} />
				<Glow position={[0, T, 0]} size={1.4 + reunion * 1.5} color={C.white} intensity={smooth(remap(t, BEAT.reunion - 0.3, BEAT.reunion)) * (0.8 + reunion)} core={30} />
				<Filament points={HOVER} progress={prog} radius={0.022} halo={0.28 + 0.5 * straightGlow} base={0.7 + 0.5 * straightGlow} tip={1} endFade={0.05} />
				<Filament points={TRAVEL} progress={prog} radius={0.022} halo={0.28} base={0.7 - 0.25 * straightGlow} tip={1} endFade={0.05} />
				{HOVER_TICKS.map((p, i) => bead(p, i, `h${i}`, C.amber))}
				{TRAVEL_TICKS.map((p, i) => bead(p, i, `t${i}`, C.amber))}
				{t > BEAT.fly[0] && t < BEAT.reunion ? (
					<>
						<Glow position={[0, yDrawn, 0]} size={0.8} intensity={1.1} core={40} />
						<Glow position={[lx, yDrawn, lz]} size={0.8} intensity={1.1} core={40} />
					</>
				) : null}
			</Stage>
			<Label x={hatchP.x} y={hatchP.y} dy={40} size={13} opacity={hatch * 0.75 * (1 - smooth(remap(t, 30, 33)))}>
				one event: they hatch
			</Label>
			<Label x={reunionP.x} y={reunionP.y} dy={-44} size={13} opacity={smooth(remap(t, BEAT.reunion, BEAT.reunion + 1)) * 0.8}>
				reunion
			</Label>
			<Label x={countH.x} y={countH.y} dx={-34} align="right" size={16} tracking={0.16} opacity={smooth(remap(t, BEAT.fly[0] + 1, BEAT.fly[0] + 2)) * (0.85 + 0.15 * straightGlow)} glow={straightGlow > 0 ? C.amber : undefined}>
				<span style={{opacity: 0.6, fontSize: '0.75em'}}>hovering</span>
				<br />
				{`${nH} ticks`}
			</Label>
			<Label x={countT.x} y={countT.y} dx={40} align="left" size={16} tracking={0.16} opacity={smooth(remap(t, BEAT.fly[0] + 1, BEAT.fly[0] + 2)) * 0.85}>
				<span style={{opacity: 0.6, fontSize: '0.75em'}}>flew a loop at 0.6 c</span>
				<br />
				{`${nT} ticks`}
			</Label>

			{/* time on the moving clock */}
			<div style={{position: 'absolute', left: eqX, top: 250 * u, opacity: dilDim}}>
				<div style={{fontFamily: FONT, fontSize: 14 * u, letterSpacing: '0.3em', textTransform: 'uppercase', color: C.white, opacity: 0.55 * smooth(remap(dil, 0, 0.15)), marginBottom: 18 * u}}>
					time on the moving clock
				</div>
				<Equation id="dilation" exPx={24 * u} draw={dil * 1.6} glow={{'t-tau': window4(t, 29, 29.5, 30.5, 31.5), 't-root': window4(t, 31, 31.5, 33, 34)}} glowColor={{'t-tau': C.amber, 't-root': C.amber}} />
				<div style={{fontFamily: FONT, fontSize: 15 * u, color: C.white, opacity: 0.55 * smooth(remap(t, 33, 34)) * (1 - smooth(remap(t, BEAT.pyth[0], BEAT.pyth[0] + 1))), marginTop: 14 * u, letterSpacing: '0.04em'}}>
					v = 0.6 c, Δt = 10 ticks → Δτ = 10 × 0.8 = 8 ticks
				</div>
			</div>

			{/* the minus-sign reveal */}
			<div style={{position: 'absolute', left: eqX, top: 560 * u, display: 'flex', alignItems: 'center', gap: 30 * u}}>
				<div style={{position: 'relative', width: 11.9 * 17 * u, height: 40 * u}}>
					<div style={{position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', opacity: (1 - flip) * (1 - 0.5 * smooth(remap(t, 43, 45)))}}>
						<Equation id="pythagoras" exPx={17 * u} draw={pyth * 1.6} />
					</div>
					<div style={{position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', opacity: flip * (1 - 0.5 * smooth(remap(t, 43, 45)))}}>
						<Equation id="pythagorasFlipped" exPx={17 * u} draw={1} glow={{'t-plus': window4(t, 41, 41.5, 42.5, 43.5)}} />
					</div>
				</div>
				<div style={{opacity: smooth(remap(morph, 0, 0.3))}}>
					<Equation id="arrow" exPx={17 * u} draw={clamp(morph * 3)} />
				</div>
				<Equation
					id="interval"
					exPx={17 * u}
					draw={clamp(morph * 1.3)}
					termColor={{'t-minus': minus > 0 ? '#FFD3E4' : C.white}}
					glow={{'t-minus': minusPulse * 1.6}}
					glowColor={{'t-minus': C.magenta}}
				/>
			</div>
			<div
				style={{
					position: 'absolute',
					left: eqX,
					top: 680 * u,
					width: 720 * u,
					fontFamily: FONT,
					fontWeight: 300,
					fontSize: 19 * u,
					lineHeight: 1.5,
					color: C.white,
					opacity: 0.75 * window4(t, BEAT.minus[0] + 1, BEAT.minus[0] + 2, 54, 55),
				}}
			>
				In space, the straight path is the <i>shortest</i>.
				<br />
				In spacetime, the straight path takes the <b style={{fontWeight: 500, color: C.amber}}>most</b> time.
			</div>
			<Caption pos="bl" opacity={window4(t, 1, 2.5, 52, 55)}>
				One dimension of space hidden.
			</Caption>
		</ActFrame>
	);
};
