import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import type {V3} from '../lib/physics';
import {mulberry32} from '../lib/random';
import {shardFrag, shardVert} from './shaders';
import {NO_FADE, rgb, type Fade, lightBlend} from './util';
import {C} from '../theme';

type Shard = {verts: THREE.Vector3[]; vel: THREE.Vector3; axis: THREE.Vector3; spin: number; delay: number};

/** Glass shards flying apart from a point. t = seconds since the break. */
export const Shards: React.FC<{
	origin: V3;
	t: number;
	count?: number;
	seed?: number;
	spread?: number;
	scale?: number;
	bias?: V3; // average direction of travel
	color?: string;
	opacity?: number;
	fade?: Fade;
}> = ({origin, t, count = 70, seed = 7, spread = 1.2, scale = 0.14, bias = [0, 0, 0], color = C.cyan, opacity = 1, fade = NO_FADE}) => {
	const shards = useMemo<Shard[]>(() => {
		const r = mulberry32(seed);
		return Array.from({length: count}, () => {
			const s = scale * (0.35 + r() * 1.1);
			const verts = [0, 1, 2].map((k) => {
				const a = (k / 3) * Math.PI * 2 + (r() - 0.5) * 1.4;
				const rr = s * (0.5 + r() * 0.8);
				return new THREE.Vector3(Math.cos(a) * rr, Math.sin(a) * rr, (r() - 0.5) * s * 0.3);
			});
			const dir = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
			const vel = dir.multiplyScalar(spread * (0.3 + r() * r() * 1.4)).add(new THREE.Vector3(...bias));
			return {verts, vel, axis: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), spin: (r() - 0.5) * 9, delay: r() * 0.08};
		});
	}, [count, seed, spread, scale, bias[0], bias[1], bias[2]]);

	const geo = useMemo(() => {
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 9), 3));
		g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 9), 3));
		const bary = new Float32Array(count * 9);
		for (let i = 0; i < count; i++) bary.set([1, 0, 0, 0, 1, 0, 0, 0, 1], i * 9);
		g.setAttribute('aBary', new THREE.BufferAttribute(bary, 3));
		return g;
	}, [count]);
	useEffect(() => () => geo.dispose(), [geo]);

	const pos = geo.getAttribute('position') as THREE.BufferAttribute;
	const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
	const q = new THREE.Quaternion();
	const o = new THREE.Vector3(...origin);
	shards.forEach((s, i) => {
		const tt = Math.max(0, t - s.delay);
		// Drag: shards decelerate, drift, and spin down.
		const travel = (1 - Math.exp(-tt * 2.2)) / 2.2;
		const c = o.clone().addScaledVector(s.vel, travel);
		q.setFromAxisAngle(s.axis, s.spin * travel);
		const v = s.verts.map((p) => p.clone().applyQuaternion(q).add(c));
		const n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0])).normalize();
		v.forEach((p, k) => {
			pos.setXYZ(i * 3 + k, p.x, p.y, p.z);
			nor.setXYZ(i * 3 + k, n.x, n.y, n.z);
		});
	});
	pos.needsUpdate = true;
	nor.needsUpdate = true;

	const mat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: shardVert,
				fragmentShader: shardFrag,
				transparent: true,
				depthWrite: false,
				side: THREE.DoubleSide,
				...lightBlend,
				uniforms: {uColor: {value: rgb(color)}, uOpacity: {value: 1}, uFade: {value: new THREE.Vector3(...NO_FADE)}},
			}),
		[],
	);
	mat.uniforms.uColor.value = rgb(color);
	mat.uniforms.uOpacity.value = opacity;
	mat.uniforms.uFade.value.set(...fade);
	if (opacity <= 0) return null;
	return <mesh geometry={geo} material={mat} renderOrder={4} frustumCulled={false} />;
};
