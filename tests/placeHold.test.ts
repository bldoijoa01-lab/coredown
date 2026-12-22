import { describe, expect, it } from 'vitest';
import { GameSimulation, ItemId, TileObjectType, createEmptyInput, type PlayerInputState } from '../src/core';

const at = { x: 2, y: 0, layer: 0 };
const press: PlayerInputState = { ...createEmptyInput(0), aimWorldX: 2.5, aimWorldY: 0.5, primaryPressed: true, primaryHeld: true };
const hold: PlayerInputState = { ...press, primaryPressed: false };

/** 코어를 놓은 뒤, 핫바 0번에 마지막 1개만 든 상태를 만든다. */
function ready(): GameSimulation {
  const sim = new GameSimulation(42);
  sim.tick(0.05, { ...press, aimWorldX: -1.5, primaryHeld: false });
  const inv = sim.player.inventory;
  for (let i = 0; i < inv.slotCount; i++) inv.removeAt(i, inv.getSlot(i).count);
  inv.addItem(ItemId.WoodWallItem, 1);
  sim.world.setTile(at, { ...sim.world.getTile(at), object: TileObjectType.None });
  return sim;
}

describe('설치 후 버튼을 누르고 있어도', () => {
  it('마지막 1개를 놓은 구조물은 캐지지 않는다', () => {
    const sim = ready();
    sim.tick(0.05, press);
    const placed = sim.world.getTile(at);
    expect(placed.object).not.toBe(TileObjectType.None);
    const hp = placed.objectHp;
    for (let i = 0; i < 200; i++) sim.tick(0.05, hold);
    expect(sim.world.getTile(at).object).toBe(placed.object);
    expect(sim.world.getTile(at).objectHp).toBe(hp);
  });

  it('버튼을 뗐다가 다시 누르면 정상적으로 캔다', () => {
    const sim = ready();
    sim.tick(0.05, press);
    const hp = sim.world.getTile(at).objectHp;
    sim.tick(0.05, createEmptyInput(0));
    sim.tick(0.05, press);
    expect(sim.world.getTile(at).objectHp).toBeLessThan(hp);
  });
});
