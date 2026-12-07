import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import type {V3} from '../lib/physics';
import {commonVert, glassFrag} from './shaders';
import {NO_FADE, rgb, type Fade, lightBlend} from './util';
import {C} from '../theme';

/** A thin sheet of frosted glass whose edges catch the light.
 * Fresnel-edge shader (the spec's sanctioned fallback for transmission):
 * dozens of stacked sheets stay cheap and look identical in every renderer. */
export const GlassSheet: React.FC<{
	position: V3;
	size: [number, number];
	rotation?: V3; // default: horizontal (a moment of time)
	tint?: string;
	edgeColor?: string;
	opacity?: number;
	edge?: number;
	edgeW?: number;
	face?: number;
	frost?: number;
	sheen?: number;
	sheenPos?: number;
	seed?: number;
	fade?: Fade;
}> = ({
	position,
	size,
	rotation = [-Math.PI / 2, 0, 0],
	tint = '#B9C8FF',
	edgeColor = C.white,
	opacity = 1,
	edge = 0.8,
	edgeW = 0.02,
	face = 1,
	frost = 1,
	sheen = 1,
	sheenPos = 1,
	seed = 0,
	fade = NO_FADE,
}) => {
	const geo = useMemo(() => new THREE.PlaneGeometry(size[0], size[1]), [size[0], size[1]]);
	useEffect(() => () => geo.dispose(), [geo]);
	const mat = useMemo(
		() =>
			new THREE.ShaderMaterial({
				vertexShader: commonVert,
				fragmentShader: glassFrag,
				transparent: true,
				depthWrite: false,
				side: THREE.DoubleSide,
				...lightBlend,
				uniforms: {
					uSize: {value: new THREE.Vector2()},
					uTint: {value: rgb(tint)},
					uEdgeColor: {value: rgb(edgeColor)},
					uOpacity: {value: 1},
					uEdge: {value: 1},
					uEdgeW: {value: 0.02},
					uFace: {value: 1},
					uFrost: {value: 1},
					uSheen: {value: 1},
					uSheenPos: {value: 1},
					uSeed: {value: 0},
					uFade: {value: new THREE.Vector3(...NO_FADE)},
				},
			}),
		[],
	);
	const u = mat.uniforms;
	u.uSize.value.set(size[0], size[1]);
	u.uTint.value = rgb(tint);
	u.uEdgeColor.value = rgb(edgeColor);
	u.uOpacity.value = opacity;
	u.uEdge.value = edge;
	u.uEdgeW.value = edgeW;
	u.uFace.value = face;
	u.uFrost.value = frost;
	u.uSheen.value = sheen;
	u.uSheenPos.value = sheenPos;
	u.uSeed.value = seed;
	u.uFade.value.set(...fade);
	if (opacity <= 0) return null;
	return <mesh position={position} rotation={rotation} geometry={geo} material={mat} renderOrder={1} frustumCulled={false} />;
};
