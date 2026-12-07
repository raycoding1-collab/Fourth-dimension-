import * as THREE from 'three';
import {lerp} from './anim';
import type {V3} from './physics';

export type CamSpec = {
	pos: V3;
	target: V3;
	fov: number; // vertical, degrees
	roll?: number; // radians
	/** Horizontal shift of the image center, as a fraction of frame width (+ = subject moves right). */
	shiftX?: number;
	shiftY?: number;
};

export const lerpCam = (a: CamSpec, b: CamSpec, t: number): CamSpec => ({
	pos: [lerp(a.pos[0], b.pos[0], t), lerp(a.pos[1], b.pos[1], t), lerp(a.pos[2], b.pos[2], t)],
	target: [lerp(a.target[0], b.target[0], t), lerp(a.target[1], b.target[1], t), lerp(a.target[2], b.target[2], t)],
	fov: lerp(a.fov, b.fov, t),
	roll: lerp(a.roll ?? 0, b.roll ?? 0, t),
	shiftX: lerp(a.shiftX ?? 0, b.shiftX ?? 0, t),
	shiftY: lerp(a.shiftY ?? 0, b.shiftY ?? 0, t),
});

/** Apply a CamSpec to a three.js camera. Used by the renderer AND by the
 * HTML label layer, so labels sit exactly on their 3D anchors. */
export const applyCam = (cam: THREE.PerspectiveCamera, s: CamSpec, w: number, h: number) => {
	cam.fov = s.fov;
	cam.aspect = w / h;
	cam.near = 0.05;
	cam.far = 2000;
	cam.position.set(...s.pos);
	cam.up.set(0, 1, 0);
	cam.lookAt(new THREE.Vector3(...s.target));
	if (s.roll) cam.rotateZ(s.roll);
	if (s.shiftX || s.shiftY) {
		cam.setViewOffset(w, h, -(s.shiftX ?? 0) * w, (s.shiftY ?? 0) * h, w, h);
	} else {
		cam.clearViewOffset();
	}
	cam.updateProjectionMatrix();
	cam.updateMatrixWorld(true);
};

/** World point -> pixel coordinates (and whether it is in front of the camera). */
export const projector = (s: CamSpec, w: number, h: number) => {
	const cam = new THREE.PerspectiveCamera();
	applyCam(cam, s, w, h);
	return (p: V3) => {
		const v = new THREE.Vector3(...p).project(cam);
		return {x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z < 1};
	};
};
