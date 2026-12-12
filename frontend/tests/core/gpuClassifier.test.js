import { describe, expect, it } from 'vitest';
import { classifyGpu } from '../../src/core/quality/GpuClassifier.js';

describe('GPU-besorolás', () => {
  it.each([
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ultra'],
    ['ANGLE (AMD, AMD Radeon RX 7800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ultra'],
    ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0)', 'ultra'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'normal'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'normal'],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 'normal'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 'eco'],
    ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)', 'eco'],
    ['Valami ismeretlen kártya', 'normal'],
  ])('%s → %s', (renderer, expected) => {
    expect(classifyGpu({ renderer, cores: 8, memoryGb: 16 })).toBe(expected);
  });

  it('WebGL2 nélkül, vagy nagyon gyenge gépen takarékos', () => {
    expect(classifyGpu({ renderer: 'NVIDIA GeForce RTX 4090', webgl2: false })).toBe('eco');
    expect(classifyGpu({ renderer: 'NVIDIA GeForce RTX 4090', cores: 2 })).toBe('eco');
    expect(classifyGpu({ renderer: 'NVIDIA GeForce RTX 4090', memoryGb: 2 })).toBe('eco');
  });
});
