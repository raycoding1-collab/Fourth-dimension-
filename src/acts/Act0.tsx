import React, {useMemo} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {Stage} from '../three/Stage';
import {Filament} from '../three/Filament';
import {Glow} from '../three/Glow';
import {ActFrame, useUnit} from '../ui/Frame';
import {clamp, easeInOut, remap, smooth, useTime} from '../lib/anim';
import {useProjector} from '../lib/useProjector';
import {cue} from '../timing';
import type {CamSpec} from '../lib/camera';
import type {V3} from '../lib/physics';
import {pointAt} from '../three/util';
import {C, FONT} from '../theme';

// ACT 0: COLD OPEN. Black. Three blinks. A long exposure joins them into a
// curve that hangs in the air after the firefly is gone. The title
// resolves out of the filament.

const POND_Y = -0.7;
const smoothLoop = (k: number) => k * k * (3 - 2 * k);

// The firefly's flight: a lazy arc with one loop. Space only (this is a
// photograph: where, not when).
const PATH: V3[] = (() => {
	const pts: V3[] = [];
	for (let i = 0; i <= 400; i++) {
		const s = i / 400;
		// a gentle arc with one lazy loop. Every term eases in and out, so
		// the path never reverses abruptly (a cusp would fold the tube).
		const L0 = 0.45;
		const L1 = 0.65;
		const k = Math.min(1, Math.max(0, (s - L0) / (L1 - L0)));
		const q = s - smoothLoop(k) * (L1 - L0) * 0.62; // forward drift slows while looping
		const a = k * Math.PI * 2;
		const e = Math.sin(Math.PI * k);
		const r = 0.75 * Math.pow(e, 1.5);
		pts.push([
			-3.4 + 7.6 * q - r * Math.sin(a),
			0.5 + 0.5 * Math.sin(Math.PI * q * 1.1) - 0.3 * q + r * (1 - Math.cos(a)) + 0.05 * Math.sin(s * 17),
			-0.6 + 1.1 * Math.sin(Math.PI * q) - 0.6 * q + 0.25 * Math.sin(a) * e,
		]);
	}
	return pts;
})();
const REFLECT: V3[] = PATH.map(([x, y, z], i) => [x + 0.015 * Math.sin(i * 0.11), 2 * POND_Y - y, z]);

const BLINKS = [
	{u: 0.13, t: 1.6},
	{u: 0.43, t: 3.6},
	{u: 0.71, t: 5.4},
];
// Beats, from the narration.
const PHOTO = cue('a0.photo');
const WHEN = cue('a0.when');
const EXPO: [number, number] = [PHOTO.start - 1.2, PHOTO.end - 0.2];
const TITLE_IN = WHEN.end + 0.9;
const TITLE = 'THE THICKNESS OF NOW';



