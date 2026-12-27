import { describe, expect, it } from 'vitest';
import { LAYERS, PALETTE, SIZE, buildPile, type Scene } from '../src/client/loading/pile';
import { LOADING_TIPS, creep } from '../src/client/loading/progress';

describe('로딩 화면', () => {
  it('막대는 뒤로 가지 않고, 다 되기 전에는 100%가 되지 않는다', () => {
    let shown = 0;
    for (let k = 0; k < 400; k++) { const next = creep(shown, 0.6, 1 / 60); expect(next).toBeGreaterThanOrEqual(shown); shown = next; }
    expect(shown).toBeGreaterThan(0.55); expect(shown).toBeLessThanOrEqual(0.6);
    expect(creep(0.8, 0.3, 1)).toBe(0.8);
    for (let k = 0; k < 60; k++) shown = creep(shown, 1, 1 / 60);
    expect(shown).toBe(1);
  });

  it('섬은 아래층부터 끊기지 않고 쌓이고, 가장자리가 잘리지 않는다', () => {
    for (const scene of ['ship', 'base', 'camp'] as Scene[]) {
      const layers = buildPile(scene);
      expect(layers).toHaveLength(LAYERS);
      const top = layers.reduce((high, layer, z) => layer.some(Boolean) ? z : high, 0);
      expect(top).toBeGreaterThan(14);
      for (let z = 0; z <= top; z++) expect(layers[z]!.some(Boolean), `${scene} ${z}층`).toBe(true);
      for (const layer of layers) layer.forEach((cell, k) => {
        expect(cell).toBeLessThanOrEqual(PALETTE.length);
        const x = k % SIZE, y = Math.floor(k / SIZE);
        if (x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1) expect(cell).toBe(0);
      });
    }
  });

  it('도움말은 한 줄에 들어가고, 기기마다 다른 조작 키를 적지 않는다', () => {
    for (const tip of LOADING_TIPS) { expect(tip.length).toBeLessThanOrEqual(34); expect(tip).not.toMatch(/클릭|키\b|[A-Z]/); }
  });
});
