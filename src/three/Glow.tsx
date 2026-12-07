import React, {useMemo} from 'react';
import * as THREE from 'three';
import type {V3} from '../lib/physics';
import {glowFrag, glowVert} from './shaders';
import {NO_FADE, rgb, type Fade, lightBlend} from './util';
import {C} from '../theme';

const plane = new THREE.PlaneGeometry(1, 1);

/** A camera-facing point of light (firefly, event, clock tick). */
export const Glow: React.FC<{
	position: V3;
	size?: number;
	color?: string;
	intensity?: number;
	core?: number; // larger = tighter core
	hot?: number; // how white the core gets
	fade?: Fade;
}> = ({position, size = 0.4, color = C.amber, intensity = 1, core = 30, hot = 1, fade = NO_FADE}) => {
	const mat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: glowVert,
				fragmentShader: glowFrag,
				transparent: true,
				depthWrite: false,
				depthTest: false,
				...lightBlend,
				uniforms: {
					uSize: {value: 1},
					uColor: {value: rgb(color)},
					uIntensity: {value: 1},
					uCore: {value: 30},
					uHot: {value: 1},
					uFade: {value: new THREE.Vector3(...NO_FADE)},
				},
			}),
		[],
	);
	mat.uniforms.uSize.value = size;
	mat.uniforms.uColor.value = rgb(color);
	mat.uniforms.uIntensity.value = intensity;
	mat.uniforms.uCore.value = core;
	mat.uniforms.uHot.value = hot;
	mat.uniforms.uFade.value.set(...fade);
	if (intensity <= 0) return null;
	return <mesh position={position} geometry={plane} material={mat} renderOrder={5} frustumCulled={false} />;
};
