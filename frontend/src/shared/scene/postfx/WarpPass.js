import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const SAMPLES = 10;

/**
 * „Ugrás” utófeldolgozás: radiális elmosás egy képernyőpont felé, színszétválás
 * (chromatic aberration) és finom filmszemcse — egyetlen teljes képernyős lépésben.
 *
 * Erősség nélkül (warp = 0, szemcse = 0) a lépés kikapcsol, így nyugalmi
 * állapotban nem kerül GPU-időbe.
 */
const WarpShader = {
  uniforms: {
    tDiffuse: { value: null },
    uStrength: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uAberration: { value: 0 },
    uGrain: { value: 0 },
    uTime: { value: 0 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    uniform vec2 uCenter;
    uniform float uAberration;
    uniform float uGrain;
    uniform float uTime;
    uniform float uAspect;
    varying vec2 vUv;

    float random(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    vec3 sampleSplit(vec2 uv, vec2 dir, float amount) {
      float r = texture2D(tDiffuse, uv + dir * amount).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, uv - dir * amount).b;
      return vec3(r, g, b);
    }

    void main() {
      vec2 toCenter = uCenter - vUv;
      vec2 aspectVec = vec2(toCenter.x * uAspect, toCenter.y);
      float dist = length(aspectVec);
      vec2 dir = dist > 0.0001 ? normalize(toCenter) : vec2(0.0);

      // Radiális elmosás a középpont felé: a széleken erősebb, középen éles marad.
      vec3 color = vec3(0.0);
      float total = 0.0;
      float streak = uStrength * 0.12 * smoothstep(0.02, 0.9, dist);
      for (int i = 0; i < ${SAMPLES}; i++) {
        float t = float(i) / float(${SAMPLES - 1});
        float weight = 1.0 - t * 0.65;
        vec2 uv = vUv + toCenter * streak * t;
        color += sampleSplit(uv, dir, uAberration * dist * 0.018) * weight;
        total += weight;
      }
      color /= total;

      // Az ugrás csúcsán a középpont enyhén kifehéredik (fényalagút).
      color += vec3(0.55, 0.75, 1.0) * uStrength * 0.18 * (1.0 - smoothstep(0.0, 0.55, dist));

      // Filmszemcse: időben változó, a sötét részeken kevésbé látszik.
      float noise = random(vUv * vec2(1920.0, 1080.0) + fract(uTime * 37.0)) - 0.5;
      color += noise * uGrain * (0.35 + 0.65 * dot(color, vec3(0.333)));

      gl_FragColor = vec4(color, 1.0);
    }
  `,
};

export class WarpPass extends ShaderPass {
  constructor() {
    super(WarpShader);
    this.enabled = false;
  }

  /**
   * @param {{ strength: number, aberration: number, grain: number, center: {x:number, y:number}, time: number, aspect: number }} state
   *   `center` normalizált képernyő-koordináta (0..1, a bal alsó sarokból)
   */
  setState({ strength, aberration, grain, center, time, aspect }) {
    const uniforms = this.uniforms;
    uniforms.uStrength.value = strength;
    uniforms.uAberration.value = aberration;
    uniforms.uGrain.value = grain;
    uniforms.uCenter.value.set(center.x, center.y);
    uniforms.uTime.value = time;
    uniforms.uAspect.value = aspect;
    this.enabled = strength > 0.001 || aberration > 0.001 || grain > 0.001;
  }
}
