import { describe, expect, it } from 'vitest';
import { CameraScript } from '../../src/shared/scene/CameraScript.js';

function recorder() {
  const log = [];
  return {
    log,
    travelTo: (id) => log.push(`travel:${id}`),
    caption: (shot, index) => log.push(`caption:${index}`),
    end: () => log.push('end'),
  };
}

describe('kameraforgatókönyv', () => {
  const shots = [
    { cluster: 'forecast', caption: 'A', hold: 2 },
    { cluster: 'forecast', caption: 'B', hold: 2 },
    { cluster: 'regimes', caption: 'C' },
  ];
  const script = new CameraScript(shots, { travelSeconds: 1, captionDelay: 0.5, defaultHold: 3 });

  it('üres forgatókönyv nem hozható létre', () => {
    expect(() => new CameraScript([])).toThrow(RangeError);
  });

  it('a jelenetek egymás után következnek, az alapértelmezett kitartással', () => {
    expect(script.starts).toEqual([0, 3, 6]);
    expect(script.duration).toBe(10);
  });

  it('ugyanannál a fürtnél nem repül újra; a végén a rendező lezár', () => {
    const director = recorder();
    const timeline = script.compile(director);
    timeline.advance(10.01);
    expect(director.log).toEqual(['travel:forecast', 'caption:0', 'caption:1', 'travel:regimes', 'caption:2', 'end']);
  });

  it('idővel adagolva: a felirat a repülés után érkezik', () => {
    const director = recorder();
    const timeline = script.compile(director);
    timeline.advance(0.1);
    expect(director.log).toEqual(['travel:forecast']);
    timeline.advance(0.5);
    expect(director.log).toEqual(['travel:forecast', 'caption:0']);
  });
});
