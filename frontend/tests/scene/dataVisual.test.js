import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DataVisual } from '../../src/shared/scene/stage/DataVisual.js';

class Probe extends DataVisual {
  build(data) {
    this.built = data;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    this.group.add(this.mesh);
    this.pickables.push(this.mesh);
  }
}

describe('DataVisual (Template Method)', () => {
  it('az alaposztály nem példányosítható', () => {
    expect(() => new DataVisual()).toThrow(TypeError);
  });

  it('a mount a build horgot hívja, adat nélkül alvó állapotban', () => {
    const visual = new Probe().mount(undefined);
    expect(visual.built).toBeNull();
    expect(visual.dormant).toBe(true);
    expect(new Probe().mount({ a: 1 }).dormant).toBe(false);
  });

  it('a build nélküli leszármazott beszédes hibát ad', () => {
    class Broken extends DataVisual {}
    expect(() => new Broken().mount(null)).toThrow(/Broken\.build/);
  });

  it('a dispose kiüríti a csoportot és a kijelölhető elemeket', () => {
    const visual = new Probe().mount({});
    let disposed = false;
    visual.mesh.geometry.addEventListener('dispose', () => {
      disposed = true;
    });
    visual.dispose();
    expect(disposed).toBe(true);
    expect(visual.group.children).toHaveLength(0);
    expect(visual.pickables).toHaveLength(0);
  });

  it('az alapkeretezés érvényes kameraállás', () => {
    const { position, target } = new Probe().mount(null).framing();
    expect(position.distanceTo(target)).toBeGreaterThan(0);
  });
});
