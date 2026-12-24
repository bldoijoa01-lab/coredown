import { describe, expect, it } from 'vitest';
import { GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, createEmptyInput, createTileWithObject, SKILLS, SKILL_IDS, SKILL_TOP, deserializeSimulation, serializeSimulation, skillLevelOf } from '../src/core';
import { foodFor } from '../src/core/combat/forge';
import { NO_OUTFIT } from '../src/core/combat/outfit';
import { sameKind } from '../src/core/items/materialLevel';
import { applyStatePacket, buildStatePacket } from '../src/core/net/mirrorState';
import { PlayerState } from '../src/core/simulation/playerState';

const world = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim.player.inventory.replaceAllSlots([]);
  return sim;
};
const setXp = (sim: GameSimulation, id: 'gather' | 'hunt' | 'cook', level: number) => { (sim.nights!.skills ??= {})[`${id}:${sim.player.name}`] = SKILLS[id].xp[level - 1]!; };

describe('숙련', () => {
  it('경험이 쌓이면 단계가 오르고 저장된다', () => {
    const sim = world(), toasts: string[] = [];
    sim.onToast((message) => { toasts.push(message); });
    for (const id of SKILL_IDS) expect([skillLevelOf(id, 0), skillLevelOf(id, 9999)]).toEqual([1, SKILL_TOP]);
    const at = { x: Math.floor(sim.player.x), y: Math.floor(sim.player.y), layer: 0 };
    for (let i = 0; i < 30; i++) sim['giveDrop'](sim.player, at, ItemId.Wood, 1, true);
    expect([sim.skillLevel('gather'), sim.skillLevel('hunt')]).toEqual([2, 1]);
    expect(toasts.filter((t) => t.includes('채집 숙련 2단계'))).toHaveLength(1);
    const again = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));
    expect(again.skillXp('gather')).toBe(30);
  });

  it('이름이 특별해도 다른 물건을 더럽히지 않는다', () => {
    const sim = world();
    sim.player.name = '__proto__';
    sim['learn'](sim.player, 'hunt', 5);
    expect(sim.skillXp('hunt')).toBe(5);
    expect(({} as Record<string, unknown>).hunt).toBeUndefined();
  });

  it('직접 잡으면 사냥이 오르고, 오른 만큼 세게 때리고 사체에서 더 잘 찾는다', () => {
    const hunt = (level: number) => {
      const sim = world(), p = sim.player;
      if (level > 1) setXp(sim, 'hunt', level);
      sim.enemies.length = 0;
      const e = sim.spawnEnemy('beast', p.x + 0.9, p.y, 0, { isNestGuard: true });
      e.wild = true; e.hp = e.maxHp = 1000;
      p.aimAngleRad = 0;
      p.inventory.setSlot(0, { id: ItemId.WoodSpear, count: 1 });
      sim['handlePrimaryActionFor'](p, { ...createEmptyInput(), aimWorldX: e.x, aimWorldY: e.y, primaryPressed: true, primaryHeld: true });
      const damage = 1000 - e.hp, before = sim.skillXp('hunt');
      sim['damageEnemy'](e, 9999, 0, 0, true, undefined, true);
      const chance = sim.gatherInfo({ carcass: sim.carcasses.at(-1)!.id, tile: null, object: TileObjectType.None, pick: null, taken: [], base: 1, left: 1, total: 1, x: 0, y: 0, hp: 1 })!.items.find((y) => y.id === ItemId.Fang)!.chance;
      return { damage, chance, gained: sim.skillXp('hunt') - before };
    };
    const first = hunt(1), last = hunt(5);
    expect(first).toMatchObject({ chance: 0.6, gained: 3 });
    expect(first.damage).toBeGreaterThan(0);
    expect(last.damage).toBeGreaterThan(first.damage);
    expect(last.chance).toBe(1);
  });

  it('채집 숙련이 높으면 채집이 빨리 끝난다', () => {
    const time = (level: number) => {
      const sim = world(), p = sim.player;
      if (level > 1) setXp(sim, 'gather', level);
      const at = { x: Math.floor(p.x) + 1, y: Math.floor(p.y), layer: 0 }, tile = sim.world.getTile(at);
      sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.AlienTree));
      expect(sim['startTileGather'](p, at)).toBe(true);
      return p.gather!.base;
    };
    expect(time(5)).toBeLessThan(time(1));
  });

  it('요리 숙련이 높으면 만든 요리가 더 좋고, 다른 단계의 요리와 겹치지 않는다', () => {
    const cook = (level: number) => {
      const sim = world();
      setXp(sim, 'cook', level);
      sim.stock.clear(); sim['addStock'](ItemId.Mushroom, 50); sim.player.inventory.addItem(ItemId.Mushroom, 20);
      expect(sim.tryAssemble('stew', [ItemId.Mushroom, ItemId.Mushroom])).toBe(true);
      expect(sim.skillXp('cook')).toBe(SKILLS.cook.xp[level - 1]! + 1);
      return sim.player.inventory.getSlotsSnapshot().find((s) => s.id === ItemId.Stew)!;
    };
    const plain = cook(1), good = cook(5);
    expect(foodFor(good)!.fullness).toBeGreaterThan(foodFor(plain)!.fullness);
    expect(foodFor(good)!.seconds).toBeGreaterThan(foodFor(plain)!.seconds);
    expect(sameKind(plain, good)).toBe(false);
  });
});

describe('옷차림', () => {
  it('가방에서 가장 잘 막는 옷과 멘 배낭의 재료를 읽는다', () => {
    const sim = world(), p = sim.player;
    expect(p.outfit).toEqual(NO_OUTFIT);
    p.inventory.addItem(ItemId.HideArmor, 1);
    expect(p.outfit.slice(0, 2)).toEqual([ItemId.HideArmor, ItemId.Hide]);
    p.inventory.addStack({ id: ItemId.IronArmor, count: 1, forge: { mats: [ItemId.BigBone, ItemId.Leather, ItemId.Rope], by: 'a', part: { prep: 0, level: 1, dur: 9, max: 9 } } });
    p.tools.push(ItemId.Backpack);
    p.packForge = { mats: [ItemId.Leather, ItemId.Rope], by: 'a' };
    expect(p.outfit).toEqual([ItemId.IronArmor, ItemId.BigBone, ItemId.Leather, ItemId.Backpack, ItemId.Leather]);
  });

  it('팀원에게는 가방 대신 옷차림만 보낸다', () => {
    const host = world(), mate = new PlayerState('b', '팀원', '#5ee0ff', false);
    host.players.set('b', mate);
    host.player.inventory.addItem(ItemId.HideArmor, 1);
    const packet = JSON.parse(JSON.stringify(buildStatePacket(host, 1, 'b')));
    const seen = packet.players.find((p: { id: string }) => p.id === host.localPlayerId);
    expect(seen.inventorySlots).toBeUndefined();
    const mirror = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT, localPlayerId: 'b' });
    applyStatePacket(mirror, packet);
    expect(mirror.players.get(host.localPlayerId)!.outfit).toEqual(host.player.outfit);
  });
});
