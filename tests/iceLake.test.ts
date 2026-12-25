import { describe, expect, it } from 'vitest';
import {
  ANIMALS, DEEP, GATHER_FX, GameSimulation, GroundType, ItemId, LAKE, LORD_LOOT, NEW_WORLD_LAYOUT, PET, SKILLS, TileObjectType, createTileWithObject, deserializeSimulation, petKey, serializeSimulation,
  type ItemStack,
} from '../src/core';
import { findCrafted, type CraftedType } from '../src/core/combat/crafted';
import { wearShelter, weaponFor } from '../src/core/combat/forge';
import { BUILDINGS, buildingFor } from '../src/core/simulation/build';
import { applyStatePacket, buildStatePacket } from '../src/core/net/mirrorState';
import { OUTPOST, isFort, isMine } from '../src/core/simulation/outposts';
import { carryGrowth, cloneNights } from '../src/core/simulation/nightRaids';
import { WILD } from '../src/core/simulation/wildlife';
import { setLevel } from './statHelper';

const world = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT }), toasts: string[] = [];
  sim['activateShipBase'](sim.player);
  sim.onToast((t) => toasts.push(t));
  return { sim, p: sim.player, toasts };
};
/** 검은 굴을 연 월드의 얼음 갱도 앞. */
const atIce = () => {
  const w = world(), { sim, p } = w, c = sim.coreCoord!;
  sim.elevator = { x: c.x + 30, y: c.y, open: true };
  sim['ensureShaft']();
  const first = sim.shaftAt()!, ice = sim.iceShaftAt()!;
  setLevel(sim, 'combat', 40);
  Object.assign(p, { layer: -1, x: first.x + 0.5, y: first.y + 1.5 });
  sim['rideShaft'](p, { ...first, layer: -1 });
  Object.assign(p, { x: ice.x + 0.5, y: ice.y + 1.5 });
  const use = () => sim['rideShaft'](p, { ...ice, layer: p.layer });
  return { ...w, first, ice, use };
};
const inLake = () => { const w = atIce(); w.sim.elevator!.warden = 1; w.use(); return w; };
const save = (sim: GameSimulation) => JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' })));
const made = (id: ItemId, ...mats: ItemId[]): ItemStack => ({ id, count: 1, forge: { mats, lvs: mats.map(() => 8), part: { prep: 0, level: 1, max: 100, dur: 100 } } as unknown as ItemStack['forge'] });
const hold = (sim: GameSimulation, id: ItemId) => { sim.player.inventory.setSlot(0, made(id, ItemId.IronIngot, ItemId.Wood, ItemId.Fiber)); sim.player.selectedHotbarIndex = 0; sim.player.activeHotbarSet = 0; };

