import React, {useEffect, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig} from 'remotion';
import '@fontsource/inter/200.css';
import '@fontsource/inter/300.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import {C, DESIGN_W} from '../theme';

/** UI scale: 1 at 1920 wide, 2 at 3840 wide. */
export const useUnit = () => useVideoConfig().width / DESIGN_W;

const FontGate: React.FC = () => {
	const [handle] = useState(() => delayRender('fonts'));
	useEffect(() => {
		Promise.all([200, 300, 400, 500].map((w) => document.fonts.load(`${w} 32px Inter`))).then(() => continueRender(handle));
	}, [handle]);
	return null;
};

export const Backdrop: React.FC<{dusk?: number; lift?: number; horizon?: number}> = ({dusk = 0, lift = 0, horizon = 0.5}) => (
	<AbsoluteFill
		style={{
			background: `radial-gradient(ellipse 80% 70% at 50% 45%, ${C.indigo1} 0%, #0E1231 50%, ${C.indigo0} 85%, #080B20 100%)`,
		}}
	>
		{lift > 0 ? <AbsoluteFill style={{background: `radial-gradient(ellipse 60% 50% at 50% 50%, rgba(40,52,110,${0.35 * lift}), transparent 70%)`}} /> : null}
		{dusk > 0 ? (
			<AbsoluteFill
				style={{
					opacity: dusk,
					// Dusk: the last light sits on the horizon; below it, still dark water.
					background: `linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0) ${(horizon - 0.16) * 100}%, rgba(52,60,128,0.28) ${(horizon - 0.004) * 100}%, rgba(255,179,71,0.06) ${horizon * 100}%, rgba(6,8,24,0.6) ${(horizon + 0.006) * 100}%, rgba(4,5,16,0.9) 100%)`,
				}}
			/>
		) : null}
	</AbsoluteFill>
);

/** Light film grain (seeded by frame) + vignette. */
export const Grain: React.FC<{amount?: number}> = ({amount = 1}) => {
	const frame = useCurrentFrame();
	const {width, height} = useVideoConfig();
	const seed = (frame * 7919) % 9973;
	return (
		<AbsoluteFill style={{pointerEvents: 'none'}}>
			<AbsoluteFill style={{background: 'radial-gradient(ellipse 75% 70% at 50% 50%, transparent 50%, rgba(3,4,14,0.7) 100%)'}} />
			<svg width={width} height={height} style={{position: 'absolute', inset: 0, opacity: 0.05 * amount, mixBlendMode: 'screen'}}>
				<filter id={`g${seed}`} x="0" y="0" width="100%" height="100%">
					<feTurbulence type="fractalNoise" baseFrequency={0.9 * (1920 / width)} numOctaves={2} seed={seed} stitchTiles="stitch" />
					<feColorMatrix values="0 0 0 0 0.85  0 0 0 0 0.85  0 0 0 0 1  0 0 0 1.6 -0.55" />
				</filter>
				<rect width="100%" height="100%" filter={`url(#g${seed})`} />
			</svg>
		</AbsoluteFill>
	);
};

export const ActFrame: React.FC<{children: React.ReactNode; dusk?: number; lift?: number; grain?: number; horizon?: number; veil?: number}> = ({
	children,
	dusk,
	lift,
	grain,
	horizon,
	veil = 0,
}) => (
	<AbsoluteFill style={{background: C.indigo0, overflow: 'hidden'}}>
		<FontGate />
		<Backdrop dusk={dusk} lift={lift} horizon={horizon} />
		{veil > 0 ? <AbsoluteFill style={{background: '#000', opacity: veil}} /> : null}
		{children}
		<Grain amount={grain} />
	</AbsoluteFill>
);
