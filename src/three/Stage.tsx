import React, {useLayoutEffect} from 'react';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {applyCam, type CamSpec} from '../lib/camera';

const CameraRig: React.FC<{cam: CamSpec; w: number; h: number}> = ({cam, w, h}) => {
	const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
	useLayoutEffect(() => {
		applyCam(camera, cam, w, h);
	});
	return null;
};

/** Full-frame transparent WebGL layer driven by a deterministic camera. */
export const Stage: React.FC<{cam: CamSpec; children: React.ReactNode; style?: React.CSSProperties}> = ({cam, children, style}) => {
	const {width, height} = useVideoConfig();
	return (
		<ThreeCanvas
			width={width}
			height={height}
			style={{position: 'absolute', inset: 0, ...style}}
			gl={{alpha: true, antialias: true, preserveDrawingBuffer: true}}
			dpr={1}
			flat
			linear
		>
			<CameraRig cam={cam} w={width} h={height} />
			{children}
		</ThreeCanvas>
	);
};
