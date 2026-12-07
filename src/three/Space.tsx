import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import {mulberry32} from '../lib/random';
import {noiseGlsl} from './shaders';
import {lightBlend, rgb} from './util';
import {C} from '../theme';

// The world the film lives in: a sky dome (deep space, or a pond at dusk),
// a starfield, and drifting dust that gives every camera move parallax and
// out-of-focus bokeh (our depth of field).

export type Env = {
	sky?: 'space' | 'dusk';
	nebula?: number; // 0..1 strength of nebula clouds
	stars?: number; // 0..1 starfield brightness
	dust?: number; // 0..1 dust/bokeh amount
	dustCenter?: [number, number, number];
	dustSize?: number; // extent of the dust cloud
	focus?: number; // focus distance (world units from camera)
	aperture?: number; // bokeh strength
	horizon?: number; // world y of the pond surface (dusk)
	seed?: number;
	gain?: number; // overall brightness of the world (0 = black)
	time: number;
};

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
	vDir = normalize(position);
	vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
	gl_Position = p.xyww; // always at the far plane
}
`;

const skyFrag = /* glsl */ `
uniform float uDusk;
uniform float uGain;
uniform float uNebula;
uniform float uSeed;
uniform vec3 uIndigo0;
uniform vec3 uIndigo1;
uniform vec3 uAmber;
uniform vec3 uCyan;
varying vec3 vDir;
${noiseGlsl}
float vnoise3(vec3 p) {
	// cheap 3D-ish noise from two 2D lookups
	return 0.5 * (vnoise(p.xy + p.z * 1.7) + vnoise(p.zx * 1.13 - p.y * 0.7));
}
float fbm3(vec3 p) {
	float s = 0.0, a = 0.5;
	for (int i = 0; i < 5; i++) { s += a * vnoise3(p); p = p * 2.03 + 11.7; a *= 0.5; }
	return s;
}
void main() {
	vec3 d = normalize(vDir);
	// --- deep space: indigo, with slow nebula clouds
	float n1 = fbm3(d * 2.2 + uSeed);
	float n2 = fbm3(d * 5.5 - uSeed * 1.3);
	float cloud = smoothstep(0.45, 0.85, n1) * (0.55 + 0.45 * n2);
	float band = exp(-pow((d.y * 0.8 + 0.25 * d.x - 0.1) / 0.35, 2.0)); // a faint galactic band
	vec3 space = mix(uIndigo0 * 0.8, uIndigo1, 0.35 + 0.5 * n2 * band);
	space += uNebula * (vec3(0.045, 0.055, 0.15) * cloud * (0.6 + band) + uCyan * 0.035 * smoothstep(0.6, 0.95, n2) * band + uAmber * 0.012 * cloud * band);
	// --- dusk over still water
	float e = d.y;
	vec3 skyUp = mix(vec3(0.075, 0.09, 0.22), uIndigo0 * 0.85, smoothstep(0.0, 0.55, e));
	vec3 glow = vec3(0.20, 0.22, 0.45) * exp(-e * 9.0) + uAmber * 0.075 * exp(-e * 38.0);
	vec3 above = skyUp + glow * step(0.0, e);
	// water: a darker, slightly blurred mirror of the sky near the horizon
	float w = -e;
	vec3 water = (vec3(0.11, 0.12, 0.28) * exp(-w * 10.0) + uAmber * 0.03 * exp(-w * 60.0)) * (0.55 + 0.1 * vnoise(vec2(d.x * 40.0, w * 400.0)));
	water += vec3(0.012, 0.014, 0.035);
	vec3 dusk = e >= 0.0 ? above : water;
	gl_FragColor = vec4(mix(space, dusk, uDusk) * uGain, 1.0);
}
`;

const starVert = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;
uniform float uTime;
uniform float uScale;
uniform float uDusk;
varying vec3 vColor;
varying float vA;
void main() {
	vec4 mv = modelViewMatrix * vec4(position, 1.0);
	gl_Position = projectionMatrix * mv;
	gl_Position.z = gl_Position.w * 0.9999;
	float tw = 0.75 + 0.25 * sin(uTime * (1.3 + aPhase) + aPhase * 37.0);
	vec3 dir = normalize(position);
	float sky = mix(1.0, smoothstep(0.04, 0.35, dir.y), uDusk); // at dusk: only higher sky, none in water
	vA = tw * sky;
	vColor = aColor;
	gl_PointSize = aSize * uScale;
}
`;

