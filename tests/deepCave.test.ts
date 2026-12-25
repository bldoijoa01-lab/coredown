import { describe, expect, it } from 'vitest';
import {
  DEEP, GameSimulation, ItemId, NEW_WORLD_LAYOUT, SKILLS, TREE_TABLE, TileObjectType, WARDEN_LOOT, createTileWithObject, deserializeSimulation, serializeSimulation,
  type ItemStack, type StatId,
} from '../src/core';
import { trimSlots, wearFor, wornTotal } from '../src/core/combat/forge';
import { findCrafted, type CraftedType } from '../src/core/combat/crafted';
import { applyStatePacket, buildStatePacket } from '../src/core/net/mirrorState';
import { DEFENSE } from '../src/core/simulation/build';
import { cloneNights, resumeNights } from '../src/core/simulation/nightRaids';
import { setLevel } from './statHelper';

const world = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT }), toasts: string[] = [];
  sim['activateShipBase'](sim.player);
  sim.onToast((t) => toasts.push(t));
  return { sim, p: sim.player, toasts };
};
/** 승강기를 고친 월드의 갱도 앞. */
const atShaft = () => {
  const w = world(), { sim, p } = w, c = sim.coreCoord!;
  sim.elevator = { x: c.x + 30, y: c.y, open: true };
  const shaft = sim.shaftAt()!;
  sim['ensureShafts']();
  Object.assign(p, { layer: -1, x: shaft.x + 0.5, y: shaft.y + 1.5 });
  const use = () => sim['rideShaft'](p, { ...shaft, layer: p.layer });
  return { ...w, shaft, use };
};
const save = (sim: GameSimulation) => JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' })));
const made = (id: ItemId, ...mats: ItemId[]): ItemStack => ({ id, count: 1, forge: { mats, lvs: mats.map(() => 6), part: { prep: 0, level: 1, max: 100, dur: 100 } } as unknown as ItemStack['forge'] });