describe('지하 3층 얼음 호수', () => {
  it('굴 주인을 잡은 뒤 40인 사람이 열고, 재료는 Lv8부터다', () => {
    const { sim, p, ice, use, toasts } = atIce();
    expect([p.layer, sim.world.getTile({ ...ice, layer: DEEP.LAYER }).object]).toEqual([DEEP.LAYER, TileObjectType.DeepShaft]);
    use();
    expect([p.layer, toasts.at(-1)?.includes('굴 주인')]).toEqual([DEEP.LAYER, true]);
    sim.elevator!.warden = 1;
    (sim.nights!.stats as Record<string, number>) = {};
    use();
    expect([p.layer, toasts.at(-1)?.includes('40')]).toEqual([DEEP.LAYER, true]);
    setLevel(sim, 'gather', 40);
    use();
    expect([p.layer, sim.elevator!.lake]).toEqual([LAKE.LAYER, true]);
    const tiles = [...sim.world.getModifiedTiles()].filter((t) => t.coord.layer === LAKE.LAYER);
    expect(tiles.filter((t) => t.newTile.object === TileObjectType.FrostIronWall).length).toBeGreaterThan(15);
    expect(tiles.filter((t) => t.newTile.ground === GroundType.Ice).length).toBeGreaterThan(250);
    expect([sim.levelAt(ice.x, ice.y, LAKE.LAYER), sim.levelAt(ice.x + 15, ice.y, LAKE.LAYER), sim.levelAt(9999, 9999, DEEP.LAYER)]).toEqual([8, 9, 7]);
    const loaded = deserializeSimulation(save(sim));
    expect([loaded.player.layer, loaded.elevator!.lake]).toEqual([LAKE.LAYER, true]);
    use();
    expect(p.layer).toBe(DEEP.LAYER);
  });

  it('얼음 갱도가 없던 월드에는 불러온 뒤 한 번 생긴다', () => {
    const { sim, p, ice } = atIce(), at = { ...ice, layer: DEEP.LAYER }, was = sim.world.getTile(at);
    sim.world.setTile(at, createTileWithObject(was.ground, was.biome, TileObjectType.StoneWall));
    sim.guideFlags.delete('ice_shaft');
    sim['ensureIceShaft']();
    expect(sim.world.getTile(at).object).toBe(TileObjectType.StoneWall); // 사람이 서 있다
    p.layer = -1;
    sim['ensureIceShaft']();
    expect(sim.world.getTile(at).object).toBe(TileObjectType.DeepShaft);
  });

  it('늘 춥지만 갱도와 횃불 곁은 따뜻하다', () => {
    const { sim, ice } = inLake(), x = ice.x + LAKE.LAIR.x, y = ice.y + LAKE.LAIR.y;
    expect([sim.climateAt(ice.x + 0.5, ice.y + 1.5, LAKE.LAYER), sim.climateAt(x + 0.5, y + 0.5, LAKE.LAYER), sim.climateAt(ice.x, ice.y, DEEP.LAYER)]).toEqual([null, 'cold', null]);
    const at = { x: x + 2, y, layer: LAKE.LAYER }, was = sim.world.getTile(at);
    sim.world.setTile(at, createTileWithObject(was.ground, was.biome, TileObjectType.Torch));
    expect(sim.climateAt(x + 0.5, y + 0.5, LAKE.LAYER)).toBeNull();
  });

  it('호수 주인을 잡으면 재료를 주고 며칠 뒤 다시 온다. 굴 주인과는 따로 센다', () => {
    const { sim, p, ice } = inLake(), second = () => { sim['deepTimer'] = 0; sim['tickDeep'](0.1); };
    for (let i = 0; i < 12; i++) second();
    expect(sim.enemies.filter((e) => e.layer === LAKE.LAYER).every((e) => e.wild && e.lv! >= 8)).toBe(true);
    Object.assign(p, { x: ice.x + LAKE.LAIR.x + 3.5, y: ice.y + LAKE.LAIR.y + 0.5 });
    second();
    const boss = sim.enemies.find((e) => e.warden)!;
    expect([boss.kind, boss.lv]).toEqual(['frosthorn', 9]);
    sim['damageEnemy'](boss, 1e6, 0, 0, true);
    for (const { id, count } of LORD_LOOT) expect(sim.stock.get(id) ?? 0).toBeGreaterThanOrEqual(count);
    expect([sim.elevator!.lord, sim.elevator!.warden, sim.stock.countAt(ItemId.FrostHide, 9)]).toEqual([sim.day, 1, 4]);
    second();
    expect(sim.enemies.some((e) => e.warden)).toBe(false);
    sim.day += LAKE.RESPAWN_DAYS;
    second();
    expect(sim.enemies.some((e) => e.warden)).toBe(true);
  });

  it('서리뿔의 얼음은 옆으로 비키면 피하고 바위에 막힌다', () => {
    const { sim, p, ice } = inLake();
    Object.assign(p, { x: ice.x + LAKE.LAIR.x + 0.5, y: ice.y + LAKE.LAIR.y + 0.5 });
    const crack = (dy: number, wall = false) => {
      sim.enemies.length = 0; p.hp = p.maxHp; p.invulnTimer = 0;
      const y = p.y, e = sim.spawnAnimal('frosthorn', p.x + 4, p.y, 8, LAKE.LAYER);
      const at = { x: Math.floor(p.x + 2), y: Math.floor(p.y), layer: LAKE.LAYER }, was = sim.world.getTile(at);
      const step = () => sim['tickHunter'](e, p, Math.hypot(p.x - e.x, p.y - e.y), 0.05, 2, 20);
      step();
      expect(e.prowl).toBe('aim');
      p.y += dy;
      if (wall) sim.world.setTile(at, createTileWithObject(was.ground, was.biome, TileObjectType.StoneWall));
      for (let t = 0; t < WILD.CRACK_AIM + 0.1; t += 0.05) step();
      sim.world.setTile(at, was);
      p.y = y;
      return p.hp < p.maxHp;
    };
    expect([crack(0), crack(1.6), crack(0, true)]).toEqual([true, false, false]);
  });

  it('서리철은 채집 50의 칸이 있어야 캔다', () => {
    const { sim } = world();
    setLevel(sim, 'gather', 45);
    const lock = () => sim.gatherLock(sim['tileYields'](TileObjectType.FrostIronWall, sim.player.id)[0]!);
    expect(lock()).toContain('심층 광맥');
    setLevel(sim, 'gather', GATHER_FX.FROST_AT);
    expect(lock()).not.toContain('심층 광맥');
  });
});

