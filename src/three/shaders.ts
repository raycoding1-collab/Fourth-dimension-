// GLSL shared by the film's materials. All emissive things use additive
// blending, which is our "selective bloom": only emitters glow.

export const commonVert = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vViewW;
varying vec3 vPosW;
varying float vDepth;
void main() {
	vUv = uv;
	vec4 wp = modelMatrix * vec4(position, 1.0);
	vPosW = wp.xyz;
	vNormalW = normalize(mat3(modelMatrix) * normal);
	vViewW = normalize(cameraPosition - wp.xyz);
	vec4 mv = viewMatrix * wp;
	vDepth = -mv.z;
	gl_Position = projectionMatrix * mv;
}
`;

export const noiseGlsl = /* glsl */ `
float hash12(vec2 p) {
	vec3 p3 = fract(vec3(p.xyx) * 0.1031);
	p3 += dot(p3, p3.yzx + 33.33);
	return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x),
	           mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
	float s = 0.0, a = 0.5;
	for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.07; a *= 0.5; }
	return s;
}
`;

// Depth fade: a soft atmospheric falloff that reads as depth of field.
export const fadeGlsl = /* glsl */ `
uniform vec3 uFade; // near, far, amount
float depthFade() {
	if (uFade.z <= 0.0) return 1.0;
	return 1.0 - uFade.z * smoothstep(uFade.x, uFade.y, vDepth);
}
`;

export const filamentFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uProgress;
uniform float uStart;
uniform float uOpacity;
uniform float uTip;
uniform float uLen;
uniform float uHalo;      // 0 = core pass, >0 = halo pass strength
uniform float uBase;      // base brightness along the thread
uniform float uBlinks[8]; // u positions of brighter beads of light
uniform float uBlinkW;
uniform float uBlinkK;
uniform float uFlicker;
uniform float uEndFade;
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vViewW; varying vec3 vPosW; varying float vDepth;
${fadeGlsl}
void main() {
	float u = vUv.x;
	if (u > uProgress || u < uStart) discard;
	float f = abs(dot(normalize(vNormalW), normalize(vViewW)));
	float fromTip = (uProgress - u) * uLen;
	float tip = uTip * exp(-fromTip * 2.2) * step(uProgress, 0.9999);
	float blink = 0.0;
	for (int i = 0; i < 8; i++) {
		float d = (u - uBlinks[i]) / uBlinkW;
		blink += exp(-d * d);
	}
	float ends = smoothstep(0.0, uEndFade, (u - uStart) * uLen) * smoothstep(0.0, uEndFade, (1.0 - u) * uLen);
	float lum = (uBase + uBlinkK * blink) * ends + tip * 2.0;
	lum *= uFlicker;
	vec3 hot = vec3(1.0, 0.96, 0.88);
	vec3 col;
	float a;
	if (uHalo > 0.0) {
		a = pow(f, 2.2) * uHalo * lum;
		col = mix(uColor, hot, clamp(tip * 0.4, 0.0, 1.0));
	} else {
		col = mix(uColor * (0.55 + 0.55 * f), hot, clamp(pow(f, 5.0) * 0.45 + tip * 0.8 + blink * uBlinkK * 0.25, 0.0, 1.0));
		col *= lum;
		a = 1.0;
	}
	gl_FragColor = vec4(col, a * uOpacity * depthFade());
}
`;

export const glowVert = /* glsl */ `
uniform float uSize;
varying vec2 vUv;
varying float vDepth;
void main() {
	vUv = uv * 2.0 - 1.0;
	vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
	mv.xy += position.xy * uSize;
	vDepth = -mv.z;
	gl_Position = projectionMatrix * mv;
}
`;