describe('지하 2층 검은 굴', () => {
  it('채집이나 전투가 30인 사람이 한 번 열면 모두 오르내린다', () => {
    const { sim, p, shaft, use, toasts } = atShaft();
    expect(sim.world.getTile({ ...shaft, layer: -1 }).object).toBe(TileObjectType.DeepShaft);
    use();
    expect([p.layer, sim.elevator!.deep, toasts.at(-1)?.includes('30')]).toEqual([-1, undefined, true]);
    setLevel(sim, 'combat', 30);
    use();
    expect([p.layer, sim.elevator!.deep]).toEqual([DEEP.LAYER, true]);
    const tiles = [...sim.world.getModifiedTiles()].filter((t) => t.coord.layer === DEEP.LAYER).map((t) => t.newTile.object);
    expect(tiles.filter((o) => o === TileObjectType.BlackIronWall).length).toBeGreaterThan(15);
    expect(sim.world.getTile({ x: shaft.x + DEEP.RADIUS + 1, y: shaft.y, layer: DEEP.LAYER }).object).toBe(TileObjectType.Bedrock);
    expect([sim.levelAt(shaft.x, shaft.y, DEEP.LAYER), sim.levelAt(shaft.x + 15, shaft.y, DEEP.LAYER), sim.levelAt(shaft.x, shaft.y, -1) <= 5, sim.levelAt(9999, 9999, 0)]).toEqual([6, 7, true, 5]);

    const loaded = deserializeSimulation(save(sim));
    expect([loaded.player.layer, loaded.elevator!.deep, loaded.world.getTile({ ...shaft, layer: DEEP.LAYER }).object]).toEqual([DEEP.LAYER, true, TileObjectType.DeepShaft]);
    (sim.nights!.stats as Record<string, number>) = {};
    use();
    expect(p.layer).toBe(-1);
    use();
    expect(p.layer).toBe(DEEP.LAYER);
  });

  it('갱도 자리에 지은 것이 있으면 치울 때까지 기다린다', () => {
    const { sim } = world(), c = sim.coreCoord!;
    sim.elevator = { x: c.x + 30, y: c.y, open: true };
    const at = { ...sim.shaftAt()!, layer: -1 }, was = sim.world.getTile(at);
    sim.world.setTile(at, createTileWithObject(was.ground, was.biome, TileObjectType.Torch));
    sim['ensureShafts']();
    expect(sim.world.getTile(at).object).toBe(TileObjectType.Torch);
    sim.world.setTile(at, createTileWithObject(was.ground, was.biome, TileObjectType.None));
    sim['ensureShafts']();
    expect(sim.world.getTile(at).object).toBe(TileObjectType.DeepShaft);
  });

  it('굴에는 짐승이 살고, 굴 주인을 잡으면 귀한 재료를 주고 며칠 뒤 다시 온다', () => {
    const { sim, p, shaft, use } = atShaft();
    setLevel(sim, 'gather', 30);
    use();
    const second = () => { sim['deepTimer'] = 0; sim['tickDeep'](0.1); };
    for (let i = 0; i < 12; i++) second();
    const beasts = sim.enemies.filter((e) => e.layer === DEEP.LAYER);
    expect(beasts.length).toBe(DEEP.BEASTS);
    expect(beasts.every((e) => e.wild && e.lv! >= 6)).toBe(true);
    Object.assign(p, { x: shaft.x + DEEP.LAIR.x + 3.5, y: shaft.y + DEEP.LAIR.y + 0.5 });
    second();
    const boss = sim.enemies.find((e) => e.warden)!;
    expect(boss.maxHp).toBeGreaterThan(3000);
    second();
    expect(sim.enemies.filter((e) => e.warden)).toHaveLength(1);
    sim['damageEnemy'](boss, 1e6, 0, 0, true);
    for (const { id, count } of WARDEN_LOOT) expect(sim.stock.get(id) ?? 0).toBeGreaterThanOrEqual(count);
    expect(sim.stock.countAt(ItemId.DarkHide, 7)).toBe(4);
    second();
    expect(sim.enemies.some((e) => e.warden)).toBe(false);
    sim.day += DEEP.RESPAWN_DAYS;
    second();
    expect(sim.enemies.some((e) => e.warden)).toBe(true);
    // 모두 떠나면 치운다.
    p.layer = -1;
    second();
    expect(sim.enemies.some((e) => e.layer === DEEP.LAYER)).toBe(false);
  });

  it('굴곰의 내려찍기는 물러나면 피한다', () => {
    const { sim, p } = world();
    const bear = (gap: number) => {
      sim.enemies.length = 0; p.hp = p.maxHp; p.invulnTimer = 0;
      const e = sim.spawnAnimal('cavebear', p.x + 1.5, p.y, 6);
      e.angrySeconds = 99;
      for (let t = 0; t < 0.3; t += 0.05) sim['tickPounder'](e, p, 1.5, 0.05, 2, 20);
      expect(e.prowl).toBe('aim');
      p.x -= gap;
      for (let t = 0; t < 1; t += 0.05) sim['tickPounder'](e, p, 1.5 + gap, 0.05, 2, 20);
      p.x += gap;
      return p.maxHp - p.hp;
    };
    expect([bear(3), bear(0) > 0]).toEqual([0, true]);
  });

  it('흑철은 채집 40의 칸을 열어야 캔다', () => {
    const { sim, p, shaft, use } = atShaft();
    setLevel(sim, 'gather', 35);
    use();
    p.inventory.addItem(ItemId.IronPickaxe, 1);
    const at = { x: shaft.x + 1, y: shaft.y + 1, layer: DEEP.LAYER }, was = sim.world.getTile(at);
    sim.world.setTile(at, createTileWithObject(was.ground, was.biome, TileObjectType.BlackIronWall));
    const iron = () => sim.tileYields(TileObjectType.BlackIronWall, p.id).find((y) => y.id === ItemId.BlackIron)!;
    expect(sim.gatherLock(iron())).toContain('흑철 캐기');
    setLevel(sim, 'gather', 40);
    expect(sim.gatherLock(iron())).toBeNull();
  });
});

