import { describe, expect, it } from 'vitest';
import {
  FLOORS, GameSimulation, HEART, ItemId, KEEPER_LOOT, LAKE, NEW_WORLD_LAYOUT, PET, SKILLS, SPECIAL_COST, TURRET_SPECIALS, TileObjectType, createTileWithObject, deserializeSimulation, isTileSolid, petKey, serializeSimulation,
  type ItemStack,
} from '../src/core';
import { MASTERWORK, findCrafted } from '../src/core/combat/crafted';
import { weaponFor } from '../src/core/combat/forge';
import { BUILDINGS } from '../src/core/simulation/build';
import { heartTiles, lakeTiles } from '../src/core/simulation/underground';
import { WILD, wildAct } from '../src/core/simulation/wildlife';
import { applyClientAction, applyStatePacket, buildStatePacket } from '../src/core/net/mirrorState';
import { createEmptyInput } from '../src/core/simulation/playerState';
import { setLevel } from './statHelper';

const world = (seed = 7) => {
  const sim = new GameSimulation(seed, 256, { worldLayout: NEW_WORLD_LAYOUT }), toasts: string[] = [];
  sim['activateShipBase'](sim.player);
  sim.onToast((t) => toasts.push(t));
  return { sim, p: sim.player, toasts };
};
/** 얼음 호수까지 연 월드의 심장 갱도 앞. */
const atHeart = () => {
  const w = world(), { sim, p } = w, c = sim.coreCoord!;
  sim.elevator = { x: c.x + 30, y: c.y, open: true };
  sim['ensureShafts']();
  setLevel(sim, 'combat', 50);
  p.layer = -1;
  for (const f of FLOORS.slice(0, 2)) {
    const at = sim.shaftOf(f)!;
    Object.assign(p, { x: at.x + 0.5, y: at.y + 1.5 });
    sim['rideShaft'](p, { ...at, layer: p.layer });
    sim.elevator[f.slain] = 1;
  }
  const heart = sim.shaftOf(FLOORS[2]!)!;
  Object.assign(p, { x: heart.x + 0.5, y: heart.y + 1.5 });
  return { ...w, heart, use: () => sim['rideShaft'](p, { ...heart, layer: p.layer }) };
};
const inHeart = () => { const w = atHeart(); w.use(); return w; };
const save = (sim: GameSimulation) => JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' })));
const forgeOf = (...mats: ItemId[]) => ({ mats, lvs: mats.map(() => 10), by: 'a', part: { prep: 0, level: 1, max: 100, dur: 100 } }) as unknown as NonNullable<ItemStack['forge']>;
const hold = (sim: GameSimulation, id: ItemId, ...mats: ItemId[]) => {
  sim.player.inventory.setSlot(0, { id, count: 1, forge: forgeOf(...mats) });
  sim.player.selectedHotbarIndex = 0; sim.player.activeHotbarSet = 0;
};

