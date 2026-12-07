import React from 'react';
import eqs from '../generated/equations.json';
import {clamp, smooth} from '../lib/anim';
import {C} from '../theme';

type Node = {tag: string; attrs: Record<string, string>; children: Node[]; term?: string | null; i?: number};
type Eq = {widthEx: number; heightEx: number; viewBox: string; leaves: number; tree: Node};
export const EQUATIONS = eqs as unknown as Record<string, Eq>;
export type EqId = keyof typeof eqs;

/**
 * A TeX equation drawn on stroke by stroke.
 *  draw:  0..1 - outlines trace on in reading order, then fill in.
 *  glow:  per-term glow 0..1 (e.g. {'t-root': 1}) as the narrator names it.
 *  termColor / termOpacity: per-term overrides (the minus sign flips magenta-white).
 */
export const Equation: React.FC<{
	id: EqId;
	exPx: number; // pixel size of 1ex (font size)
	draw?: number;
	color?: string;
	glow?: Record<string, number>;
	glowColor?: Record<string, string>;
	termColor?: Record<string, string>;
	termOpacity?: Record<string, number>;
	termOffset?: Record<string, [number, number]>; // px
	opacity?: number;
	style?: React.CSSProperties;
}> = ({id, exPx, draw = 1, color = C.white, glow = {}, glowColor = {}, termColor = {}, termOpacity = {}, termOffset = {}, opacity = 1, style}) => {
	const eq = EQUATIONS[id];
	const n = eq.leaves;
	const unitsPerEx = parseFloat(eq.viewBox.split(' ')[2]) / eq.widthEx;
	const leafStyle = (i: number) => {
		// Each stroke draws over a window; windows overlap so the line flows.
		const span = 0.55;
		const start = (i / Math.max(1, n)) * (1 - span);
		const p = clamp((draw - start) / span);
		const stroke = smooth(clamp(p / 0.75));
		const fill = smooth(clamp((p - 0.55) / 0.45));
		return {stroke, fill};
	};
	const render = (node: Node, key: string, term: string | null | undefined): React.ReactNode => {
		const t = node.term ?? term;
		if (node.tag === 'path' || node.tag === 'rect') {
			const {stroke, fill} = leafStyle(node.i ?? 0);
			const col = (t && termColor[t]) || color;
			const common = {
				key,
				pathLength: 1,
				stroke: col,
				strokeWidth: 14,
				strokeLinejoin: 'round' as const,
				strokeDasharray: '1 1',
				strokeDashoffset: 1 - stroke,
				strokeOpacity: stroke > 0 ? 0.9 * (1 - fill * 0.85) : 0,
				fill: col,
				fillOpacity: fill,
			};
			return node.tag === 'path' ? <path d={node.attrs.d} {...common} /> : <rect x={node.attrs.x} y={node.attrs.y} width={node.attrs.width} height={node.attrs.height} {...common} />;
		}
		const kids = node.children.map((c, j) => render(c, `${key}.${j}`, t));
		if (node.tag === 'svg') return kids;
		const g = node.term ? glow[node.term] ?? 0 : 0;
		const gc = (node.term && glowColor[node.term]) || C.white;
		const op = node.term && termOpacity[node.term] !== undefined ? termOpacity[node.term] : 1;
		const off = node.term ? termOffset[node.term] : undefined;
		// Terms live inside MathJax's scale(1,-1) group, so screen-down is -y here.
		const transform = [off ? `translate(${(off[0] / exPx) * unitsPerEx},${(-off[1] / exPx) * unitsPerEx})` : '', node.attrs.transform ?? '']
			.filter(Boolean)
			.join(' ');
		return (
			<g
				key={key}
				transform={transform || undefined}
				opacity={op}
				style={g > 0 ? {filter: `drop-shadow(0 0 ${3 * g * exPx * 0.2}px #FFFFFF) drop-shadow(0 0 ${g * exPx * 0.8}px ${gc}) drop-shadow(0 0 ${g * exPx * 2.2}px ${gc})`} : undefined}
			>
				{kids}
			</g>
		);
	};
	return (
		<svg
			viewBox={eq.viewBox}
			width={eq.widthEx * exPx}
			height={eq.heightEx * exPx}
			style={{overflow: 'visible', opacity, ...style}}
		>
			{render(eq.tree, 'r', null)}
		</svg>
	);
};
