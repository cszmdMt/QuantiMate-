import * as THREE from 'three';

const vertexShader = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aAlpha;

  uniform float uTime;
  uniform float uScale;
  uniform float uBoost;
  uniform float uTwinkle;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float speed = 0.6 + fract(aPhase * 7.13) * 1.8;
    float wave = 0.5 + 0.5 * sin(uTime * speed + aPhase * 6.2831);
    float twinkle = 1.0 - uTwinkle + uTwinkle * wave;

    vColor = aColor * (1.0 + uBoost * 0.9);
    vAlpha = aAlpha * twinkle;

    gl_PointSize = aSize * uScale * (1.0 + uBoost * 0.35) / max(-mvPosition.z, 0.001);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uOpacity;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float hot = smoothstep(0.32, 0.0, d);
    float glow = pow(1.0 - d, 2.4);
    float alpha = (glow * 0.8 + hot * 0.9) * vAlpha * uOpacity;
    gl_FragColor = vec4(vColor + vec3(hot * 0.35), alpha);
  }
`;

/**
 * Kör alakú, lágy szélű, additív fénypont-anyag. A pontméret világ-
 * egységben értendő: az `uScale` a nézet magasságából és a látószögből
 * számolt vetítési szorzó (lásd `computePointScale`).
 */
export function createPointMaterial({ twinkle = 0.35, opacity = 1 } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uTime: { value: 0 },
      uScale: { value: 800 },
      uBoost: { value: 0 },
      uTwinkle: { value: twinkle },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function computePointScale(drawingBufferHeight, fovDegrees) {
  return (drawingBufferHeight * 0.5) / Math.tan(THREE.MathUtils.degToRad(fovDegrees) * 0.5);
}

/** Pontfelhő-geometria a pontanyag attribútumaival. */
export function createPointGeometry({ positions, colors, sizes, phases, alphas }) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  return geometry;
}