export const Act0: React.FC = () => {
	const t = useTime();
	const u = useUnit();
	const {width, height} = useVideoConfig();
	// Black at first; the dusk comes up only after the first blinks.
	const env = {gain: smooth(remap(t, 2.4, 8.5)), sky: 'dusk' as const, stars: 0.55 * smooth(remap(t, 4, 12)), nebula: 0, dust: 0.35, dustCenter: [0, 0.4, 2] as [number, number, number], dustSize: 7, focus: 10, aperture: 1.4, seed: 3};
	// A slow, steady push-in across the whole act; the title holds the frame.
	const push = easeInOut(remap(t, 0, TITLE_IN + 2));
	const CAM: CamSpec = {pos: [0.25 - 0.25 * push, 0.05 + 0.08 * push, 11.5 - 2.2 * push], target: [0, 0.12, 0], fov: 34};
	const project = useProjector(CAM);
	const horizon = project([0, CAM.pos[1], -5000]).y / height;

	// Long exposure: the curve draws on through the three blink points.
	const expo = easeInOut(remap(t, ...EXPO));
	const dim = 1 - 0.55 * smooth(remap(t, TITLE_IN, TITLE_IN + 4));
	const blinkPts = useMemo(() => BLINKS.map((b) => pointAt(PATH, b.u)), []);

	const titleT = remap(t, TITLE_IN, TITLE_IN + 4.6);
	const {durationInFrames, fps} = useVideoConfig();
	const END = durationInFrames / fps;
	const titleOut = 1 - smooth(remap(t, END - 1.6, END - 0.1));

	return (
		<ActFrame horizon={horizon}>
			<Stage cam={CAM} env={env}>
				{BLINKS.map((b, i) => {
					const dt = t - b.t;
					// Firefly bioluminescence: ~0.25 s rise, ~0.7 s decay.
					const env = dt < 0 ? 0 : dt < 0.25 ? smooth(dt / 0.25) : Math.exp(-(dt - 0.25) / 0.45);
					const after = dt > 0 ? 0.18 * smooth(remap(t, EXPO[0], EXPO[0] + 2.4)) : 0;
					return (
						<React.Fragment key={i}>
							<Glow position={blinkPts[i]} size={1.3} intensity={env * 1.4 * titleOut} core={40} />
							<Glow position={blinkPts[i]} size={0.9} intensity={after * titleOut} core={60} hot={0.2} />
							<Glow
								position={[blinkPts[i][0], 2 * POND_Y - blinkPts[i][1], blinkPts[i][2]]}
								size={1.1}
								intensity={(env * 0.35 + after * 0.3) * titleOut}
								hot={0.2}
								core={30}
							/>
						</React.Fragment>
					);
				})}
				{expo > 0 && expo < 1 ? <Glow position={pointAt(PATH, expo)} size={0.55} intensity={0.9} core={50} /> : null}
				<Filament
					points={PATH}
					progress={expo}
					radius={0.012}
					halo={0.5}
					haloRadius={0.09}
					base={0.55 * dim}
					blinks={BLINKS.map((b) => b.u)}
					blinkW={0.018}
					blinkK={1.3}
					tip={0.6}
					opacity={titleOut}
				/>
				<Filament
					points={REFLECT}
					progress={expo}
					radius={0.014}
					halo={0.4}
					haloRadius={0.12}
					base={0.13 * (1 - 0.6 * smooth(remap(t, TITLE_IN - 0.5, TITLE_IN + 2.5)))}
					blinks={BLINKS.map((b) => b.u)}
					blinkW={0.02}
					blinkK={0.5}
					tip={0.4}
					opacity={titleOut}
				/>
			</Stage>
			{/* the still water: a faint horizon line */}
			<AbsoluteFill style={{pointerEvents: 'none'}}>
				<div
					style={{
						position: 'absolute',
						left: '8%',
						right: '8%',
						top: horizon * height,
						height: 1.5 * u,
						opacity: 0.25 * smooth(remap(t, 3, 9)) * titleOut,
						background: `linear-gradient(90deg, transparent, rgba(180,190,255,0.5) 30%, rgba(255,200,140,0.5) 55%, transparent)`,
						filter: `blur(${0.6 * u}px)`,
					}}
				/>
			</AbsoluteFill>
			<Title t={titleT} out={titleOut} y={height * 0.68} width={width} />
		</ActFrame>
	);
};

/** The title condenses out of the filament's light, letter by letter from the center. */
export const Title: React.FC<{t: number; out: number; y: number; width: number; size?: number}> = ({t, out, y, width, size = 64}) => {
	const u = useUnit();
	if (t <= 0 || out <= 0) return null;
	const letters = TITLE.split('');
	const mid = (letters.length - 1) / 2;
	return (
		<div
			style={{
				position: 'absolute',
				top: y,
				left: 0,
				width,
				textAlign: 'center',
				fontFamily: FONT,
				fontWeight: 200,
				fontSize: size * u,
				letterSpacing: '0.42em',
				color: C.white,
				opacity: out,
				transform: 'translateY(-50%)',
				paddingLeft: '0.42em',
			}}
		>
			{letters.map((ch, i) => {
				const d = Math.abs(i - mid) / mid;
				const p = clamp((t - d * 0.45) / 0.55);
				const e = smooth(p);
				return (
					<span
						key={i}
						style={{
							display: 'inline-block',
							opacity: e,
							filter: `blur(${(1 - e) * 14 * u}px)`,
							transform: `translateY(${(1 - e) * -26 * u}px) scale(${1 + (1 - e) * 0.25})`,
							textShadow: `0 0 ${24 * u}px rgba(255,179,71,${0.55 * (1 - e) + 0.18})`,
						}}
					>
						{ch === ' ' ? ' ' : ch}
					</span>
				);
			})}
			<div
				style={{
					margin: `${28 * u}px auto 0`,
					height: 1 * u,
					width: `${36 * smooth(remap(t, 0.5, 1))}%`,
					background: `linear-gradient(90deg, transparent, ${C.amber}, transparent)`,
					opacity: 0.6,
				}}
			/>
		</div>
	);
};