describe('41~50레벨', () => {
  it('회오리는 도는 동안 둘레를 여러 번 베고, 걸을 수 있다', () => {
    const { sim, p } = world();
    hold(sim, ItemId.WoodSpear);
    setLevel(sim, 'combat', 45);
    sim['trySkill'](p, 'whirl');
    expect(p.whirlTimer).toBe(0);
    setLevel(sim, 'combat', 50);
    const e = sim['spawnEnemy']('charger', p.x + 1.5, p.y, 0);
    e.hp = e.maxHp = 1e6;
    let hits = 0, last = e.hp;
    sim['trySkill'](p, 'whirl');
    for (let t = 0; t < 2; t += 0.05) { sim['tickWhirl'](p, 0.05); e.x = p.x + 1.5; e.y = p.y; if (e.hp < last) { hits++; last = e.hp; } }
    expect(hits).toBe(Math.round(SKILLS.whirl.seconds / SKILLS.whirl.every));
    expect([p.whirlTimer, p.whirlCooldown > 10]).toEqual([0, true]);
    const mirror = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
    applyStatePacket(mirror, buildStatePacket(sim, 1, p.id));
    expect(mirror.players.get(p.id)!.whirlCooldown).toBe(p.whirlCooldown);
  });

  it('미늘창·탐험복·흑철판의 자리', () => {
    for (const [id, stat, level] of [['halberd', 'combat', 45], ['coat', 'craft', 50]] as const) expect(findCrafted(id as CraftedType)!.need).toEqual([stat, level]);
    const pole = weaponFor(made(ItemId.Halberd, ItemId.BlackPlate, ItemId.Wood, ItemId.Fiber))!;
    expect(pole.range).toBeGreaterThan(weaponFor(made(ItemId.GreatSword, ItemId.BlackPlate, ItemId.Wood, ItemId.Fiber))!.range);
    const coat = made(ItemId.Coat, ItemId.FireHide, ItemId.FrostHide, ItemId.Fiber), hide = made(ItemId.HideArmor, ItemId.FireHide, ItemId.FrostHide, ItemId.Fiber);
    expect([wearShelter(coat, 'heat'), wearShelter(coat, 'cold'), wearShelter(hide, 'cold') < 1]).toEqual([1, 1, true]);
  });

  it('증기 포탑은 앞의 적을 한꺼번에 밀치고 총알을 안 쓴다', () => {
    const { sim } = world(), c = sim.coreCoord!, at = { x: c.x + 4, y: c.y + 4, layer: 0 };
    sim.nights!.ammo = { type: 'pierce', charges: 10 };
    const spec = BUILDINGS.find((b) => b.id === 'steam_turret')!;
    expect(buildingFor(TileObjectType.Turret, 'steam')?.id).toBe('steam_turret');
    expect(spec.need).toBe(45);
    const foes = [0, 0.6].map((dy) => sim['spawnEnemy']('tank', at.x + 3, at.y + dy, 0)), hp = foes.map((e) => e.hp);
    const away = sim['spawnEnemy']('tank', at.x - 3, at.y, 0), full = away.hp;
    sim['blowSteam'](at, 0, 4.2, 1);
    foes.forEach((e, i) => expect(e.hp).toBeLessThan(hp[i]!));
    expect([away.hp, sim.nights!.ammo!.charges]).toEqual([full, 10]);
  });

  it('요새형 전초기지의 포탑은 더 세고, 강화하면 채굴형 덤까지 얻는다', () => {
    const { sim, p } = world(), c = sim.coreCoord!, x = c.x + 60, y = c.y, at = { x: x + 3, y, layer: 0 };
    sim.nights!.outposts = [{ x, y, born: 1, kind: 'mine', store: {} }];
    const post = sim.outposts[0]!, plain = sim['turretDamage'](at), dig = sim.outpostYield(at);
    Object.assign(p, { x: x + 1, y: y + 1 });
    for (const { id, count } of OUTPOST.STRONG_COST) sim['addStock'](id, count);
    expect(sim.manageOutpost(x, y, 'upgrade')).toBe(false);
    setLevel(sim, 'build', 50);
    expect(sim.manageOutpost(x, y, 'upgrade')).toBe(true);
    expect([isMine(post), isFort(post), sim.outpostYield(at)]).toEqual([true, true, dig]);
    expect(sim['turretDamage'](at)).toBeCloseTo(plain * OUTPOST.FORT_DAMAGE);
    expect(sim.manageOutpost(x, y, 'upgrade')).toBe(false);
  });
});

