import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { keyboardAim } from '../src/client/input/keyboardAim';
import { keyboardWording } from '../src/client/input/touchControls';

function world() {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const p = sim.player;
  p.x = .5; p.y = 20.5;
  for (let y = 15; y <= 25; y++) for (let x = -5; x <= 5; x++) {
    const at = { x, y, layer: 0 };
    sim.world.setTile(at, { ...sim.world.getTile(at), object: core.TileObjectType.None });
  }
  const put = (x: number, y: number, object: core.TileObjectType) => {
    const at = { x, y, layer: 0 };
    sim.world.setTile(at, { ...sim.world.getTile(at), object });
  };
  return { sim, put };
}
const EAST = { x: 1, y: 0 };
const WEST = { x: -1, y: 0 };

describe('keyboard aim', () => {
  it('mines the thing you face and never your own buildings', () => {
    const { sim, put } = world();
    put(2, 20, core.TileObjectType.AlienTree);
    put(-2, 20, core.TileObjectType.AlienTree);
    expect(keyboardAim(sim, EAST, 'primary')).toEqual({ x: 2.5, y: 20.5 });
    expect(keyboardAim(sim, WEST, 'primary')).toEqual({ x: -1.5, y: 20.5 });
    put(2, 20, core.TileObjectType.None);
    put(-2, 20, core.TileObjectType.None);
    put(1, 20, core.TileObjectType.Chest);
    expect(keyboardAim(sim, EAST, 'primary')).toEqual({ x: .5, y: 20.5 });
    expect(keyboardAim(sim, EAST, 'interact')).toEqual({ x: 1.5, y: 20.5 });
    expect(keyboardAim(sim, WEST, 'idle')).toEqual({ x: 1.5, y: 20.5 });
  });
  it('맨손일 때는 곁의 광맥 대신 지금 캘 수 있는 것을 고른다', () => {
    const { sim, put } = world();
    put(1, 20, core.TileObjectType.CopperOreWall);
    expect(keyboardAim(sim, EAST, 'interact')).toEqual({ x: 1.5, y: 20.5 });
    put(-3, 20, core.TileObjectType.AlienTree);
    expect(keyboardAim(sim, EAST, 'interact')).toEqual({ x: -2.5, y: 20.5 });
    const slot = sim.player.selectedHotbarSlot;
    sim.player.inventory.replaceAllSlots(sim.player.inventory.getSlotsSnapshot().map((x, i) => (i === slot ? { id: core.ItemId.StonePickaxe, count: 1 } : x)));
    expect(keyboardAim(sim, EAST, 'interact')).toEqual({ x: 1.5, y: 20.5 });
  });
  it('points a weapon at the nearest enemy and places on the tile ahead', () => {
    const { sim } = world();
    const hold = (id: core.ItemId) => sim.player.inventory.replaceAllSlots(
      sim.player.inventory.getSlotsSnapshot().map((s, i) => (i === sim.player.selectedHotbarSlot ? { id, count: 1 } : s)));
    hold(core.ItemId.WoodSpear);
    sim['spawnEnemy']('charger', -3.5, 20.5, 0, { isNestGuard: false });
    expect(keyboardAim(sim, EAST, 'primary')).toMatchObject({ x: -3.5, y: 20.5 });
    hold(core.ItemId.TurretItem);
    expect(keyboardAim(sim, WEST, 'primary')).toEqual({ x: -.5, y: 20.5 });
  });
  it('rewrites mouse instructions', () => {
    expect(keyboardWording('함선을 가리키고 우클릭을 눌러.')).toBe('함선을 마주 보고 G를 눌러.');
    expect(keyboardWording('Shift+클릭으로 가방에 담아')).toBe('Shift+클릭으로 가방에 담아');
  });
});
