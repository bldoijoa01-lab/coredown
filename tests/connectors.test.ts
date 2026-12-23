import { describe, expect, it } from 'vitest';
import * as core from '../src/core';

const at = (key: string, x: number, y = 0) => ({ key, x, y });

describe('overhaul stage 4: connector lines', () => {
  const turrets = Array.from({ length: 8 }, (_, i) => at(`t${i}`, 20, i * 0.1));

  it('feeds six turrets per line and ignores those beside the core', () => {
    const hubs = core.connectorNetwork({ x: 0, y: 0 }, [at('a', 7), at('b', 14)], 8);
    expect(core.overloadedKeys(hubs, [...turrets, at('near', 3)], 8, core.LINE_CAPACITY).size).toBe(2);
  });

  it('shares two lines that meet and keeps the far end when one is cut', () => {
    const relays = [at('a', 7), at('b', 5, 6), at('c', 13, 3)];
    const both = core.connectorNetwork({ x: 0, y: 0 }, relays, 9);
    expect(both.find((h) => h.key === 'c')!.lines.size).toBe(2);
    expect(core.overloadedKeys(both, turrets, 9, core.LINE_CAPACITY).size).toBe(0);
    const cut = core.connectorNetwork({ x: 0, y: 0 }, relays.filter((r) => r.key !== 'a'), 9);
    expect(cut.find((h) => h.key === 'c')!.lines.size).toBe(1);
  });
});
