import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { touchAim, touchPlan } from '../src/client/input/touchAim';

const EAST = { x: 1, y: 0 }, WEST = { x: -1, y: 0 };
function world() {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' }), p = sim.player;
  p.x = .5; p.y = 20.5;
  for (let y = 13; y <= 28; y++) for (let x = -8; x <= 8; x++) sim.world.setTile({ x, y, layer: 0 }, { ...sim.world.getTile({ x, y, layer: 0 }), object: core.TileObjectType.None });
  const put = (x: number, y: number, object: core.TileObjectType) => sim.world.setTile({ x, y, layer: 0 }, { ...sim.world.getTile({ x, y, layer: 0 }), object });
  const hold = (id: core.ItemId) => p.inventory.setSlot(p.selectedHotbarSlot, { id, count: 1 });
  return { sim, p, put, hold };
}

describe('폰·태블릿 조준', () => {
  it('걷는 동안에는 걷는 쪽을 바라본다', () => {
    const { sim, put } = world();
    put(-1, 20, core.TileObjectType.AlienTree);
    expect(touchAim(sim, EAST, 'idle', true)).toEqual({ x: 2.5, y: 20.5 });
    // 서면 앞의 것만 짚고, 등 뒤로는 돌아서지 않는다.
    expect(touchAim(sim, EAST, 'idle', false)).toEqual({ x: 2.5, y: 20.5 });
    expect(touchAim(sim, WEST, 'idle', false)).toEqual({ x: -.5, y: 20.5 });
  });

  it('큰 버튼은 적이 있으면 공격하고 없으면 바라보는 쪽의 것을 캔다', () => {
    const { sim, put, hold } = world();
    put(2, 20, core.TileObjectType.AlienTree); put(-2, 20, core.TileObjectType.AlienTree);
    hold(core.ItemId.WoodSpear);
    expect(touchPlan(sim, EAST)).toEqual({ at: { x: 2.5, y: 20.5 }, act: '캐기' });
    expect(touchPlan(sim, WEST)).toEqual({ at: { x: -1.5, y: 20.5 }, act: '캐기' });
    const foe = sim['spawnEnemy']('charger', -4.5, 20.5, 0, { isNestGuard: false });
    expect(touchPlan(sim, EAST)).toEqual({ at: { x: foe.x, y: foe.y }, act: '공격' });
    // 멀리 있는 야생 동물 때문에 채집을 못 하게 되지는 않는다.
    foe.wild = true;
    expect(touchPlan(sim, EAST).act).toBe('캐기');
  });

  it('놓을 것을 들면 바로 앞에, 큰 건물은 내 자리를 덮지 않게 놓는다', () => {
    const { sim, p, hold } = world();
    for (const b of core.BUILDINGS) {
      if (!b.item) continue;
      hold(b.item);
      const { w, h } = b.size ?? { w: 1, h: 1 };
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, -.7]] as const) {
        const plan = touchPlan(sim, { x, y });
        expect(plan.act).toBe('놓기');
        const ax = Math.floor(plan.at.x), ay = Math.floor(plan.at.y), left = ax - Math.floor((w - 1) / 2);
        const covers = left <= Math.floor(p.x) && Math.floor(p.x) < left + w && ay - h < Math.floor(p.y) && Math.floor(p.y) <= ay;
        expect(covers, `${b.id} ${x},${y}`).toBe(false);
      }
    }
  });
});
