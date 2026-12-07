import React, {useLayoutEffect} from 'react';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {applyCam, type CamSpec} from '../lib/camera';
import {Space, type Env} from './Space';
import {Post} from './Post';
import {useTime} from '../lib/anim';
import {noise1} from '../lib/random';

const CameraRig: React.FC<{cam: CamSpec; w: number; h: number}> = ({cam, w, h}) => {
	const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
	useLayoutEffect(() => {
		applyCam(camera, cam, w, h);
	});
	return null;
};

const SHAKE = [noise1(901), noise1(902), noise1(903)];
/** A breath of handheld life: sub-degree drift, deterministic. */
export const breathe = (cam: CamSpec, t: number, amount = 1): CamSpec => {
	const d = Math.hypot(cam.pos[0] - cam.target[0], cam.pos[1] - cam.target[1], cam.pos[2] - cam.target[2]);
	const k = 0.0035 * d * amount;
	return {
		...cam,
		target: [cam.target[0] + SHAKE[0](t * 0.23) * k, cam.target[1] + SHAKE[1](t * 0.19) * k, cam.target[2] + SHAKE[2](t * 0.21) * k],
	};
};

export type StageEnv = Partial<Omit<Env, 'time'>> & {bloom?: number; threshold?: number; breath?: number};

/** Full-frame WebGL layer: sky, stars, dust, the scene, then the lens. */
export const Stage: React.FC<{cam: CamSpec; children: React.ReactNode; style?: React.CSSProperties; env?: StageEnv}> = ({cam, children, style, env = {}}) => {
	const {width, height} = useVideoConfig();
	const t = useTime();
	const {bloom = 0.55, threshold = 0.5, breath = 1, ...space} = env;
	return (
		<ThreeCanvas
			width={width}
			height={height}
			style={{position: 'absolute', inset: 0, ...style}}
			gl={{alpha: false, antialias: false, preserveDrawingBuffer: true}}
			dpr={1}
			flat
			linear
		>
			<CameraRig cam={breathe(cam, t, breath)} w={width} h={height} />
			<Space time={t} {...space} />
			{children}
			<Post bloom={bloom} threshold={threshold} />
		</ThreeCanvas>
	);
};
