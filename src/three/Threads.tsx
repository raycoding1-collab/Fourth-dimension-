import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {linesFrag, linesVert} from './shaders';
import {NO_FADE, rgb, type Fade, lightBlend} from './util';
import {C} from '../theme';

/** Thousands of hair-thin worldlines in one draw call (the loom). */
export const Threads: React.FC<{
	positions: Float32Array; // line segment pairs
	alphas: Float32Array;
	color?: string;
	opacity?: number;
	now?: number;
	nowW?: number;
	nowK?: number;
	top?: number;
	fade?: Fade;
}> = ({positions, alphas, color = C.amber, opacity = 1, now = -1e9, nowW = 0.3, nowK = 0, top = 1e9, fade = NO_FADE}) => {
	const geo = useMemo(() => {
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
		g.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
		return g;
	}, [positions, alphas]);
	useEffect(() => () => geo.dispose(), [geo]);
	const mat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: linesVert,
				fragmentShader: linesFrag,
				transparent: true,
				depthWrite: false,
				...lightBlend,
				uniforms: {
					uColor: {value: rgb(color)},
					uOpacity: {value: 1},
					uNow: {value: 0},
					uNowW: {value: 0.3},
					uNowK: {value: 0},
					uTop: {value: 1e9},
					uFade: {value: new THREE.Vector3(...NO_FADE)},
				},
			}),
		[],
	);
	const u = mat.uniforms;
	u.uColor.value = rgb(color);
	u.uOpacity.value = opacity;
	u.uNow.value = now;
	u.uNowW.value = nowW;
	u.uNowK.value = nowK;
	u.uTop.value = top;
	u.uFade.value.set(...fade);
	if (opacity <= 0) return null;
	return <lineSegments geometry={geo} material={mat} renderOrder={2} frustumCulled={false} />;
};