const starFrag = /* glsl */ `
uniform float uStars;
varying vec3 vColor;
varying float vA;
void main() {
	vec2 p = gl_PointCoord * 2.0 - 1.0;
	float r = length(p);
	if (r > 1.0) discard;
	float core = exp(-r * r * 9.0);
	float spike = exp(-abs(p.x) * 14.0) * exp(-abs(p.y) * 2.5) + exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 2.5);
	gl_FragColor = vec4(vColor, (core + spike * 0.25) * vA * uStars);
}
`;

const dustVert = /* glsl */ `
attribute float aSize;
attribute float aPhase;
uniform float uTime;
uniform float uScale;
uniform float uFocus;
uniform float uAperture;
uniform vec3 uCenter;
uniform float uExtent;
varying float vA;
varying float vCoc;
void main() {
	vec3 p = position * uExtent;
	// slow drift, wrapped inside the cloud
	p += vec3(sin(uTime * 0.05 + aPhase) * 0.6, uTime * 0.04 * (0.5 + fract(aPhase)), cos(uTime * 0.043 + aPhase * 2.0) * 0.6);
	p = mod(p + uExtent, 2.0 * uExtent) - uExtent;
	vec4 mv = modelViewMatrix * vec4(p + uCenter, 1.0);
	float z = -mv.z;
	float coc = abs(z - uFocus) / max(z, 0.1) * uAperture; // circle of confusion
	vCoc = coc;
	gl_Position = projectionMatrix * mv;
	float s = aSize * uScale / max(z, 0.5);
	gl_PointSize = clamp(s + coc * uScale * 0.06, 1.0, 180.0);
	vA = (z > 0.3 ? 1.0 : 0.0) * smoothstep(0.0, 4.0, z) / (1.0 + coc * coc * 2.0);
}
`;

const dustFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uDust;
varying float vA;
varying float vCoc;
void main() {
	vec2 p = gl_PointCoord * 2.0 - 1.0;
	float r = length(p);
	if (r > 1.0) discard;
	float sharp = exp(-r * r * 6.0);
	float disc = smoothstep(1.0, 0.8, r) * (0.55 + 0.45 * smoothstep(0.55, 0.95, r)); // bokeh: flat disc, brighter rim
	float k = clamp(vCoc * 1.5, 0.0, 1.0);
	gl_FragColor = vec4(uColor, mix(sharp, disc * 0.6, k) * vA * uDust);
}
`;

export const Space: React.FC<Env> = ({gain = 1, sky = 'space', nebula = 1, stars = 1, dust = 0.6, dustCenter = [0, 0, 0], dustSize = 14, focus = 20, aperture = 1, seed = 1, time}) => {
	const {size} = useThree();
	const scale = size.width / 1920;

	const skyMat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: skyVert,
				fragmentShader: skyFrag,
				side: THREE.BackSide,
				depthWrite: false,
				uniforms: {
					uDusk: {value: 0},
					uGain: {value: 1},
					uNebula: {value: 1},
					uSeed: {value: 1},
					uIndigo0: {value: rgb(C.indigo0)},
					uIndigo1: {value: rgb(C.indigo1)},
					uAmber: {value: rgb(C.amber)},
					uCyan: {value: rgb(C.cyan)},
				},
			}),
		[],
	);
	skyMat.uniforms.uDusk.value = sky === 'dusk' ? 1 : 0;
	skyMat.uniforms.uNebula.value = nebula;
	skyMat.uniforms.uGain.value = gain;
	skyMat.uniforms.uSeed.value = seed * 3.7;
	const skyGeo = useMemo(() => new THREE.SphereGeometry(1500, 64, 32), []);

	const starGeo = useMemo(() => {
		const r = mulberry32(seed * 101 + 7);
		const n = 7000;
		const pos = new Float32Array(n * 3);
		const sz = new Float32Array(n);
		const ph = new Float32Array(n);
		const col = new Float32Array(n * 3);
		for (let i = 0; i < n; i++) {
			// concentrate some stars toward the galactic band
			let x = r() * 2 - 1, y = r() * 2 - 1, z = r() * 2 - 1;
			const l = Math.hypot(x, y, z) || 1;
			x /= l; y /= l; z /= l;
			if (r() < 0.45) y = y * 0.35 + (0.1 - 0.25 * x) * 0.6;
			const l2 = Math.hypot(x, y, z) || 1;
			pos.set([(x / l2) * 1200, (y / l2) * 1200, (z / l2) * 1200], i * 3);
			const m = Math.pow(r(), 9);
			sz[i] = 1.6 + m * 9;
			ph[i] = r() * 6.28;
			const t = r();
			const c = t < 0.12 ? [1, 0.82, 0.6] : t < 0.4 ? [0.78, 0.88, 1] : [1, 0.97, 0.93];
			const b = 0.35 + 0.65 * Math.pow(r(), 2) + m;
			col.set([c[0] * b, c[1] * b, c[2] * b], i * 3);
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
		g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
		g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
		g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
		return g;
	}, [seed]);
	const starMat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: starVert,
				fragmentShader: starFrag,
				transparent: true,
				depthWrite: false,
				...lightBlend,
				uniforms: {uTime: {value: 0}, uScale: {value: 1}, uStars: {value: 1}, uDusk: {value: 0}},
			}),
		[],
	);
	starMat.uniforms.uTime.value = time;
	starMat.uniforms.uScale.value = scale;
	starMat.uniforms.uStars.value = stars * gain;
	starMat.uniforms.uDusk.value = sky === 'dusk' ? 1 : 0;

	const dustGeo = useMemo(() => {
		const r = mulberry32(seed * 17 + 3);
		const n = 700;
		const pos = new Float32Array(n * 3);
		const sz = new Float32Array(n);
		const ph = new Float32Array(n);
		for (let i = 0; i < n; i++) {
			pos.set([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1], i * 3);
			sz[i] = 6 + 14 * r();
			ph[i] = r() * 100;
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
		g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
		g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
		return g;
	}, [seed]);
	const dustMat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: dustVert,
				fragmentShader: dustFrag,
				transparent: true,
				depthWrite: false,
				depthTest: false,
				...lightBlend,
				uniforms: {
					uTime: {value: 0},
					uScale: {value: 1},
					uFocus: {value: 20},
					uAperture: {value: 1},
					uCenter: {value: new THREE.Vector3()},
					uExtent: {value: 14},
					uColor: {value: rgb('#C9D6FF')},
					uDust: {value: 0.5},
				},
			}),
		[],
	);
	const du = dustMat.uniforms;
	du.uTime.value = time;
	du.uScale.value = scale;
	du.uFocus.value = focus;
	du.uAperture.value = aperture;
	du.uCenter.value.set(...dustCenter);
	du.uExtent.value = dustSize;
	du.uDust.value = dust * 0.35 * gain;
	useEffect(() => () => {
		starGeo.dispose();
		dustGeo.dispose();
	}, [starGeo, dustGeo]);

	return (
		<group>
			<mesh geometry={skyGeo} material={skyMat} renderOrder={-10} frustumCulled={false} />
			{stars > 0 ? <points geometry={starGeo} material={starMat} renderOrder={-9} frustumCulled={false} /> : null}
			{dust > 0 ? <points geometry={dustGeo} material={dustMat} renderOrder={20} frustumCulled={false} /> : null}
		</group>
	);
};
