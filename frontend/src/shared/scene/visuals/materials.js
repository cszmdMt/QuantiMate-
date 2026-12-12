import * as THREE from 'three';

/**
 * Az adatnézetek közös anyagai (Factory). Egységes, HUD-szerű látvány:
 * additív, élein felizzó (fresnel) „holografikus üveg”.
 */

const glassVertex = /* glsl */ `
  attribute vec3 color;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vColor;
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = viewMatrix * world;
    vView = normalize(-mv.xyz);
    vColor = color;
    gl_Position = projectionMatrix * mv;
  }
`;

const glassFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uFlow;
  uniform float uUseVertexColor;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vColor;
  varying vec3 vWorld;
  void main() {
    float facing = abs(dot(normalize(vNormal), normalize(vView)));
    float fresnel = pow(1.0 - facing, 2.2);
    // Lassan végigfutó fénycsíkok (a jövő felé áramlás érzete).
    float stripe = uFlow * smoothstep(0.92, 1.0, sin(vWorld.x * 0.55 - uTime * 2.2) * 0.5 + 0.5);
    vec3 base = mix(uColor, vColor, uUseVertexColor);
    float alpha = uOpacity * (0.18 + fresnel * 1.15) + stripe * 0.25;
    gl_FragColor = vec4(base * (0.6 + fresnel * 1.2 + stripe), alpha);
  }
`;

/**
 * Holografikus üveg: a felület szemből szinte átlátszó, élben felizzik.
 * @param {{ color?: string|THREE.Color, opacity?: number, flow?: number, vertexColors?: boolean }} [options]
 */
export function createHoloGlassMaterial({ color = '#38bdf8', opacity = 0.35, flow = 0, vertexColors = false } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: glassVertex,
    fragmentShader: glassFragment,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
      uFlow: { value: flow },
      uUseVertexColor: { value: vertexColors ? 1 : 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/** Additív, ragyogó vonalanyag (csúcsszínekkel vagy egyszínű). */
export function createGlowLineMaterial({ color = '#ffffff', opacity = 0.8, vertexColors = false } = {}) {
  return new THREE.LineBasicMaterial({
    color: vertexColors ? 0xffffff : color,
    vertexColors,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Kör alakú, lágy szélű pontok (pl. realizált árak, részecskék). */
export function createGlowPointsMaterial({ color = '#ffffff', size = 0.8, opacity = 0.95, vertexColors = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  return new THREE.PointsMaterial({
    map: texture,
    color: vertexColors ? 0xffffff : color,
    vertexColors,
    size,
    sizeAttenuation: true,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Cső „loft”: körök sorozatából zárt csőfelület. Minden gyűrű egy x pozíción
 * áll, (cy, 0) középponttal és r sugárral az y–z síkban.
 * @param {{ x: number, cy: number, r: number }[]} rings
 * @param {number} [segments] a kör felbontása
 */
export function loftTube(rings, segments = 48) {
  const positions = new Float32Array(rings.length * (segments + 1) * 3);
  const indices = [];
  rings.forEach((ring, i) => {
    for (let s = 0; s <= segments; s += 1) {
      const angle = (s / segments) * Math.PI * 2;
      const k = (i * (segments + 1) + s) * 3;
      positions[k] = ring.x;
      positions[k + 1] = ring.cy + Math.cos(angle) * ring.r;
      positions[k + 2] = Math.sin(angle) * ring.r;
    }
  });
  for (let i = 0; i < rings.length - 1; i += 1) {
    for (let s = 0; s < segments; s += 1) {
      const a = i * (segments + 1) + s;
      const b = a + segments + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Egyetlen gyűrű vonalként (a jelölt szeletekhez). */
export function ringPoints(x, cy, r, segments = 64) {
  const points = [];
  for (let s = 0; s <= segments; s += 1) {
    const angle = (s / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(x, cy + Math.cos(angle) * r, Math.sin(angle) * r));
  }
  return points;
}
