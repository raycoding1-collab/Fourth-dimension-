import React from 'react';
import {C, FONT} from '../theme';
import {useUnit} from './Frame';

/** Small honest caption (hidden dimensions, exaggerations, units). */
export const Caption: React.FC<{
	children: React.ReactNode;
	opacity?: number;
	pos?: 'tl' | 'bl' | 'bc' | 'tr' | 'br';
	size?: number;
	maxWidth?: number;
	accent?: string;
}> = ({children, opacity = 1, pos = 'bl', size = 21, maxWidth = 760, accent = C.cyan}) => {
	const u = useUnit();
	if (opacity <= 0) return null;
	const m = 84 * u;
	const place: React.CSSProperties =
		pos === 'tl'
			? {left: m, top: m * 0.85}
			: pos === 'tr'
				? {right: m, top: m * 0.85, textAlign: 'right'}
				: pos === 'br'
					? {right: m, bottom: m * 0.85, textAlign: 'right'}
					: pos === 'bc'
						? {left: '50%', bottom: m * 0.85, transform: 'translateX(-50%)', textAlign: 'center'}
						: {left: m, bottom: m * 0.85};
	return (
		<div
			style={{
				position: 'absolute',
				...place,
				maxWidth: maxWidth * u,
				opacity,
				fontFamily: FONT,
				fontWeight: 300,
				fontSize: size * u,
				lineHeight: 1.45,
				letterSpacing: '0.015em',
				color: C.white,
				display: 'flex',
				gap: 14 * u,
				alignItems: 'flex-start',
				flexDirection: pos === 'tr' || pos === 'br' ? 'row-reverse' : 'row',
			}}
		>
			<span style={{flex: 'none', width: 2 * u, alignSelf: 'stretch', background: accent, opacity: 0.8, borderRadius: 2 * u}} />
			<span style={{opacity: 0.82}}>{children}</span>
		</div>
	);
};

/** A label pinned to a projected 3D point. */
export const Label: React.FC<{
	x: number;
	y: number;
	children: React.ReactNode;
	opacity?: number;
	color?: string;
	size?: number;
	weight?: number;
	tracking?: number;
	align?: 'left' | 'center' | 'right';
	dx?: number;
	dy?: number;
	glow?: string;
}> = ({x, y, children, opacity = 1, color = C.white, size = 20, weight = 400, tracking = 0.28, align = 'center', dx = 0, dy = 0, glow}) => {
	const u = useUnit();
	if (opacity <= 0) return null;
	const tx = align === 'center' ? '-50%' : align === 'right' ? '-100%' : '0%';
	return (
		<div
			style={{
				position: 'absolute',
				left: x + dx * u,
				top: y + dy * u,
				transform: `translate(${tx}, -50%)`,
				opacity,
				color,
				fontFamily: FONT,
				fontWeight: weight,
				fontSize: size * u,
				letterSpacing: `${tracking}em`,
				textTransform: 'uppercase',
				whiteSpace: 'nowrap',
				textShadow: glow ? `0 0 ${14 * u}px ${glow}` : undefined,
			}}
		>
			{children}
		</div>
	);
};
