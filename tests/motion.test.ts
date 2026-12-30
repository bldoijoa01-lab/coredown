import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { POP_SEC, popScale, turnToward } from '../src/client/render/motion';
import { beastRig, poseBeast, type BeastKey } from '../src/client/three/beasts';
import { stance } from '../src/client/three/cast';
import { personRig, posePerson } from '../src/client/three/people';
import { Puppet } from '../src/client/three/rig';

const BEASTS: BeastKey[] = ['charger', 'charger2', 'charger3', 'burrower', 'attracted', 'flyer', 'tank', 'spore', 'grazer', 'beast', 'rockback', 'spitter', 'firemane', 'cavebear', 'frosthorn', 'magmaw', 'mound', 'nest_small', 'nest_medium', 'nest_large', 'drone', 'bag'];

describe('움직임', () => {
  it('포신은 가까운 쪽으로 돈다', () => {
    expect(turnToward(3, -3, 0.5)).toBeGreaterThan(3);
    expect(Math.cos(turnToward(3, -3, 1))).toBeCloseTo(Math.cos(-3));
  });

  it('새로 놓인 물건은 끝나면 원래 크기다', () => {
    expect(popScale(0).y).toBeLessThan(0.4);
    expect(popScale(POP_SEC)).toEqual({ x: 1, y: 1 });
  });

  it('사람과 적의 몸은 어떤 자세에서도 마디가 빠지거나 어긋나지 않는다', () => {
    const paint = new THREE.MeshLambertMaterial(), base = { ...stance(), time: 1.3, seed: 2, walk: 1, moving: 1 };
    const look = { wear: { kind: 'core' as const, main: '#888888', lining: '#444444' }, pack: '#885533', hat: '#336633', gloves: '#553322', shoes: '#332211' };
    const bodies = [
      ...[{}, look].flatMap((l) => [0, 1, 2].map((style) => ({ rig: personRig({ shirt: '#e8eef6', hair: '#3a2a26', style, look: l }), pose: posePerson }))),
      ...BEASTS.flatMap((key) => [false, true].map((boss) => ({ rig: beastRig(key, boss), pose: poseBeast(key) }))),
    ];
    const poses = [base, { ...base, lunge: 1, hit: 1, ready: 1, angry: true }, { ...base, roll: 0.4 }, { ...base, down: 1 }, { ...base, ride: true, grip: 'gun' as const, act: 0.5 }, { ...base, reach: true, grip: 'tool' as const }, { ...base, grip: 'slash' as const, act: 0.5 }, { ...base, grip: 'thrust' as const, act: 0.5, drift: 3 }, { ...base, eat: true, grip: 'carry' as const }];
    for (const { rig, pose } of bodies) {
      const puppet = new Puppet(rig, paint);
      for (const s of poses) {
        puppet.rest(); pose(puppet.bones, s);
        for (const bone of Object.values(puppet.bones)) for (const n of [bone.position.x, bone.position.y, bone.position.z, bone.rotation.x, bone.rotation.y, bone.rotation.z, bone.scale.x, bone.scale.y]) expect(Number.isFinite(n)).toBe(true);
      }
      expect([...rig.geometry.getAttribute('position')!.array].every(Number.isFinite)).toBe(true);
    }
  }, 20000);
});
