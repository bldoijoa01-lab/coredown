import './classicRules';
import { describe, expect, it } from 'vitest';
import * as core from '../src/core';

const { ItemId, TileObjectType } = core;
const idle = (over: Partial<core.PlayerInputState> = {}) => ({ ...core.createEmptyInput(), ...over });

/** 탁 트인 땅에 코어를 켠 월드. */
function field() {
  const sim = new core.GameSimulation(11, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  sim.player.x = x + .5; sim.player.y = y + 1.5;
  sim.tick(1.1, idle({ aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true }));
  for (const wave of [0, 1]) sim.guideFlags.add(core.prologueWaveFlag(wave));
  const at = { x: x + 9, y: y + 9 };
  for (let dy = -14; dy <= 14; dy++) for (let dx = -14; dx <= 14; dx++) {
    const c = { x: at.x + dx, y: at.y + dy, layer: 0 };
    const t = sim.world.getTile(c);
    if (t.object !== TileObjectType.Core) sim.world.setTile(c, core.createTileWithObject(t.ground, t.biome, TileObjectType.None));
  }
  sim.player.x = at.x + .5; sim.player.y = at.y + .5;
  const hold = (id: core.ItemId, count = 1) => {
    const slot = sim.player.selectedHotbarSlot;
    sim.player.inventory.replaceAllSlots(sim.player.inventory.getSlotsSnapshot().map((s, i) => (i === slot ? { id, count } : s)));
  };
  return { sim, at, hold, p: sim.player };
}

describe('새 적', () => {
  it('비행형은 벽을 넘어 포탑을 쪼고, 지뢰를 밟지 않는다', () => {
    const { sim, at, p } = field();
    p.x = at.x - 12; p.y = at.y + 12;
    const tc = { x: at.x, y: at.y, layer: 0 };
    sim.world.setTile(tc, core.createTileWithObject(core.GroundType.Dirt, core.BiomeType.LandingPlains, TileObjectType.Turret));
    sim.turrets.set(core.tileKey(tc), { coord: tc, ammo: 0, maxAmmo: 20, fireTimer: 0, aimAngleRad: 0, targetEnemyId: null } as core.TurretState);
    for (let i = -2; i <= 2; i++) for (const c of [{ x: at.x + i, y: at.y - 2 }, { x: at.x + i, y: at.y + 2 }, { x: at.x - 2, y: at.y + i }, { x: at.x + 2, y: at.y + i }]) {
      sim.world.setTile({ ...c, layer: 0 }, core.createTileWithObject(core.GroundType.Dirt, core.BiomeType.LandingPlains, TileObjectType.StoneWallBuilt));
    }
    sim.mines.push({ id: 9001, x: at.x + 4, y: at.y + .5, layer: 0, armTimer: 0, armed: true, triggerRadius: 1, blastRadius: 2, damage: 80, knockback: 1 });
    const before = sim.world.getTile(tc).objectHp;
    sim.spawnEnemy('flyer', at.x + 8, at.y + .5, 0);
    for (let i = 0; i < 120; i++) sim.tick(.05, idle());
    expect(sim.world.getTile(tc).objectHp).toBeLessThan(before);
    expect(sim.world.getTile({ x: at.x + 2, y: at.y, layer: 0 }).object).toBe(TileObjectType.StoneWallBuilt);
    expect(sim.mines).toHaveLength(1);
  });

  it('중장갑은 앞이 단단하고 뒤와 폭발에는 다친다', () => {
    const { sim, at, hold, p } = field();
    const hit = (heading: number, item = ItemId.WoodSpear) => {
      sim.enemies.length = 0;
      const tank = sim.spawnEnemy('tank', p.x + 1.6, p.y, 0);
      tank.heading = heading;
      const hp = tank.hp;
      hold(item);
      p.attackCooldownTimer = 0;
      sim.tick(.01, idle({ aimWorldX: p.x + 2, aimWorldY: p.y, primaryPressed: true, primaryHeld: true }));
      return hp - tank.hp;
    };
    const back = hit(0), front = hit(Math.PI);
    expect(back).toBe(18);
    expect(front).toBeLessThanOrEqual(5);
    expect(at.x).toBeDefined();
  });

  it('포자는 떨어질 자리를 먼저 보이고 구름은 산소를 줄이며 방독면이 막는다', () => {
    const { sim, p } = field();
    const spore = sim.spawnEnemy('spore', p.x + 5, p.y, 0);
    sim.tick(.05, idle());
    expect(sim.sporeClouds[0]!.fly).toBeGreaterThan(0);
    const hp = p.hp;
    for (let i = 0; i < 40; i++) sim.tick(.05, idle());
    expect(p.oxygen).toBeLessThan(90);
    expect(p.hp).toBeLessThan(hp);
    p.inventory.addItem(ItemId.SporeMask, 1);
    const kept = p.hp;
    spore.attackTimer = 99;
    for (let i = 0; i < 40; i++) sim.tick(.05, idle());
    expect(p.hp).toBeGreaterThanOrEqual(kept);
    expect(p.oxygen).toBe(100);

    const mirror = new core.GameSimulation(11, 256, { worldLayout: 'crash_site' });
    sim.sporeClouds.push({ id: 1, x: 1, y: 1, layer: 0, fromX: 0, fromY: 0, fly: 0, life: 3 });
    core.applyStatePacket(mirror, core.buildStatePacket(sim, 1, p.id));
    expect(mirror.sporeClouds.length).toBe(sim.sporeClouds.length);
  });

  it('새 둥지는 이름 있는 습격을 보내고 구성이 다르다', () => {
    const nest = (archetypeId: core.NestArchetypeId) => ({ archetypeId, sizeTier: 'medium' as const });
    expect(core.raidTypeFor(nest('canyon_nest'), 1, 4)).toBeNull();
    expect(['canyon_nest', 'armored_nest', 'spore_nest'].map((n) => core.raidTypeFor(nest(n as core.NestArchetypeId), 2, 4))).toEqual(['swoop', 'breach', 'miasma']);
    const kinds = (t: core.RaidTypeId) => new Set([0, 1, 2, 3, 4].map((i) => core.raidEnemy(t, i, 5)));
    expect([...kinds('breach')]).toEqual(['tank', 'charger']);
    const { sim } = field();
    expect(sim.nests.some((n) => n.archetypeId === 'canyon_nest')).toBe(true);
    expect(sim.nests.some((n) => n.archetypeId === 'armored_nest' || n.archetypeId === 'spore_nest')).toBe(true);
  });
});

describe('전설 장비', () => {
  it('장소의 것부터 겹치지 않게 나오고 다 나오면 비어 있다', () => {
    const given = new Set<string>();
    const first = core.pickRelic('mine', given, .1)!;
    expect(first.from).toBe('mine');
    for (let i = 0; i < core.RELICS.length; i++) given.add(core.relicFlag(core.pickRelic('mine', given, .7)!.id));
    expect(given.size).toBe(core.RELICS.length);
    expect(core.pickRelic('hold', given, .5)).toBeNull();
  });

  it('화물칸 원정지에는 파수꾼과 전설 장비가 있고 찾으면 팀에 알린다', () => {
    const { sim, p } = field();
    const site = core.getFieldCargoSite(11, 'crash_site')!;
    p.x = site.x + .5; p.y = site.y + 9;
    sim.tick(1.1, idle());
    const guards = sim.enemies.filter((e) => e.guardAt);
    expect(guards.length).toBeGreaterThan(0);
    // 습격으로 세지 않는다.
    expect(guards.every((e) => e.isNestGuard)).toBe(true);
    sim.enemies.length = 0;
    sim.tick(1.1, idle());
    expect(sim.guideFlags.has(`guards:${site.x},${site.y}`)).toBe(true);
    const crate = core.getFieldCargoCrates(11, 'crash_site')[1]!;
    p.x = crate.x + .5; p.y = crate.y + 1.5;
    const toasts: string[] = [];
    sim.onToast((m) => toasts.push(m));
    sim.tick(1.1, idle({ aimWorldX: crate.x + .5, aimWorldY: crate.y + .5, interactPressed: true }));
    const relic = sim.chests.get(core.tileKey({ ...crate, layer: 0 }))!.getSlotsSnapshot().find((s) => core.findRelic(s.id))!;
    expect(relic).toBeDefined();
    p.inventory.addItem(relic.id, 1);
    sim.tick(1.1, idle());
    expect(toasts.some((t) => t.includes('전설 장비'))).toBe(true);
    const loaded = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(loaded.player.inventory.countOf(relic.id)).toBe(1);
    expect(loaded.guideFlags.has(core.relicFoundFlag(relic.id))).toBe(true);
  });

  it('효과가 실제로 적용된다', () => {
    const { sim, hold, p } = field();
    // 천둥 창: 옆의 적에게 번개
    const a = sim.spawnEnemy('charger', p.x + 1.5, p.y, 0), b = sim.spawnEnemy('charger', p.x + 1.5, p.y + 2.8, 0);
    hold(ItemId.StormSpear);
    sim.tick(.01, idle({ aimWorldX: p.x + 2, aimWorldY: p.y, primaryPressed: true, primaryHeld: true }));
    expect([a.maxHp - a.hp, b.maxHp - b.hp]).toEqual([34, 16]);
    // 서리 검: 느려짐
    sim.enemies.length = 0; p.attackCooldownTimer = 0;
    const c = sim.spawnEnemy('tank', p.x + 1.5, p.y, 0);
    hold(ItemId.FrostBlade);
    sim.tick(.01, idle({ aimWorldX: p.x + 2, aimWorldY: p.y, primaryPressed: true, primaryHeld: true }));
    expect(c.shockSeconds).toBeGreaterThan(1.9);
    // 수호자의 심장: 한 번만 버틴다
    sim.enemies.length = 0; p.invulnTimer = 0;
    hold(ItemId.GuardianHeart);
    sim.damagePlayer(999, p.id);
    expect(p.isAlive).toBe(true);
    p.invulnTimer = 0;
    sim.damagePlayer(999, p.id);
    expect(p.isAlive).toBe(false);
  });

  it('공명 곡괭이는 맞닿은 바위를 함께 캐고 장갑은 더 빨리 캔다', () => {
    const { sim, at, hold, p } = field();
    for (const dx of [2, 3]) sim.world.setTile({ x: at.x + dx, y: at.y, layer: 0 }, core.createTileWithObject(core.GroundType.Dirt, core.BiomeType.LandingPlains, TileObjectType.StoneWall));
    const full = sim.world.getTile({ x: at.x + 3, y: at.y, layer: 0 }).objectHp;
    hold(ItemId.ResonantPickaxe);
    const swing = () => { p.swingCooldownTimer = 0; sim.tick(.01, idle({ aimWorldX: at.x + 2.5, aimWorldY: at.y + .5, primaryPressed: true, primaryHeld: true })); return p.swingCooldownTimer; };
    const plain = swing();
    expect(sim.world.getTile({ x: at.x + 3, y: at.y, layer: 0 }).objectHp).toBeLessThan(full);
    p.inventory.addItem(ItemId.SwiftGloves, 1);
    expect(swing()).toBeCloseTo(plain * core.GLOVES_COOLDOWN_MULT, 3);
  });
});

describe('차례로 열리는 제작 목록', () => {
  const recipes = new core.CraftingSystem().recipes;
  const shown = (flags: Set<string>, techs = new Set<string>()) => recipes.filter((r) => core.isRecipeRevealed(r, flags, techs));

  it('처음에는 적고 재료를 만나면 늘어난다', () => {
    const { sim, p } = field();
    const start = shown(sim.guideFlags).length;
    expect(start).toBeLessThan(recipes.length / 3);
    p.inventory.addItem(ItemId.CopperIngot, 1);
    for (const id of [ItemId.Wood, ItemId.Stone, ItemId.Fiber]) p.inventory.addItem(id, 1);
    sim.tick(1.1, idle());
    expect(shown(sim.guideFlags).length).toBeGreaterThan(start);
    expect(core.nextMaterial(recipes, sim.guideFlags, new Set())).not.toBeNull();
  });

  it('예전 저장은 전부 열리고 새 저장은 이어서 열린다', () => {
    const { sim } = field();
    const save = core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' });
    expect(core.deserializeSimulation(save).guideFlags.has(core.SEEN_ALL)).toBe(false);
    const old = { ...save, guideFlags: (save.guideFlags ?? []).filter((f) => !f.startsWith('seen:')) };
    expect(shown(core.deserializeSimulation(old).guideFlags as Set<string>)).toHaveLength(recipes.length);
  });
});
