import type { InstancedBufferGeometry, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Fires, type Fire, type Halo } from '../src/client/three/fires';
import { pulse } from '../src/client/three/lamps';

const count = (fires: Fires, k: number): number => (((fires.group.children[k] as Mesh).geometry) as InstancedBufferGeometry).instanceCount;

describe('불꽃과 후광', () => {
  it('불빛은 꺼지거나 눈부시지 않을 만큼만 흔들린다', () => {
    for (const fire of [true, false]) for (let t = 0; t < 60; t += 0.05) { const k = pulse({ seed: 7, fire }, t); expect(k).toBeGreaterThan(0.8); expect(k).toBeLessThan(1.05); }
  });

  it('불이 아무리 많아도 정한 수만큼만 그리고, 낮은 품질에서는 덜 그린다', () => {
    const fires = new Fires(), one = (k: number): Fire => ({ x: k, y: 0, z: k * 2, size: 1, kind: 'fire', color: '#ff8a2c' }), halo = (k: number): Halo => ({ x: k, y: 1, z: 0, size: 2, lamp: { color: '#ff9a3c', power: 1, seed: k } });
    fires.draw([one(1)], [halo(1)], 1, false);
    const full = count(fires, 0);
    fires.draw([one(1)], [halo(1)], 1, true);
    expect(count(fires, 0)).toBeLessThan(full);
    expect(count(fires, 1)).toBe(1);
    fires.draw(Array.from({ length: 900 }, (_, k) => one(k)), Array.from({ length: 900 }, (_, k) => halo(k)), 1, false);
    expect(count(fires, 0)).toBe(1400);
    expect(count(fires, 1)).toBe(160);
  });
});