describe('지하 4층 행성의 심장', () => {
  it('호수 주인을 잡은 뒤 50인 사람이 열고, 재료는 모두 Lv10이다', () => {
    const { sim, p, heart, use, toasts } = atHeart();
    expect([p.layer, sim.world.getTile({ ...heart, layer: LAKE.LAYER }).object]).toEqual([LAKE.LAYER, TileObjectType.DeepShaft]);
    delete sim.elevator!.lord;
    use();
    expect([p.layer, toasts.at(-1)?.includes('호수 주인')]).toEqual([LAKE.LAYER, true]);
    sim.elevator!.lord = 1;
    const stats = sim.nights!.disciplines;
    sim.nights!.disciplines = {};
    use();
    expect([p.layer, toasts.at(-1)?.includes('50')]).toEqual([LAKE.LAYER, true]);
    sim.nights!.disciplines = stats;
    use();
    expect([p.layer, sim.elevator!.heart, sim.levelAt(heart.x + 9, heart.y, HEART.LAYER)]).toEqual([HEART.LAYER, true, 10]);
    expect([sim.climateAt(heart.x + 0.5, heart.y + 1, HEART.LAYER), sim.climateAt(heart.x + 9, heart.y, HEART.LAYER)]).toEqual([null, 'heat']);
    const loaded = deserializeSimulation(save(sim));
    expect([loaded.player.layer, loaded.elevator!.heart]).toEqual([HEART.LAYER, true]);
    use();
    expect(p.layer).toBe(LAKE.LAYER);
  });

  it('어느 시드에서나 갱도에서 상자·주인·심장석까지 걸어갈 수 있다', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const [tiles, goals, vein] of [
        [heartTiles({ x: seed * 7, y: 50 }, seed), [HEART.CHEST, HEART.LAIR], TileObjectType.HeartStoneWall],
        [lakeTiles({ x: seed * 7, y: 50 }, seed), [LAKE.CHEST, LAKE.LAIR, HEART.SHAFT], TileObjectType.FrostIronWall],
      ] as const) {
        const map = new Map(tiles.map((t) => [`${t.x - seed * 7},${t.y - 50}`, t])), seen = new Set<string>(), queue: [number, number][] = [[0, 1]];
        let ore = 0;
        while (queue.length) {
          const [x, y] = queue.pop()!, key = `${x},${y}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const t = map.get(key);
          if (!t) continue;
          if (t.object === vein) ore++;
          // 보통 돌은 곡괭이로 뚫을 수 있다.
          if (t.object !== TileObjectType.StoneWall && isTileSolid(createTileWithObject(t.ground, t.biome, t.object))) continue;
          queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
        }
        expect([seed, ...goals.map((g) => seen.has(`${g.x},${g.y}`)), ore > 8]).toEqual([seed, ...goals.map(() => true), true]);
      }
    }
  });

  it('심장지기는 셋을 돌려 쓰고, 잡으면 재료가 창고로 간다', () => {
    const { sim, p, heart } = inHeart(), lair = { x: heart.x + HEART.LAIR.x + 0.5, y: heart.y + HEART.LAIR.y + 0.5 };
    Object.assign(p, { x: lair.x, y: lair.y - 4 });
    sim['deepTimer'] = 0;
    sim['tickDeep'](0.05);
    const boss = sim.enemies.find((e) => e.warden)!;
    expect([boss.kind, boss.lv]).toEqual(['magmaw', 10]);
    const acts = new Set<string>();
    for (let t = 0; t < 40; t += 0.05) {
      p.hp = p.maxHp; p.invulnTimer = 0;
      sim['tickMagmaw'](boss, p, Math.hypot(boss.x - p.x, boss.y - p.y), 0.05, 3, 10);
      boss.attackTimer = 0;
      if (boss.prowl) acts.add(wildAct(boss)!);
    }
    expect([...acts].sort()).toEqual(['burst', 'crack', 'pound']);
    const had = sim.stock.get(ItemId.HeartStone) ?? 0;
    sim['damageEnemy'](boss, 1e6, 0, 0, true);
    sim.tick(0.05, createEmptyInput(0));
    expect([(sim.stock.get(ItemId.HeartStone) ?? 0) - had, sim.elevator!.keeper]).toEqual([KEEPER_LOOT[0]!.count, sim.day]);
  });

  it('용암아귀의 불기둥은 원에서 나오면 안 맞는다', () => {
    const { sim, p, heart } = inHeart(), e = sim.spawnAnimal('magmaw', heart.x + 0.5, heart.y - 1.5, 10, HEART.LAYER);
    const erupt = (away: number): number => {
      e.prowl = undefined; p.hp = p.maxHp; p.invulnTimer = 0;
      sim['tickBurster'](e, p, 3, 0.05, 3, 10);
      expect(e.spots).toHaveLength(WILD.BURSTS);
      const back = p.x;
      p.x += away;
      sim['tickBurster'](e, p, 3, WILD.BURST_AIM + 0.1, 3, 10);
      p.x = back;
      return p.maxHp - p.hp;
    };
    expect(erupt(0)).toBeGreaterThan(0);
    expect(erupt(9)).toBe(0);
  });
});

describe('60레벨의 칸', () => {
  it('석궁은 화살 하나로 줄지은 적을 꿰뚫고, 꿰뚫는 화살까지 배우면 하나 더 뚫는다', () => {
    const { sim, p } = world();
    setLevel(sim, 'combat', 55);
    hold(sim, ItemId.Crossbow, ItemId.HeartStone, ItemId.Wood, ItemId.Fiber);
    p.inventory.addItem(ItemId.Arrow, 5);
    p.aimAngleRad = 0;
    for (let i = 0; i < 12; i++) for (const dy of [-1, 0, 1]) sim.world.setTile({ x: Math.floor(p.x) + i, y: Math.floor(p.y) + dy, layer: 0 }, createTileWithObject(1, 0, TileObjectType.None));
    const foes = [2, 3.5, 5, 6.5].map((x) => { const e = sim['spawnEnemy']('charger', p.x + x, p.y, 0); e.hp = e.maxHp = 5000; return e; });
    sim['useWeaponFor'](p, weaponFor(p.inventory.getSlot(0))!);
    for (let t = 0; t < 0.6; t += 0.02) sim['tickProjectiles'](0.02);
    expect(foes.map((e) => e.hp < 5000)).toEqual([true, true, true, true]);
    setLevel(sim, 'combat', 50);
    expect(sim.useNeed(p.inventory.getSlot(0))).not.toBeNull();
  });

  it('별 떨구기는 떠 있는 동안 안 다치고 떨어지며 둘레를 친다', () => {
    const { sim, p } = world();
    setLevel(sim, 'combat', 60);
    hold(sim, ItemId.IronSword, ItemId.IronIngot, ItemId.Wood, ItemId.Fiber);
    const e = sim['spawnEnemy']('charger', p.x + 3.5, p.y, 0);
    e.hp = e.maxHp = 9000;
    sim['trySkill'](p, 'star');
    expect(p.starTimer).toBeGreaterThan(0);
    const hp = p.hp;
    sim['damagePlayer'](30, p.id);
    expect(p.hp).toBe(hp);
    sim['tickStar'](p, 0.2);
    expect(e.hp).toBe(9000);
    sim['tickStar'](p, 1);
    expect([e.hp < 9000, p.starCooldown > 0, sim['skillBlock'](p, 'star') !== null]).toEqual([true, true, true]);
    expect(SKILLS.star.key).toBe('U');
  });

  it('괴수검은 넣은 보스의 힘을 갖고, 쓰는 것은 누구나 한다', () => {
    const { sim } = world(), spec = findCrafted('beast_blade')!;
    const blade = (part: ItemId): ItemStack => ({ id: ItemId.BeastBlade, count: 1, forge: forgeOf(part, ItemId.Wood, ItemId.Fiber) }), of = (part: ItemId) => weaponFor(blade(part))!;
    expect(of(ItemId.StormFeather).cooldown).toBeLessThan(of(ItemId.ChargeHorn).cooldown);
    expect(of(ItemId.ChargeHorn).knockback).toBeGreaterThan(of(ItemId.StormFeather).knockback);
    expect([of(ItemId.ColossusPlate).armorPierce, of(ItemId.QueenSac).onHit?.poison !== undefined, of(ItemId.MotherCore).onHit?.leech !== undefined]).toEqual([true, true, true]);
    expect([sim.useNeed(blade(ItemId.QueenSac)), sim.craftNeed(spec) !== null]).toEqual([null, true]);
  });

  it('걸작은 다 만든 순간에 정해지고 더 세고 오래간다', () => {
    const { sim, p } = world(), forge = forgeOf(ItemId.IronIngot, ItemId.Wood, ItemId.Fiber);
    const luck = () => { let n = 0; for (let i = 0; i < 1000; i++) if (sim['masterwork'](p, forge).master) n++; return n / 1000; };
    expect(luck()).toBe(0);
    setLevel(sim, 'craft', 60);
    expect(Math.abs(luck() - MASTERWORK.CHANCE)).toBeLessThan(0.06);
    let made = forge;
    while (!made.master) made = sim['masterwork'](p, forge);
    expect(weaponFor({ id: ItemId.IronSword, count: 1, forge: made })!.damage).toBeGreaterThan(weaponFor({ id: ItemId.IronSword, count: 1, forge })!.damage);
    expect([made.part!.max, made.part!.dur]).toEqual([150, 150]);
  });

  it('포탑 특화는 하나만 고르고 저장된다', () => {
    const { sim, p } = world(), at = { x: Math.floor(p.x) + 2, y: Math.floor(p.y), layer: 0 };
    sim.world.setTile(at, createTileWithObject(1, 0, TileObjectType.Turret));
    for (const { id } of SPECIAL_COST) sim.stock.set(id, 100);
    expect(sim.trySpecialize(at.x, at.y, 'reach')).toBe(false);
    setLevel(sim, 'build', 55);
    const was = sim.turretRangeAt(at);
    expect([sim.trySpecialize(at.x, at.y, 'constructor'), sim.trySpecialize(at.x, at.y, 'reach'), sim.trySpecialize(at.x, at.y, 'reach')]).toEqual([false, true, false]);
    expect(sim.turretRangeAt(at)).toBeCloseTo(was * TURRET_SPECIALS.reach.range!);
    expect(sim.stock.get(SPECIAL_COST[0]!.id)).toBe(100 - SPECIAL_COST[0]!.count);
    applyClientAction(sim, p.id, { type: 'specialize_turret', x: at.x, y: at.y, special: 'power' });
    expect([sim.buildingMod(at)?.special, deserializeSimulation(save(sim)).buildingMod(at)?.special]).toEqual(['power', 'power']);
  });

  it('거대 방벽은 네 칸을 막고 건설 60부터 만든다', () => {
    const { sim } = world(), spec = BUILDINGS.find((b) => b.id === 'great_wall')!;
    expect(spec.size).toEqual({ w: 2, h: 2 });
    expect(sim.lockedBy('great_wall')).not.toBeNull();
    const at = { x: 10, y: 10, layer: 0 };
    sim.world.setTile(at, { ...createTileWithObject(1, 0, TileObjectType.GreatWall), size: { w: 2, h: 2 } });
    expect(sim.world.anchorOf({ x: 11, y: 9, layer: 0 })).toEqual(at);
  });

  it('길들인 동물을 타면 빨라지고 맞거나 구르면 내린다', () => {
    const { sim, p, toasts } = world();
    sim.nights!.pets = { [petKey(p.name)]: { kind: 'grazer', lv: 1 } };
    sim['tickPets'](0.05);
    expect([sim.tryRide(), toasts.at(-1)?.includes('타고 다니기')]).toEqual([false, true]);
    setLevel(sim, 'gather', 55);
    const input = { ...createEmptyInput(0), moveX: 1 };
    const step = () => { const at = { x: p.x, y: p.y }; sim['updateMovementAndDashFor'](p, 0.05, input); const far = p.x - at.x; Object.assign(p, at); return far; };
    const walk = step();
    expect([sim.canRide(), sim.tryRide(), p.riding]).toEqual([true, true, true]);
    expect(step()).toBeCloseTo(walk * PET.RIDE_SPEED);
    p.x += 6;
    sim['tickPets'](0.05);
    expect(sim.pets[0]!.x).toBe(p.x);
    const mirror = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
    applyStatePacket(mirror, buildStatePacket(sim, 1, p.id));
    expect(mirror.getPlayer(p.id)!.riding).toBe(true);
    p.invulnTimer = 0;
    sim['damagePlayer'](1, p.id);
    expect(p.riding).toBe(false);
    sim.tryRide();
    sim['updateMovementAndDashFor'](p, 0.05, { ...input, dashPressed: true });
    expect(p.riding).toBe(false);
  });
});
