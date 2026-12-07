import {useEffect, useMemo} from 'react';
import {useFrame, useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Lens: bloom on the bright emitters, then a subtle filmic finish
// (soft highlight roll-off, faint chromatic fringe toward the edges).
const LensShader = {
	uniforms: {tDiffuse: {value: null as THREE.Texture | null}, uCA: {value: 0.0012}, uAspect: {value: 16 / 9}},
	vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
	fragmentShader: /* glsl */ `
	uniform sampler2D tDiffuse; uniform float uCA; uniform float uAspect; varying vec2 vUv;
	void main(){
		vec2 c = vUv - 0.5;
		float r2 = dot(c * vec2(uAspect, 1.0), c * vec2(uAspect, 1.0));
		vec2 off = c * uCA * r2 * 4.0;
		vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
		gl_FragColor = vec4(min(col, vec3(1.0)), 1.0);
	}`,
};

const ClampShader = {
	uniforms: {tDiffuse: {value: null as THREE.Texture | null}},
	vertexShader: LensShader.vertexShader,
	fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = vec4(min(texture2D(tDiffuse, vUv).rgb, vec3(1.0)), 1.0); }`,
};

export const Post: React.FC<{bloom?: number; radius?: number; threshold?: number}> = ({bloom = 0.55, radius = 0.45, threshold = 0.5}) => {
	const {gl, scene, camera, size} = useThree();
	const {composer, bloomPass} = useMemo(() => {
		const rt = new THREE.WebGLRenderTarget(size.width, size.height, {type: THREE.HalfFloatType, samples: 4});
		const composer = new EffectComposer(gl, rt);
		composer.setPixelRatio(1);
		composer.addPass(new RenderPass(scene, camera));
		// Light stacks additively in float; clip to display range first, exactly
		// like the screen would, so colors stay on the color script.
		composer.addPass(new ShaderPass(ClampShader));
		const bloomPass = new UnrealBloomPass(new THREE.Vector2(size.width, size.height), bloom, radius, threshold);
		composer.addPass(bloomPass);
		const lens = new ShaderPass(LensShader);
		lens.uniforms.uAspect.value = size.width / size.height;
		composer.addPass(lens);
		return {composer, bloomPass};
	}, [gl, scene, camera, size.width, size.height]);
	useEffect(() => () => composer.dispose(), [composer]);
	bloomPass.strength = bloom;
	bloomPass.radius = radius;
	bloomPass.threshold = threshold;
	useFrame(() => {
		composer.render();
	}, 1);
	return null;
};
