import { describe, expect, it } from 'vitest';
import { GameSimulation, ItemId, MODS, NEW_WORLD_LAYOUT, nodesOf, deserializeSimulation, guardMultiplier, packFor, serializeSimulation, weaponFor, wearShelter, type Forge } from '../src/core';
import { applyClientAction } from '../src/core/net/mirrorState';
import { TileObjectType } from '../src/core/world/types';
import { setLevel } from './statHelper';

const part = { prep: 0, level: 1, dur: 100, max: 100 };
const spear: Forge = { mats: [ItemId.Stone, ItemId.Wood, ItemId.Fiber], by: '나', part };
const coat: Forge = { mats: [ItemId.Hide, ItemId.Fiber], by: '나', part };
function smithy(craft = 60): GameSimulation {
  const sim = new GameSimulation(5, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim.skipLesson();
  sim['activateShipBase'](sim.player);
  const c = sim.coreCoord!, at = { x: c.x + 3, y: c.y + 3, layer: 0 };
  sim.world.setTile(at, { ...sim.world.getTile(at), object: TileObjectType.Workbench, objectHp: 100, objectMaxHp: 100 });
  sim.player.x = at.x + 0.5; sim.player.y = at.y + 1.5;
  for (const m of MODS) for (const x of m.cost) sim['addStock'](x.id, 60);
  setLevel(sim, 'craft', craft);
  const bag = sim.player.inventory;
  bag.setSlot(0, { id: ItemId.WoodSpear, count: 1, forge: spear });
  bag.setSlot(1, { id: ItemId.HideArmor, count: 1, forge: coat });
  bag.setSlot(2, { id: ItemId.Bow, count: 1, forge: spear });
  bag.setSlot(3, { id: ItemId.Backpack, count: 1, forge: { mats: [ItemId.Hide, ItemId.Fiber], by: '나' } });
  bag.setSlot(4, { id: ItemId.StoneKnife, count: 1, forge: { ...spear } });
  return sim;
}

describe('개조', () => {
  it('재료를 쓰고 무기에 남으며, 다시 하면 바뀐다', () => {
    const sim = smithy(), bag = sim.player.inventory, before = weaponFor(bag.getSlot(0))!, iron = sim.stock.get(ItemId.IronIngot)!;
    expect(sim.tryModify(0, 'nail', 1)).toBe(true);
    expect(weaponFor(bag.getSlot(0))!.damage).toBeGreaterThan(before.damage);
    expect(sim.stock.get(ItemId.IronIngot)).toBe(iron - 2);
    expect(bag.getSlot(4).forge!.part!.dur).toBe(99);
    expect(sim.tryModify(0, 'nail', 1)).toBe(false);
    expect(sim.tryModify(0, 'point', 1)).toBe(true);
    expect(bag.getSlot(0).forge!.mod).toEqual({ id: 'point', lv: 1 });
    expect(weaponFor(bag.getSlot(0))!.armorPierce).toBe(true);
    expect(sim.tryModify(0, 'stone', 1)).toBe(true);
    expect(guardMultiplier(bag.getSlot(0), false)).toBeLessThan(1);
  });

  it('옷은 날씨를 더 막고 배낭은 더 담는다', () => {
    const sim = smithy(), bag = sim.player.inventory;
    expect(wearShelter(bag.getSlot(1), 'heat')).toBe(0);
    expect(sim.tryModify(1, 'thin', 1)).toBe(true);
    expect(wearShelter(bag.getSlot(1), 'heat')).toBeCloseTo(0.35);
    const pack = packFor(bag.getSlot(3).forge);
    expect(sim.tryModify(3, 'pocket', 1)).toBe(true);
    expect(packFor(bag.getSlot(3).forge)).toBeCloseTo(pack + 0.1);
  });

  it('칸·제작소·도구·물건의 종류를 본다', () => {
    const sim = smithy(), bag = sim.player.inventory;
    expect(sim.tryModify(2, 'nail', 1)).toBe(false);
    expect(sim.tryModify(0, 'thin', 1)).toBe(false);
    expect(sim.tryModify(0, 'nail', 3)).toBe(false);
    const knife = bag.getSlot(4);
    bag.removeAt(4, 1);
    expect(sim.tryModify(0, 'nail', 1)).toBe(false);
    bag.setSlot(4, knife);
    sim.player.x += 12;
    expect(sim.tryModify(0, 'nail', 1)).toBe(false);
    expect(smithy(4).tryModify(0, 'nail', 1)).toBe(false);
  });

  it('레벨이 높은 재료일수록 세고, 다 닳으면 잠든다', () => {
    const of = (lv: number, dur = 100) => weaponFor({ id: ItemId.WoodSpear, count: 1, forge: { ...spear, part: { ...part, dur }, mod: { id: 'light', lv } } })!.cooldown;
    expect(of(8)).toBeLessThan(of(1));
    expect(of(8, 0)).toBeGreaterThan(of(1));
  });

  it('방에서 온 이상한 값은 거르고, 저장해도 남는다', () => {
    const sim = smithy(), send = (a: object): void => { applyClientAction(sim, sim.player.id, a as never); };
    send({ type: 'modify', slot: 'x', mod: 'nail', lv: 1 }); send({ type: 'modify', slot: 0, mod: '__proto__', lv: 1 }); send({ type: 'modify', slot: 9999, mod: 'nail', lv: 1 });
    expect(sim.player.inventory.getSlot(0).forge!.mod).toBeUndefined();
    send({ type: 'modify', slot: 0, mod: 'ivory', lv: 1 });
    const loaded = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));
    expect(loaded.player.inventory.getSlot(0).forge!.mod).toEqual({ id: 'ivory', lv: 1 });
  });

  it('딸려 여는 해금의 설명에 보인다', () => {
    for (const m of MODS) expect(nodesOf(m.need[0]).find((x) => x.kind === 'unlock' && x.level === m.need[1])?.desc).toContain(m.name);
  });
});
