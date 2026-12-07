import * as THREE from 'three';

// Conventions used everywhere in the film:
//   three.js Y = coordinate time t, X/Z = space, units with c = 1.
//   So a light ray is exactly 45 degrees, and a worldline's tilt from
//   vertical is atan(speed).

export type V3 = [number, number, number];

/** Guardrail 2: no worldline may tilt more than 45 degrees from vertical.
 * Throws during render so a bad shot can never be exported. */
export const assertTimelike = (pts: V3[], name: string, maxSpeed = 0.999) => {
	for (let i = 1; i < pts.length; i++) {
		const dt = pts[i][1] - pts[i - 1][1];
		const dx = pts[i][0] - pts[i - 1][0];
		const dz = pts[i][2] - pts[i - 1][2];
		const ds = Math.hypot(dx, dz);
		if (dt <= 0 && ds > 1e-9) {
			throw new Error(`[guardrail 2] worldline "${name}" goes backward or sideways in time at index ${i}`);
		}
		if (dt > 0 && ds / dt > maxSpeed + 1e-6) {
			throw new Error(`[guardrail 2] worldline "${name}" exceeds light speed (v=${(ds / dt).toFixed(3)}) at index ${i}`);
		}
	}
	return pts;
};

/** Sample a worldline x(t), z(t) at n points. */
export const worldline = (
	f: (t: number) => [number, number],
	t0: number,
	t1: number,
	n = 200,
): V3[] => {
	const out: V3[] = [];
	for (let i = 0; i <= n; i++) {
		const t = t0 + ((t1 - t0) * i) / n;
		const [x, z] = f(t);
		out.push([x, t, z]);
	}
	return out;
};

/** Proper time accumulated along a sampled worldline (c = 1). */
export const properTimes = (pts: V3[]) => {
	const tau = [0];
	for (let i = 1; i < pts.length; i++) {
		const dt = pts[i][1] - pts[i - 1][1];
		const dx = pts[i][0] - pts[i - 1][0];
		const dz = pts[i][2] - pts[i - 1][2];
		tau.push(tau[i - 1] + Math.sqrt(Math.max(0, dt * dt - dx * dx - dz * dz)));
	}
	return tau;
};

/** Points along a worldline where its own clock reads 0, step, 2*step, ...
 * (Guardrail 4: bead spacing is computed from the physics, never drawn by hand.) */
export const ticks = (pts: V3[], step: number, rate: (p: V3) => number = () => 1): V3[] => {
	// rate(p) = d(tau)/d(proper time along curve); 1 for flat spacetime,
	// sqrt(1+2*phi) style factor for a gravitational potential.
	const out: V3[] = [pts[0]];
	let acc = 0;
	let next = step;
	for (let i = 1; i < pts.length; i++) {
		const a = pts[i - 1];
		const b = pts[i];
		const dt = b[1] - a[1];
		const dx = b[0] - a[0];
		const dz = b[2] - a[2];
		const dtau = Math.sqrt(Math.max(0, dt * dt - dx * dx - dz * dz)) * rate(a);
		while (acc + dtau >= next - 1e-9) {
			const f = dtau === 0 ? 0 : (next - acc) / dtau;
			out.push([a[0] + dx * f, a[1] + dt * f, a[2] + dz * f]);
			next += step;
		}
		acc += dtau;
	}
	return out;
};

export const toVec3 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);
