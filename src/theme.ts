// Color script. Every color on screen comes from here.
export const C = {
	indigo0: '#0B0F2A', // space, emptiness (edges)
	indigo1: '#141A3D', // space (center)
	amber: '#FFB347', // the firefly and every worldline
	cyan: '#7FE8FF', // light itself, light cones, the speed limit
	white: '#F4F1EA', // NOW, the present slice
	magenta: '#C2185B', // gravity only (Act 6)
} as const;

export const FONT = "'Inter', 'Söhne', system-ui, sans-serif";

/** Design resolution. Everything in the UI layer scales from this. */
export const DESIGN_W = 1920;