describe('40레벨 해금', () => {
  it('옛 번호로 줄 세운 연구를 새 번호로 옮기고 찍은 칸은 그대로 둔다', () => {
    const { sim } = world(), n = cloneNights(sim.nights!);
    n.trees = { 'tree:a': { open: [15, 0, 3, 0], queue: [[24 + 4, 100], [72 + 23, 200]], gift: 0 } as never };
    const tree = resumeNights(n).trees!['tree:a']!;
    expect([tree.v, tree.open]).toEqual([2, [15, 0, 3, 0]]);
    expect(tree.queue.map(([id]) => { const x = TREE_TABLE.find((c) => c.n === id)!; return [x.stat, x.level, x.slot]; })).toEqual([['craft', 10, 0], ['gather', 30, 3]]);
    expect(resumeNights({ ...n, trees: { 'tree:a': tree } }).trees!['tree:a']!.queue).toEqual(tree.queue);
  });

  const need: [CraftedType, StatId, number][] = [['twin_blades', 'combat', 35], ['hat', 'craft', 35], ['gloves', 'craft', 35], ['shoes', 'craft', 40]];
  it.each(need)('%s는 스탯 칸을 열어야 만든다', (id, stat, level) => {
    const { sim } = world();
    setLevel(sim, stat, level - 5);
    expect(sim.craftNeed(findCrafted(id)!)).toEqual([stat, level]);
    setLevel(sim, stat, level);
    expect(sim.craftNeed(findCrafted(id)!)).toBeNull();
  });

  it('모자·장갑·신발은 옷과 함께 하나씩 듣는다', () => {
    const { sim, p } = world(), hat = made(ItemId.Hat, ItemId.DarkHide, ItemId.BlackIron, ItemId.DarkHide), shoes = made(ItemId.Shoes, ItemId.DarkHide, ItemId.BlackIron, ItemId.DarkHide), gloves = made(ItemId.Gloves, ItemId.DarkHide, ItemId.DarkHide);
    const pace = sim['gatherPace'](p);
    const armor = made(ItemId.IronArmor, ItemId.IronIngot, ItemId.Leather);
    [armor, hat, { id: ItemId.Hat, count: 1 }, gloves, shoes].forEach((s, i) => p.inventory.setSlot(20 + i, s));
    const slots = p.inventory.getSlotsSnapshot(), all = wornTotal(slots);
    expect(trimSlots(slots).sort()).toEqual([21, 23, 24]);
    expect(all.cut).toBeGreaterThan(wearFor(armor)!.cut);
    expect(all.cut).toBeLessThan(0.68);
    expect([all.move > 1.05, sim['gatherPace'](p) < pace]).toEqual([true, true]);
    expect(p.outfit.slice(5)).toEqual([ItemId.DarkHide, ItemId.DarkHide, ItemId.DarkHide]);
    sim['damagePlayer'](20, p.id);
    expect([20, 21, 22, 24].map((i) => p.inventory.getSlot(i).forge?.part?.dur)).toEqual([99, 99, undefined, 99]);
  });

  it('막아내기는 다치지 않고 되받아치며, 참가자에게도 보인다', () => {
    const { sim, p } = world();
    setLevel(sim, 'combat', 40);
    const slot = p.selectedHotbarSlot;
    p.inventory.setSlot(slot, { id: ItemId.WoodSpear, count: 1 });
    sim.enemies.length = 0;
    const foe = sim.spawnEnemy('charger', p.x + 1.5, p.y, 0), hp = foe.hp;
    sim['trySkill'](p, 'parry');
    expect([p.parryTimer, p.parryCooldown > 5]).toEqual([SKILLS.parry.seconds, true]);
    const mirror = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
    applyStatePacket(mirror, JSON.parse(JSON.stringify(buildStatePacket(sim, 1, p.id))));
    expect(mirror.players.get(p.id)!.parryTimer).toBeCloseTo(SKILLS.parry.seconds);
    const waited = p.parryCooldown;
    sim['damagePlayer'](30, p.id);
    expect([p.hp, p.parryTimer, foe.hp < hp]).toEqual([p.maxHp, 0, true]);
    expect(p.parryCooldown).toBeLessThan(waited / 2);
    p.invulnTimer = 0;
    sim['damagePlayer'](30, p.id);
    expect(p.hp).toBeLessThan(p.maxHp);
  });

  it('투석 함정은 연결 없이 떼에 돌을 던지고, 강철 벽은 칸을 연 사람만 바꾼다', () => {
    const { sim, p } = world(), c = sim.coreCoord!, at = { x: c.x + 9, y: c.y + 6, layer: 0 };
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 6; dx++) { const t = { ...at, x: at.x + dx, y: at.y + dy }, was = sim.world.getTile(t); sim.world.setTile(t, createTileWithObject(was.ground, was.biome, TileObjectType.None)); }
    expect([sim.lockedBy('stone_thrower'), sim.lockedBy('steel_wall')].every((x) => x?.endsWith('칸'))).toBe(true);
    const was = sim.world.getTile(at);
    sim.world.setTile(at, createTileWithObject(was.ground, was.biome, TileObjectType.StoneThrower));
    sim['throwers'] = [at];
    const foes = [0, 0.5].map((d) => sim.spawnEnemy('charger', at.x + 3.5, at.y + 0.5 + d, 0));
    sim['tickThrowers'](0.1);
    expect(sim.projectiles).toHaveLength(1);
    for (let t = 0; t < 1.5; t += 0.05) sim['tickProjectiles'](0.05);
    expect(foes.map((e) => e.maxHp - e.hp)).toEqual([DEFENSE.THROW_DAMAGE, DEFENSE.THROW_DAMAGE]);

    const wall = { ...at, y: at.y + 2 };
    sim.world.setTile(wall, createTileWithObject(was.ground, was.biome, TileObjectType.ReinforcedWall));
    Object.assign(p, { x: wall.x + 1.5, y: wall.y + 0.5 });
    sim.stock.put(ItemId.Stone, 100); sim.stock.put(ItemId.SteelPlate, 10);
    expect(sim.upgradeBuilding(wall.x, wall.y)).toBe(false);
    setLevel(sim, 'build', 40);
    expect(sim.upgradeBuilding(wall.x, wall.y)).toBe(true);
    expect(sim.world.getTile(wall).object).toBe(TileObjectType.SteelWall);
    expect([sim.lockedBy('stone_thrower'), sim.lockedBy('steel_wall')]).toEqual([null, null]);
  });
});