export const glowFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
uniform float uCore;
uniform float uHot;
varying vec2 vUv;
varying float vDepth;
${fadeGlsl}
void main() {
	float r = length(vUv);
	if (r > 1.0) discard;
	float core = exp(-r * r * uCore);
	float halo = exp(-r * 4.5) * 0.55;
	float a = (core + halo) * (1.0 - smoothstep(0.7, 1.0, r));
	vec3 col = mix(uColor, vec3(1.0, 0.98, 0.94), clamp(core * uHot, 0.0, 1.0));
	gl_FragColor = vec4(col, a * uIntensity * depthFade());
}
`;

export const glassFrag = /* glsl */ `
uniform vec2 uSize;
uniform vec3 uTint;
uniform vec3 uEdgeColor;
uniform float uOpacity;
uniform float uEdge;
uniform float uEdgeW;
uniform float uFace;
uniform float uFrost;
uniform float uSheen;
uniform float uSheenPos;
uniform float uSeed;
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vViewW; varying vec3 vPosW; varying float vDepth;
${noiseGlsl}
${fadeGlsl}
void main() {
	vec2 p = vUv * uSize;
	vec2 q = (1.0 - vUv) * uSize;
	float dx = min(p.x, q.x);
	float dy = min(p.y, q.y);
	float d = min(dx, dy);
	float f = abs(dot(normalize(vNormalW), normalize(vViewW)));
	float fres = pow(1.0 - f, 3.0);
	// Chromatic dispersion at the edges: red bleeds slightly wider, blue narrower.
	float eR = exp(-d / (uEdgeW * 1.35));
	float eG = exp(-d / uEdgeW);
	float eB = exp(-d / (uEdgeW * 0.75));
	vec3 edge = vec3(eR * 0.95, eG, eB * 1.05) * uEdgeColor;
	float corner = exp(-(dx + dy) / (uEdgeW * 3.0));
	float frost = fbm(p * 3.1 + uSeed) * 0.7 + fbm(p * 11.0 - uSeed) * 0.3;
	float sheen = exp(-pow((p.x * 0.7 + p.y * 0.45 - uSheenPos) / 0.35, 2.0));
	vec3 face = uTint * (0.025 + 0.05 * frost * uFrost + 0.28 * fres + 0.07 * sheen * uSheen);
	vec3 col = face * uFace + edge * uEdge * (0.55 + 0.6 * fres) + uEdgeColor * corner * uEdge * 0.6;
	gl_FragColor = vec4(col, uOpacity * depthFade());
}
`;

export const coneFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uApexY;
uniform float uDir;     // +1 future cone, -1 past cone
uniform float uReveal;  // height revealed so far
uniform float uRing;    // spacing of wavefront rings
uniform float uPhase;
uniform float uGen;     // generator line count
uniform vec2 uApexXZ;
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vViewW; varying vec3 vPosW; varying float vDepth;
${fadeGlsl}
void main() {
	float h = (vPosW.y - uApexY) * uDir;
	if (h > uReveal || h < 0.0) discard;
	float f = abs(dot(normalize(vNormalW), normalize(vViewW)));
	float rim = pow(1.0 - f, 2.5);
	float rr = abs(fract(h / uRing - uPhase + 0.5) - 0.5) * uRing;
	float ring = exp(-rr / 0.012) * smoothstep(0.0, 0.3, h);
	vec2 rel = vPosW.xz - uApexXZ;
	float ang = atan(rel.y, rel.x);
	float g = abs(fract(ang / 6.2831853 * uGen + 0.5) - 0.5);
	float gen = exp(-g * h * 60.0) * 0.6;
	float front = exp(-(uReveal - h) * 6.0);
	float fall = 1.0 - smoothstep(0.75, 1.0, h / max(uReveal, 0.001)) * 0.4;
	float lum = 0.03 + rim * 0.5 + ring * 0.3 + gen * 0.08 + front * 0.6;
	gl_FragColor = vec4(uColor * lum * fall, uOpacity * depthFade());
}
`;

export const linesVert = /* glsl */ `
attribute float aAlpha;
varying float vAlpha;
varying vec3 vPosW;
varying float vDepth;
void main() {
	vAlpha = aAlpha;
	vec4 wp = modelMatrix * vec4(position, 1.0);
	vPosW = wp.xyz;
	vec4 mv = viewMatrix * wp;
	vDepth = -mv.z;
	gl_Position = projectionMatrix * mv;
}
`;

export const linesFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uNow;
uniform float uNowW;
uniform float uNowK;
uniform float uTop;  // threads exist only below uTop (drawn so far)
varying float vAlpha;
varying vec3 vPosW;
varying float vDepth;
${fadeGlsl}
void main() {
	if (vPosW.y > uTop) discard;
	float d = (vPosW.y - uNow) / uNowW;
	float now = exp(-d * d) * uNowK;
	vec3 col = mix(uColor, vec3(1.0, 0.97, 0.9), clamp(now * 0.5, 0.0, 1.0));
	gl_FragColor = vec4(col, vAlpha * uOpacity * (1.0 + now) * depthFade());
}
`;

export const shardVert = /* glsl */ `
attribute vec3 aBary;
varying vec3 vBary;
varying vec3 vNormalW; varying vec3 vViewW; varying float vDepth;
void main() {
	vBary = aBary;
	vec4 wp = modelMatrix * vec4(position, 1.0);
	vNormalW = normalize(mat3(modelMatrix) * normal);
	vViewW = normalize(cameraPosition - wp.xyz);
	vec4 mv = viewMatrix * wp;
	vDepth = -mv.z;
	gl_Position = projectionMatrix * mv;
}
`;

export const shardFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying vec3 vBary;
varying vec3 vNormalW; varying vec3 vViewW; varying float vDepth;
${fadeGlsl}
void main() {
	float e = min(min(vBary.x, vBary.y), vBary.z);
	float edge = exp(-e / 0.06);
	float f = abs(dot(normalize(vNormalW), normalize(vViewW)));
	float glint = pow(1.0 - f, 4.0);
	vec3 col = uColor * (0.08 + edge * 0.9 + glint * 0.6);
	gl_FragColor = vec4(col, uOpacity * depthFade());
}
`;
