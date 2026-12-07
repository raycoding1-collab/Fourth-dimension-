import {useCurrentFrame, useVideoConfig} from 'remotion';

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Map x from [a,b] to [0,1], clamped. */
export const remap = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
export const smooth = (t: number) => {
	t = clamp(t);
	return t * t * (3 - 2 * t);
};
export const easeInOut = (t: number) => {
	t = clamp(t);
	return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const easeIn = (t: number) => Math.pow(clamp(t), 3);
/** Ease out with a tiny physical overshoot (glass settling). */
export const settle = (t: number, overshoot = 0.06) => {
	t = clamp(t);
	const s = 1 - Math.pow(1 - t, 3);
	return s + overshoot * Math.sin(Math.PI * t) * Math.exp(-3 * t) * (t < 1 ? 1 : 0) * 2.2;
};
/** Fade in over [a,b], hold, fade out over [c,d]. */
export const window4 = (t: number, a: number, b: number, c: number, d: number) =>
	smooth(remap(t, a, b)) * (1 - smooth(remap(t, c, d)));

/** Seconds since the start of the current Sequence. Fps-independent: every
 * animation in the film is written in seconds, so 30 fps previews and the
 * 60 fps master are the same film. */
export const useTime = () => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	return frame / fps;
};
