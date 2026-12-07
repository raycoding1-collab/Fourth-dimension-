import React, {useMemo} from 'react';
import {Stage} from '../three/Stage';
import {Filament} from '../three/Filament';
import {Glow} from '../three/Glow';
import {LightCone} from '../three/LightCone';
import {Shards} from '../three/Shards';
import {ActFrame, useUnit} from '../ui/Frame';
import {Caption, Label} from '../ui/Text';
import {easeInOut, easeOut, remap, smooth, useTime, window4} from '../lib/anim';
import type {CamSpec} from '../lib/camera';
import {useProjector} from '../lib/useProjector';
import {assertTimelike, worldline, type V3} from '../lib/physics';
import {mulberry32, noise1} from '../lib/random';
import {C, FONT} from '../theme';
import {actSeconds, cue} from '../timing';

// ACT 4: THE COSMIC SPEED LIMIT. Light cones at exactly 45 degrees (c = 1).
// The firefly's worldline stays inside its own cone everywhere. A ghost
// worldline tilts toward the wall, and shatters.

const H = 4.6; // cone height
const NOTHING = cue('a4.nothing');
const RULE = cue('a4.rule');
const SHAPE = cue('a4.shape');
const FUT = cue('a4.future');
const END = actSeconds('Act4');
const BEAT = {
	line: [0, 3.4],
	flash: 3.7,
	cones: [4.3, 8.8],
	labels: [7.6, 9.4],
	ghost: [NOTHING.start - 3.2, NOTHING.end + 0.5],
	shatter: NOTHING.end + 0.5,
	mini: [RULE.start - 0.5, SHAPE.end],
	futures: [FUT.start - 0.3, FUT.end + 1.2],
} as const;

const nW = noise1(77);
// The firefly hovers and drifts: speed under 0.6 everywhere.
const ff = (t: number): [number, number] => [0.4 * nW(t * 0.4 + 3) - 0.4 * nW(3), 0.3 * nW(t * 0.3 + 11) - 0.3 * nW(11)];
const FIREFLY: V3[] = assertTimelike(worldline(ff, -H, H, 300), 'firefly', 0.6);
const at = (y: number): V3 => {
	const [x, z] = ff(y);
	return [x, y, z];
};

// A fan of possible futures: all timelike, all inside the cone.
const FUTURES: V3[][] = (() => {
	const r = mulberry32(4);
	return Array.from({length: 26}, (_, i) => {
		const n = noise1(100 + i);
		const ang = r() * Math.PI * 2;
		const vmax = 0.2 + 0.65 * r();
		const pts: V3[] = [];
		let d = 0;
		const steps = 90;
		const dy = (H * 0.96) / steps;
		for (let k = 0; k <= steps; k++) {
			const y = k * dy;
			const a = ang + 0.12 * n(y * 0.3);
			pts.push([Math.cos(a) * d, y, Math.sin(a) * d]);
			d += vmax * (0.6 + 0.4 * Math.sin(0.4 * y + i) ** 2) * dy;
		}
		return assertTimelike(pts, `future ${i}`, 0.97);
	});
})();

