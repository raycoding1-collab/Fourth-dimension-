// Seeded randomness only. No Math.random anywhere in the film.
export const mulberry32 = (seed: number) => {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

/** Smooth 1D value noise in [-1,1], deterministic per seed. */
export const noise1 = (seed: number) => {
	const r = mulberry32(seed);
	const table = Array.from({length: 256}, () => r() * 2 - 1);
	return (x: number) => {
		const i = Math.floor(x);
		const f = x - i;
		const a = table[((i % 256) + 256) % 256];
		const b = table[(((i + 1) % 256) + 256) % 256];
		const u = f * f * (3 - 2 * f);
		return a + (b - a) * u;
	};
};
