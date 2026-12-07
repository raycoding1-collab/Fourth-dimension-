import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import type {V3} from '../lib/physics';
import {commonVert, filamentFrag} from './shaders';
import {NO_FADE, PolyCurve, rgb, type Fade, lightBlend} from './util';
import {C} from '../theme';

export type FilamentProps = {
	points: V3[];
	color?: string;
	radius?: number;
	haloRadius?: number;
	progress?: number; // 0..1 drawn so far (arc length)
	start?: number; // 0..1 erased from the tail
	opacity?: number;
	tip?: number; // brightness of the leading tip
	halo?: number; // glow strength
	base?: number;
	blinks?: number[];
	blinkW?: number;
	blinkK?: number;
	flicker?: number;
	fade?: Fade;
	segments?: number;
	radial?: number;
	endFade?: number; // world length over which the ends fade out
};

const makeMat = (halo: boolean) =>
	new THREE.ShaderMaterial({
		vertexShader: commonVert,
		fragmentShader: filamentFrag,
		transparent: true,
		depthWrite: false,
		...lightBlend,
		side: halo ? THREE.DoubleSide : THREE.FrontSide,
		uniforms: {
			uColor: {value: rgb(C.amber)},
			uProgress: {value: 1},
			uStart: {value: 0},
			uOpacity: {value: 1},
			uTip: {value: 1},
			uLen: {value: 1},
			uHalo: {value: halo ? 0.35 : 0},
			uBase: {value: 1},
			uBlinks: {value: new Array(8).fill(-10)},
			uBlinkW: {value: 0.02},
			uBlinkK: {value: 0},
			uFlicker: {value: 1},
			uEndFade: {value: 0.2},
			uFade: {value: new THREE.Vector3(...NO_FADE)},
		},
	});

export const Filament: React.FC<FilamentProps> = ({
	points,
	color = C.amber,
	radius = 0.025,
	haloRadius,
	progress = 1,
	start = 0,
	opacity = 1,
	tip = 1,
	halo = 0.35,
	base = 1,
	blinks = [],
	blinkW = 0.02,
	blinkK = 0,
	flicker = 1,
	fade = NO_FADE,
	segments,
	radial = 10,
	endFade = 0.25,
}) => {
	const curve = useMemo(() => new PolyCurve(points), [points]);
	const segs = segments ?? Math.min(1600, Math.max(64, Math.round(curve.total * 40)));
	const core = useMemo(() => new THREE.TubeGeometry(curve, segs, radius, radial, false), [curve, segs, radius, radial]);
	const hr = haloRadius ?? radius * 6;
	const haloGeo = useMemo(() => new THREE.TubeGeometry(curve, segs, hr, radial, false), [curve, segs, hr, radial]);
	const coreMat = useMemo(() => makeMat(false), []);
	const haloMat = useMemo(() => makeMat(true), []);
	useEffect(() => () => {
		core.dispose();
		haloGeo.dispose();
	}, [core, haloGeo]);

	for (const [m, isHalo] of [[coreMat, false], [haloMat, true]] as const) {
		const u = m.uniforms;
		u.uColor.value = rgb(color);
		u.uProgress.value = progress;
		u.uStart.value = start;
		u.uOpacity.value = opacity;
		u.uTip.value = tip;
		u.uLen.value = curve.total;
		u.uHalo.value = isHalo ? halo : 0;
		u.uBase.value = base;
		const b = new Array(8).fill(-10);
		blinks.slice(0, 8).forEach((x, i) => (b[i] = x));
		u.uBlinks.value = b;
		u.uBlinkW.value = blinkW;
		u.uBlinkK.value = blinkK;
		u.uFlicker.value = flicker;
		u.uEndFade.value = Math.max(1e-4, endFade);
		u.uFade.value.set(...fade);
	}
	if (progress <= start || opacity <= 0) return null;
	return (
		<group>
			{halo > 0 ? <mesh geometry={haloGeo} material={haloMat} renderOrder={2} frustumCulled={false} /> : null}
			<mesh geometry={core} material={coreMat} renderOrder={3} frustumCulled={false} />
		</group>
	);
};
