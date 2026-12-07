import * as THREE from 'three';
import type {V3} from '../lib/physics';

/** Hex -> sRGB-space vector. Our shaders write display values directly
 * (no tone mapping), so colors stay exactly on the color script. */
export const rgb = (hex: string) => {
	const h = hex.replace('#', '');
	return new THREE.Vector3(
		parseInt(h.slice(0, 2), 16) / 255,
		parseInt(h.slice(2, 4), 16) / 255,
		parseInt(h.slice(4, 6), 16) / 255,
	);
};

export type Fade = [number, number, number];
export const NO_FADE: Fade = [0, 1, 0];

/** A polyline parameterised by arc length, so a filament's draw-on
 * progress moves at an even pace along its length. */
export class PolyCurve extends THREE.Curve<THREE.Vector3> {
	pts: THREE.Vector3[];
	cum: number[];
	total: number;
	constructor(points: V3[]) {
		super();
		this.pts = points.map((p) => new THREE.Vector3(...p));
		this.cum = [0];
		for (let i = 1; i < this.pts.length; i++) {
			this.cum.push(this.cum[i - 1] + this.pts[i].distanceTo(this.pts[i - 1]));
		}
		this.total = this.cum[this.cum.length - 1] || 1;
		this.arcLengthDivisions = Math.max(200, points.length * 2);
	}
	getPoint(t: number, target = new THREE.Vector3()) {
		const L = Math.min(Math.max(t, 0), 1) * this.total;
		let lo = 0;
		let hi = this.cum.length - 1;
		while (hi - lo > 1) {
			const mid = (lo + hi) >> 1;
			if (this.cum[mid] <= L) lo = mid;
			else hi = mid;
		}
		const seg = this.cum[hi] - this.cum[lo] || 1;
		return target.copy(this.pts[lo]).lerp(this.pts[hi], (L - this.cum[lo]) / seg);
	}
}

export const pointAt = (points: V3[], u: number): V3 => {
	const c = new PolyCurve(points);
	const v = c.getPoint(u);
	return [v.x, v.y, v.z];
};

/** Pure additive light: color adds onto what is behind, and the canvas
 * alpha never accumulates (so glass glows instead of darkening the sky). */
export const lightBlend = {
	blending: THREE.CustomBlending,
	blendEquation: THREE.AddEquation,
	blendSrc: THREE.SrcAlphaFactor,
	blendDst: THREE.OneFactor,
	blendEquationAlpha: THREE.AddEquation,
	blendSrcAlpha: THREE.ZeroFactor,
	blendDstAlpha: THREE.OneFactor,
} as const;
