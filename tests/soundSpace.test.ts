import { describe, expect, it } from 'vitest';
import { BiomeType, GroundType, TileObjectType } from '../src/core';
import { footingOf, habitatOf, materialOf } from '../src/client/audio/material';
import { listenAround } from '../src/client/audio/nearby';
import { SoundGate, placeSound } from '../src/client/audio/space';

const ear = { x: 10, y: 10, layer: 0 };

describe('소리의 자리', () => {
  it('곁에서는 온전히 들리고, 멀수록 작고 먹먹해지다 사라진다', () => {
    const near = placeSound(ear, { x: 11, y: 10 })!, mid = placeSound(ear, { x: 20, y: 10 })!, far = placeSound(ear, { x: 38, y: 10 })!;
    expect(near.level).toBe(1);
    expect(mid.level).toBeLessThan(near.level);
    expect(far.level).toBeLessThan(mid.level);
    expect(far.cutoff).toBeLessThan(mid.cutoff);
    expect(placeSound(ear, { x: 60, y: 10 })).toBeNull();
  });

  it('소리가 난 쪽 귀로 들리고, 다른 층의 소리는 들리지 않는다', () => {
    expect(placeSound(ear, { x: 2, y: 10 })!.pan).toBeLessThan(-0.3);
    expect(placeSound(ear, { x: 18, y: 10 })!.pan).toBeGreaterThan(0.3);
    expect(placeSound(ear, { x: 10, y: 16 })!.pan).toBe(0);
    expect(placeSound(ear, { x: 11, y: 10, layer: 1 })).toBeNull();
  });

  it('몰린 같은 소리는 솎고, 겹칠수록 작게 낸다', () => {
    const gate = new SoundGate();
    expect(gate.pass('shot', 0, 0.04)).toBe(1);
    expect(gate.pass('shot', 0.01, 0.04)).toBe(0);
    expect(gate.pass('hit', 0.01, 0.04)).toBe(1);
    expect(gate.pass('shot', 0.05, 0.04)).toBeLessThan(1);
    expect(gate.pass('shot', 1, 0.04)).toBe(1);
  });
});

describe('소리의 결', () => {
  it('물건과 땅에 맞는 소리를 고른다', () => {
    expect(materialOf(TileObjectType.AlienTree)).toBe('wood');
    expect(materialOf(TileObjectType.StoneWall)).toBe('stone');
    expect(materialOf(TileObjectType.IronOreWall)).toBe('ore');
    expect(materialOf(TileObjectType.CrystalLump)).toBe('glass');
    expect(materialOf(TileObjectType.Turret)).toBe('metal');
    expect(footingOf(GroundType.Grass, false)).toBe('grass');
    expect(footingOf(GroundType.Grass, true)).toBe('water');
    expect(habitatOf(BiomeType.LandingPlains, -1)).toBe('cave');
    expect(habitatOf(BiomeType.VolcanicZone, 0)).toBe('volcano');
  });
});

describe('둘레의 소리', () => {
  const at = (object: TileObjectType) => ({ getTile: ({ x, y }: { x: number; y: number }) => ({ object: x === 13 && y === 10 ? object : TileObjectType.None }) }) as unknown as Parameters<typeof listenAround>[0];
  it('횃불은 있는 쪽에서 타닥거리고, 멈춘 용광로와 기계는 조용하다', () => {
    const torch = listenAround(at(TileObjectType.Torch), ear, () => false);
    expect(torch.fire).toBeGreaterThan(0);
    expect(torch.firePan).toBeGreaterThan(0);
    expect(listenAround(at(TileObjectType.Furnace), ear, () => false).fire).toBe(0);
    expect(listenAround(at(TileObjectType.AutoMiner), ear, () => false).machines).toBe(0);
    expect(listenAround(at(TileObjectType.AutoMiner), ear, () => true).machines).toBeGreaterThan(0);
    expect(listenAround(at(TileObjectType.AlienTree), ear, () => false).trees).toBeGreaterThan(0);
  });
});
