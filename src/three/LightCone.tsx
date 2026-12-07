import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import type {V3} from '../lib/physics';
import {commonVert, coneFrag} from './shaders';
import {NO_FADE, rgb, type Fade, lightBlend} from './util';
import {C} from '../theme';

/** A light cone. Radius == height, so its wall is exactly 45 degrees in
 * c = 1 units (guardrail 1). There is deliberately no "angle" prop. */
export const LightCone: React.FC<{
	apex: V3;
	height: number;
	dir: 1 | -1; // future / past
	reveal?: number; // how far the light has spread (0..height)
	opacity?: number;
	phase?: number;
	ring?: number;
	color?: string;
	fade?: Fade;
}> = ({apex, height, dir, reveal = height, opacity = 1, phase = 0, ring = 0.5, color = C.cyan, fade = NO_FADE}) => {
	const geo = useMemo(() => {
		const g = new THREE.CylinderGeometry(dir > 0 ? height : 0, dir > 0 ? 0 : height, height, 128, 24, true);
		g.translate(0, (dir * height) / 2, 0);
		return g;
	}, [height, dir]);
	useEffect(() => () => geo.dispose(), [geo]);
	const mat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: commonVert,
				fragmentShader: coneFrag,
				transparent: true,
				depthWrite: false,
				side: THREE.DoubleSide,
				...lightBlend,
				uniforms: {
					uColor: {value: rgb(color)},
					uOpacity: {value: 1},
					uApexY: {value: 0},
					uApexXZ: {value: new THREE.Vector2()},
					uDir: {value: 1},
					uReveal: {value: 1},
					uRing: {value: 0.5},
					uPhase: {value: 0},
					uGen: {value: 24},
					uFade: {value: new THREE.Vector3(...NO_FADE)},
				},
			}),
		[],
	);
	const u = mat.uniforms;
	u.uColor.value = rgb(color);
	u.uOpacity.value = opacity;
	u.uApexY.value = apex[1];
	u.uApexXZ.value.set(apex[0], apex[2]);
	u.uDir.value = dir;
	u.uReveal.value = Math.max(0.0001, reveal);
	u.uRing.value = ring;
	u.uPhase.value = phase;
	u.uFade.value.set(...fade);
	if (opacity <= 0 || reveal <= 0) return null;
	return <mesh position={apex} geometry={geo} material={mat} renderOrder={1} frustumCulled={false} />;
};