export const Act4: React.FC = () => {
	const t = useTime();
	const u = useUnit();
	const cam: CamSpec = {
		// starts close on the firefly, pulls back as the cones open, then drifts
		pos: [2.4 * Math.sin(t * 0.035), 2.4 - 1.0 * easeInOut(remap(t, 0, BEAT.cones[1])), 12 + 14.5 * easeInOut(remap(t, 1.5, BEAT.cones[1] + 1)) - 1.5 * smooth(remap(t, BEAT.futures[0], END))],
		target: [0, 0.1, 0],
		fov: 30,
	};
	const project = useProjector(cam);

	const line = easeInOut(remap(t, ...BEAT.line));
	const flash = Math.exp(-Math.pow((t - BEAT.flash) / 0.35, 2)) + 0.35 * smooth(remap(t, BEAT.flash, BEAT.flash + 1));
	const cone = easeOut(remap(t, ...BEAT.cones)) * H;
	const labels = smooth(remap(t, ...BEAT.labels));
	const mini = smooth(remap(t, ...BEAT.mini));

	// Ghost: an inertial worldline from the flash whose speed is pushed up
	// toward c. It reaches the wall and breaks; it never crosses 45 degrees.
	const g = remap(t, ...BEAT.ghost);
	const speeds = 0.3 + 0.69 * (1 - Math.pow(1 - easeInOut(g), 2.2));
	const broken = t >= BEAT.shatter;
	const ghostLen = H * 0.92;
	const gdir: V3 = [speeds / Math.hypot(1, speeds), 1 / Math.hypot(1, speeds), 0];
	const ghostPts = useMemo<V3[]>(() => [[0, 0, 0], [gdir[0] * ghostLen * 1.0, gdir[1] * ghostLen, 0]], [speeds]);
	const shatterAt: V3 = [0.985 * H * 0.66, H * 0.66, 0];
	const vShown = broken ? 0.99 : speeds;

	const fut = smooth(remap(t, ...BEAT.futures));

	// The 45 degree marker sits on the cone's right-hand generator.
	const apex = project([0, 0, 0]);
	const up = project([0, 1.6, 0]);
	const diag = project([1.6 / Math.SQRT2, 1.6 / Math.SQRT2, 0]);
	const a0 = Math.atan2(up.y - apex.y, up.x - apex.x);
	const a1 = Math.atan2(diag.y - apex.y, diag.x - apex.x);
	const rr = 92 * u;
	const markOn = window4(t, BEAT.cones[1] - 1, BEAT.cones[1] + 1, END - 3, END - 1);

	const lf = project([-1.75, H * 0.66, 0]);
	const lp = project([1.75, -H * 0.66, 0]);
	const le = project([-H * 0.95, 0.15, 0]);
	const le2 = project([H * 0.95, 0.15, 0]);
	const gl = project([gdir[0] * ghostLen * 0.7, gdir[1] * ghostLen * 0.7, 0]);

	return (
		<ActFrame>
			<Stage cam={cam} env={{nebula: 0.8, stars: 1, dust: 0.5, dustSize: 12, focus: cam.pos[2], aperture: 1.0, seed: 13, bloom: 0.6}}>
				<LightCone apex={[0, 0, 0]} height={H} dir={1} reveal={cone} phase={t * 0.35} opacity={0.7} />
				<LightCone apex={[0, 0, 0]} height={H} dir={-1} reveal={cone} phase={-t * 0.35} opacity={0.7} />
				{/* the edge of light: a 45 degree ray, drawn once */}
				<Filament
					points={[
						[0, 0, 0],
						[H, H, 0],
					]}
					color={C.cyan}
					radius={0.008}
					halo={0.3}
					base={0.8 * markOn}
					tip={0.8}
					progress={smooth(remap(t, BEAT.cones[0], BEAT.cones[1]))}
				/>
				<Filament points={FIREFLY} progress={line * 0.5 + 0.5 * smooth(remap(t, BEAT.flash, BEAT.mini[1]))} radius={0.024} halo={0.45} base={1} tip={1} endFade={0.8} />
				<Glow position={[0, 0, 0]} size={2.4} color={C.white} intensity={flash * 1.4} core={30} />
				<Glow position={[0, 0, 0]} size={0.6} intensity={0.9 * smooth(remap(t, BEAT.flash - 0.2, BEAT.flash))} core={50} />
				{/* the firefly's own little cones: its worldline fits inside every one */}
				{[-3.2, -1.6, 1.6, 3.2].map((y, i) => (
					<React.Fragment key={i}>
						<LightCone apex={at(y)} height={0.75} dir={1} reveal={0.75 * mini} opacity={0.9 * mini} ring={0.25} phase={t * 0.6} />
						<Glow position={at(y)} size={0.35} intensity={mini * 0.9} core={60} />
					</React.Fragment>
				))}
				{t > BEAT.ghost[0] && !broken ? <Filament points={ghostPts} radius={0.03} halo={0.4} base={0.55} tip={0.6} opacity={0.75} progress={smooth(g * 4)} /> : null}
				{broken ? (
					<>
						<Filament points={[[0, 0, 0], shatterAt]} radius={0.03} halo={0.4} base={0.5} tip={0} opacity={1 - smooth(remap(t, BEAT.shatter, BEAT.shatter + 0.6))} />
						<Shards origin={shatterAt} t={t - BEAT.shatter} count={80} spread={1.6} scale={0.13} bias={[0.5, 0.3, 0]} color="#CFF6FF" opacity={1 - smooth(remap(t, BEAT.shatter + 2.5, BEAT.shatter + 5))} />
						<Glow position={shatterAt} size={2.2} color={C.cyan} intensity={1.4 * Math.exp(-(t - BEAT.shatter) * 3)} core={20} />
					</>
				) : null}
				{fut > 0 ? FUTURES.map((p, i) => <Filament key={i} points={p} radius={0.012} halo={0.25} base={0.45} tip={0.8} progress={smooth(remap(t, BEAT.futures[0] + (i % 9) * 0.25, BEAT.futures[0] + 3 + (i % 9) * 0.25))} />) : null}
			</Stage>
			{markOn > 0 ? (
				<svg width="100%" height="100%" style={{position: 'absolute', inset: 0, opacity: markOn}}>
					<path
						d={`M ${apex.x + rr * Math.cos(a0)} ${apex.y + rr * Math.sin(a0)} A ${rr} ${rr} 0 0 1 ${apex.x + rr * Math.cos(a1)} ${apex.y + rr * Math.sin(a1)}`}
						stroke={C.cyan}
						strokeWidth={1.5 * u}
						fill="none"
						opacity={0.8}
					/>
					<text x={apex.x + (rr + 30 * u) * Math.cos((a0 + a1) / 2)} y={apex.y + (rr + 30 * u) * Math.sin((a0 + a1) / 2)} fill={C.cyan} fontFamily={FONT} fontSize={18 * u} fontWeight={400} textAnchor="middle" dominantBaseline="middle">
						45°
					</text>
				</svg>
			) : null}
			<Label x={lf.x} y={lf.y} size={20} tracking={0.5} weight={300} opacity={labels * 0.9}>
				future
			</Label>
			<Label x={lp.x} y={lp.y} size={20} tracking={0.5} weight={300} opacity={labels * 0.9}>
				past
			</Label>
			<Label x={le.x} y={le.y} size={16} tracking={0.5} weight={300} opacity={labels * 0.55}>
				elsewhere
			</Label>
			<Label x={le2.x} y={le2.y} size={16} tracking={0.5} weight={300} opacity={labels * 0.55}>
				elsewhere
			</Label>
			<Label x={gl.x} y={gl.y} size={15} tracking={0.12} weight={400} dx={-70} opacity={window4(t, BEAT.ghost[0] + 1, BEAT.ghost[0] + 2, BEAT.shatter + 0.3, BEAT.shatter + 1.2) * 0.85} color={C.amber}>
				{`v = ${vShown.toFixed(2)} c`}
			</Label>
			<Caption pos="bl" opacity={window4(t, BEAT.cones[0] + 1, BEAT.cones[0] + 3, END - 2.5, END - 0.3)} accent={C.cyan}>
				Units where light speed c = 1, so light travels at exactly 45°.
			</Caption>
			<Caption pos="tl" opacity={window4(t, 0.5, 2, END - 2.5, END - 0.3)}>
				One dimension of space hidden.
			</Caption>
		</ActFrame>
	);
};