describe('동물 길들이기', () => {
  const near = (kind: 'beast' | 'grazer' | 'cavebear') => {
    const w = world();
    setLevel(w.sim, 'gather', GATHER_FX.TAME_AT);
    const e = w.sim.spawnAnimal(kind, w.p.x + 1.5, w.p.y, 4);
    w.p.inventory.addItem(ItemId.Meat, 5);
    return { ...w, e, tame: () => w.sim['tryTame'](w.p, e.x, e.y) };
  };

  it('힘 빠진 동물에게 먹이를 주면 따라다니고, 저장과 이름 바꾸기에도 남는다', () => {
    const { sim, p, e, tame, toasts } = near('beast');
    tame();
    expect([sim.petOf(), toasts.at(-1)?.includes('40%')]).toEqual([null, true]);
    expect(sim.weakBeastNear()).toBeNull();
    e.hp = e.maxHp * 0.3;
    expect(sim.weakBeastNear()).toBe(e);
    tame();
    expect([sim.petOf(), sim.enemies.includes(e), p.inventory.countOf(ItemId.Meat), sim.pets.length]).toEqual([{ kind: 'beast', lv: 4 }, false, 5 - PET.FOOD, 1]);
    p.x += 30;
    sim['tickPets'](0.05);
    expect(Math.hypot(sim.pets[0]!.x - p.x, sim.pets[0]!.y - p.y)).toBeLessThan(1);
    const mirror = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
    applyStatePacket(mirror, buildStatePacket(sim, 1, p.id));
    expect(mirror.pets).toEqual(sim.pets);
    const loaded = deserializeSimulation(save(sim));
    loaded['tickPets'](0.05);
    expect([loaded.petOf()?.kind, loaded.pets.length]).toEqual(['beast', 1]);
    expect(cloneNights(sim.nights!).pets).not.toBe(sim.nights!.pets);
    expect(carryGrowth(sim.nights!, p.name, '새이름').pets![petKey('새이름')]).toEqual({ kind: 'beast', lv: 4 });
  });

  it('칸이 없거나 굴곰이면 길들지 않는다', () => {
    const { e, tame, sim } = near('cavebear');
    e.hp = 1;
    expect([tame(), sim.petOf()]).toEqual([false, null]);
    const other = near('beast');
    setLevel(other.sim, 'gather', 40);
    other.e.hp = 1;
    expect(other.tame()).toBe(false);
  });

  it('덤비는 적을 물고, 풀뜯이는 대신 캐는 시간을 줄인다', () => {
    const { sim, p } = world();
    sim.nights!.pets = { [petKey(p.name)]: { kind: 'beast', lv: 4 } };
    const calm = sim.spawnAnimal('grazer', p.x + 1, p.y, 1), foe = sim['spawnEnemy']('charger', p.x + 3, p.y, 0), was = [calm.hp, foe.hp];
    for (let t = 0; t < 2; t += 0.05) sim['tickPets'](0.05);
    expect([calm.hp === was[0], foe.hp < was[1]!, foe.lastBy]).toEqual([true, true, p.id]);
    const pace = sim['gatherPace'](p);
    sim.nights!.pets = { [petKey(p.name)]: { kind: 'grazer', lv: 1 } };
    const hp = foe.hp;
    for (let t = 0; t < 2; t += 0.05) sim['tickPets'](0.05);
    expect([foe.hp, sim.pets[0]!.kind]).toEqual([hp, 'grazer']);
    expect(sim['gatherPace'](p)).toBeCloseTo(pace * (1 - PET.GATHER));
    expect(ANIMALS.grazer.sight).toBe(0);
  });
});
