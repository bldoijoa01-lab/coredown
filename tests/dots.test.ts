import { describe, expect, it } from 'vitest';
import { beastRig, type BeastKey } from '../src/client/three/beasts';
import { personRig } from '../src/client/three/people';
import { Rig } from '../src/client/three/rig';

const person = (style: number, look = {}): Rig => personRig({ shirt: '#e8eef6', hair: '#3a2a26', style, look });

describe('도트로 쌓은 몸', () => {
  it('속이 찬 상자는 여섯 면만 남고 크기가 그대로다', () => {
    const r = new Rig(); r.dot = 0.1; r.bone('a', '', 0, 1, 0).as('plain').box(0, 0, 0, 0.4, 0.3, 0.2, '#ff0000');
    const g = r.geometry; g.computeBoundingBox();
    // 4×3×2 도트: 겉면은 2×(12+8+6)
    expect(g.index!.count / 6).toBe(52);
    expect(g.boundingBox!.min.toArray().map((v) => Math.round(v * 10))).toEqual([-2, 10, -1]); expect(g.boundingBox!.max.toArray().map((v) => Math.round(v * 10))).toEqual([2, 13, 1]);
  });

  it('사람은 모든 마디에 도트가 있고 너무 무겁지 않다', () => {
    const look = { wear: { kind: 'plate', main: '#9aa4b0', lining: '#554433' }, hat: '#775533', pack: '#8a6a40', gloves: '#665544', shoes: '#443322' };
    for (const r of [person(0), person(1), person(2), person(0, look)]) {
      const g = r.geometry, bones = new Set(Array.from({ length: g.getAttribute('position').count }, (_, k) => g.getAttribute('skinIndex').getX(k)));
      expect(bones.size).toBe(r.joints.length);
      expect(g.index!.count / 3).toBeLessThan(10000);
      expect(Array.from(g.getAttribute('position').array).every(Number.isFinite)).toBe(true);
    }
  });

  it('얼굴에 두 눈이 좌우로 똑같이 있다', () => {
    const g = person(0).geometry, at = g.getAttribute('position'), tint = g.getAttribute('color'), nose = g.getAttribute('normal'), eyes = { left: 0, right: 0 };
    for (let k = 0; k < at.count; k += 4) if (at.getZ(k) > 0.14 && at.getY(k) > 1.15 && at.getY(k) < 1.28 && nose.getZ(k) > 0.5 && tint.getX(k) + tint.getY(k) + tint.getZ(k) < 0.12) { const x = (at.getX(k) + at.getX(k + 2)) / 2; if (x > 0) eyes.left++; else eyes.right++; }
    expect(eyes.left).toBeGreaterThan(1); expect(eyes.left).toBe(eyes.right);
  });

  it('적과 동물은 다리와 턱까지 모든 마디에 도트가 있고 너무 무겁지 않다', () => {
    const kinds: BeastKey[] = ['charger', 'charger2', 'charger3', 'burrower', 'attracted', 'flyer', 'tank', 'spore', 'grazer', 'beast', 'rockback', 'spitter', 'firemane', 'cavebear', 'frosthorn', 'magmaw', 'nest_large'];
    for (const key of kinds) for (const boss of [false, true]) {
      const r = beastRig(key, boss), g = r.geometry, bones = new Set(Array.from({ length: g.getAttribute('position').count }, (_, k) => g.getAttribute('skinIndex').getX(k)));
      expect(bones.size, key).toBe(r.joints.length);
      expect(g.index!.count / 3, key).toBeLessThan(boss ? 26000 : 13000);
    }
  });
});
