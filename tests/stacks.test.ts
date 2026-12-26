import { describe, expect, it } from 'vitest';
import { PLANTS } from '../src/client/three/foliage';
import { CELL, DOT, MODELS, STACKS, WIDE, bake, stackShape } from '../src/client/three/stacks';

describe('쌓은 도트 그림', () => {
  const place = (k: number, cell = CELL): number => (k + 0.5 - cell / 2) / DOT;

  it('모든 종류가 그림판에 들어가고, 층마다 칠한 도트가 있다', () => {
    for (const kind of STACKS) {
      const m = MODELS[kind], cell = m.cell ?? CELL, uv = stackShape(kind).getAttribute('uv');
      for (let k = 0; k < uv.count; k++) { expect(uv.getX(k)).toBeLessThanOrEqual(1); expect(uv.getY(k)).toBeLessThanOrEqual(1); }
      let filled = 0;
      for (let k = 0; k < m.layers; k++) { let any = false; for (let j = 0; j < cell; j++) for (let i = 0; i < cell; i++) { const dot = m.dot(place(i, cell), m.low + (m.high - m.low) * k / (m.layers - 1), place(j, cell)); if (dot) { any = true; expect(Math.hypot(...dot.n)).toBeCloseTo(1, 3); } } if (any) filled++; }
      expect(filled / m.layers, kind).toBeGreaterThan(0.75);
    }
  });

  it('바위산의 밑동은 제 칸을 채워 이웃과 틈이 없다', () => {
    for (const kind of STACKS) if (kind.startsWith('crag') || kind.startsWith('slab')) for (const [x, z] of [[0, 0.48], [0.48, 0], [0, -0.48], [-0.48, 0]] as const) expect(MODELS[kind].dot(x, 0.2, z), kind).not.toBeNull();
  });

  it('작은 돌과 결정은 그림 가장자리에 닿지 않아 옆 그림이 비치지 않는다', () => {
    for (const kind of ['rockA', 'rockB', 'rockC', 'crystal', 'cragA', 'cragB', 'cragC'] as const) { const m = MODELS[kind]; for (let y = m.low; y <= m.high; y += 0.06) for (let i = 0; i < CELL; i++) for (const [a, b] of [[i, 0], [0, i], [i, CELL - 1], [CELL - 1, i]] as const) if (m.dot(place(a), y, place(b))) throw new Error(`${kind} ${a} ${b} ${y}`); }
  });

  it('나무와 풀은 그림 가장자리에서 잘리지 않고, 층의 네모가 그림판에서 겹치지 않는다', () => {
    for (const kind of PLANTS) { const { cell, box } = bake().get(kind)!; for (const b of box) if (b) { expect(Math.min(b[0], b[1]), kind).toBeGreaterThan(0); expect(Math.max(b[2], b[3]), kind).toBeLessThan(cell); } }
    const taken = new Uint8Array(WIDE * WIDE);
    for (const [kind, { box, spot }] of bake()) box.forEach((b, k) => { if (!b) return; for (let j = 0; j < b[3] - b[1]; j++) for (let i = 0; i < b[2] - b[0]; i++) { const at = (spot[k]![1] + j) * WIDE + spot[k]![0] + i; if (taken[at]) throw new Error(kind); taken[at] = 1; } });
  });

  it('흔한 풀은 가볍고, 나무 한 그루도 삼각형 200개를 넘지 않는다', () => {
    for (const kind of PLANTS) expect(stackShape(kind).index!.count / 3, kind).toBeLessThan(kind === 'grass' ? 17 : 200);
  });
});
