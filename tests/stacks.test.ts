import { describe, expect, it } from 'vitest';
import { CELL, DOT, MODELS, STACKS, stackShape } from '../src/client/three/stacks';

describe('쌓은 도트 그림', () => {
  const place = (k: number): number => (k + 0.5 - CELL / 2) / DOT;

  it('모든 종류가 그림판에 들어가고, 층마다 칠한 도트가 있다', () => {
    for (const kind of STACKS) {
      const m = MODELS[kind], uv = stackShape(kind).getAttribute('uv');
      for (let k = 0; k < uv.count; k++) { expect(uv.getX(k)).toBeLessThanOrEqual(1); expect(uv.getY(k)).toBeLessThanOrEqual(1); }
      let filled = 0;
      for (let k = 0; k < m.layers; k++) { let any = false; for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) { const dot = m.dot(place(i), m.low + (m.high - m.low) * k / (m.layers - 1), place(j)); if (dot) { any = true; expect(Math.hypot(...dot.n)).toBeCloseTo(1, 3); } } if (any) filled++; }
      expect(filled / m.layers, kind).toBeGreaterThan(0.75);
    }
  });

  it('바위산의 밑동은 제 칸을 채워 이웃과 틈이 없다', () => {
    for (const kind of STACKS) if (kind.startsWith('crag') || kind.startsWith('slab')) for (const [x, z] of [[0, 0.48], [0.48, 0], [0, -0.48], [-0.48, 0]] as const) expect(MODELS[kind].dot(x, 0.2, z), kind).not.toBeNull();
  });

  it('작은 돌과 결정은 그림 가장자리에 닿지 않아 옆 그림이 비치지 않는다', () => {
    for (const kind of ['rockA', 'rockB', 'rockC', 'crystal', 'cragA', 'cragB', 'cragC'] as const) { const m = MODELS[kind]; for (let y = m.low; y <= m.high; y += 0.06) for (let i = 0; i < CELL; i++) for (const [a, b] of [[i, 0], [0, i], [i, CELL - 1], [CELL - 1, i]] as const) if (m.dot(place(a), y, place(b))) throw new Error(`${kind} ${a} ${b} ${y}`); }
  });
});
