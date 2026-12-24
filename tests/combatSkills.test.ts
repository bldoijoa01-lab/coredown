import { describe, expect, it } from 'vitest';
import {
  COMBAT_FX, CRAFT_FX, GameSimulation, ItemId, NEW_WORLD_LAYOUT, PlayerState, SKILLS, TileObjectType, createEmptyInput, createTileWithObject, deserializeSimulation, fitsExtra,
  serializeSimulation, statXpFor, traitPoints, weaponFor, type MeleeSwingEvent, type PlayerInputState, type StatId,
} from '../src/core';
import { CRAFTED, findCrafted } from '../src/core/combat/crafted';
import { sameKind } from '../src/core/items/materialLevel';
import { MovementPredictor } from '../src/core/net/movementPrediction';
import { applyClientAction, applyStatePacket, buildStatePacket, mergePlayerInput } from '../src/core/net/mirrorState';

const setLevel = (sim: GameSimulation, id: StatId, level: number, name = sim.player.name) => { (sim.nights!.stats ??= {})[`${id}:${name}`] = statXpFor(level); };
/** 둘레를 비운 땅에 창을 들고 선다. */
const world = (level = 30, item: ItemId = ItemId.WoodSpear) => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim.enemies.length = 0;
  const p = sim.player, cx = sim.coreCoord!.x, cy = sim.coreCoord!.y + 8;
  for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 4; x <= cx + 9; x++) {
    const tile = sim.world.getTile({ x, y, layer: 0 });
    sim.world.setTile({ x, y, layer: 0 }, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
  }
  p.x = cx + 0.5; p.y = cy + 0.5;
  p.inventory.replaceAllSlots([]);
  if (item) p.inventory.setSlot(p.selectedHotbarSlot, { id: item, count: 1 });
  setLevel(sim, 'combat', level);
  return sim;
};
const foe = (sim: GameSimulation, dx: number, dy = 0, hp = 1000) => {
  const e = sim.spawnEnemy('charger', sim.player.x + dx, sim.player.y + dy, 0, {});
  e.hp = e.maxHp = hp; e.speed = 0; e.attackDamage = 0;
  return e;
};
const press = (sim: GameSimulation, more: Partial<PlayerInputState>): PlayerInputState => ({ ...createEmptyInput(sim.player.selectedHotbarIndex), aimWorldX: sim.player.x + 5, aimWorldY: sim.player.y, ...more });

describe('전투 해금', () => {
  it('구르기 대기는 10부터 줄고 도시락과 곱해진다', () => {
    const wait = (level: number) => { const sim = world(level); sim.tick(0.01, press(sim, { dashPressed: true })); return sim.player.dashCooldownTimer; };
    expect(wait(10) / wait(9)).toBeCloseTo(COMBAT_FX.DASH);
    const sim = world(10), plain = sim.dashWait();
    sim.player.foodBuff = 'lunch';
    expect(sim.dashWait() / plain).toBeCloseTo(0.75);
  });

  it('내려찍기는 20부터 둘레를 모두 때리고 밀치며, 대기 시간이 있다', () => {
    const low = world(19), spared = foe(low, 1);
    low.tick(0.01, press(low, { skillPressed: 'slam' }));
    expect([spared.hp, low.player.slamCooldown]).toEqual([1000, 0]);
    const sim = world(20), swings: MeleeSwingEvent[] = [];
    sim.onMeleeSwing((e) => swings.push(e));
    const near = [foe(sim, 1.5), foe(sim, -1.5), foe(sim, 0, 2)], far = foe(sim, 5);
    sim.tick(0.01, press(sim, { skillPressed: 'slam' }));
    expect(near.every((e) => e.hp < 1000 && (e.shockSeconds ?? 0) > 1)).toBe(true);
    expect(far.hp).toBe(1000);
    expect(swings.map((s) => s.skill)).toEqual(['slam']);
    for (let i = 0; i < 20; i++) sim.tick(0.05, press(sim, {}));
    expect(near[0]!.x - sim.player.x).toBeGreaterThan(3);
    const hp = near.map((e) => e.hp);
    sim.tick(0.01, press(sim, { skillPressed: 'slam' }));
    expect(near.map((e) => e.hp)).toEqual(hp);
    for (let i = 0; i < 250; i++) sim.tick(0.05, press(sim, {}));
    expect(sim.player.slamCooldown).toBe(0);
  });

  it('근접 무기가 없거나 아직 못 쓰는 무기면 쓰지 않고 대기 시간도 돌지 않는다', () => {
    for (const item of [ItemId.None, ItemId.Bow, ItemId.StonePickaxe]) {
      const sim = world(30, item), toasts: string[] = [], e = foe(sim, 1), x = sim.player.x;
      sim.onToast((t) => { toasts.push(t); });
      sim.tick(0.01, press(sim, { skillPressed: 'slam' }));
      sim.tick(0.01, press(sim, { skillPressed: 'rush' }));
      expect([e.hp, sim.player.slamCooldown, sim.player.rushCooldown, sim.player.x]).toEqual([1000, 0, 0, x]);
      expect(toasts.filter((t) => t.includes('근접 무기'))).toHaveLength(2);
    }
    const junk = world(30);
    junk.tick(0.01, press(junk, { skillPressed: 'constructor' as never }));
    expect(junk.player.slamCooldown).toBe(0);
  });

  it('돌진 베기는 화면 속도와 상관없이 같은 거리를 가며 지나는 적을 한 번씩 벤다', () => {
    const run = (dt: number) => {
      const sim = world(30), from = sim.player.x, list = [foe(sim, 1.5), foe(sim, 3.5, 0.6), foe(sim, 2, 3.5), foe(sim, -2)];
      const once = weaponFor({ id: ItemId.WoodSpear, count: 1 })!.damage;
      sim.tick(dt, press(sim, { skillPressed: 'rush' }));
      for (let t = 0; t < 0.6; t += dt) sim.tick(dt, press(sim, {}));
      expect(list[0]!.hp).toBe(list[1]!.hp);
      expect(1000 - list[0]!.hp).toBeGreaterThan(once * SKILLS.rush.damage);
      expect(1000 - list[0]!.hp).toBeLessThan(once * SKILLS.rush.damage * 1.7);
      expect([list[2]!.hp, list[3]!.hp]).toEqual([1000, 1000]);
      expect([sim.player.rush, sim.player.rushTimer]).toEqual([null, 0]);
      return sim.player.x - from;
    };
    expect(run(0.016)).toBeCloseTo(SKILLS.rush.speed * SKILLS.rush.seconds, 1);
    expect(run(0.05)).toBeCloseTo(SKILLS.rush.speed * SKILLS.rush.seconds, 1);
  });

  it('돌진은 벽을 뚫지 못한다', () => {
    const sim = world(30), p = sim.player, wall = { x: Math.floor(p.x) + 2, y: Math.floor(p.y), layer: 0 };
    sim.world.setTile(wall, createTileWithObject(0, 0, TileObjectType.StoneWallBuilt));
    sim.tick(0.05, press(sim, { skillPressed: 'rush' }));
    for (let i = 0; i < 10; i++) sim.tick(0.05, press(sim, {}));
    expect(p.x).toBeLessThan(wall.x);
  });

  it('무기는 기술을 한 번 쓸 때 한 번만 닳는다', () => {
    const sim = world(30), p = sim.player;
    p.inventory.setSlot(p.selectedHotbarSlot, { id: ItemId.WoodSpear, count: 1, forge: { mats: [ItemId.Stone, ItemId.Wood, ItemId.Fiber], by: 'a', part: { prep: 0, level: 1, dur: 50, max: 50 } } });
    foe(sim, 1.5); foe(sim, 3.5);
    const dur = () => p.inventory.getSlot(p.selectedHotbarSlot).forge!.part!.dur;
    sim.tick(0.05, press(sim, { skillPressed: 'rush' }));
    for (let i = 0; i < 12; i++) sim.tick(0.05, press(sim, {}));
    expect(dur()).toBe(49);
    p.x -= 5;
    sim.tick(0.05, press(sim, { skillPressed: 'slam' }));
    expect(dur()).toBe(48);
  });

  it('협동 참가자는 먼저 뛰고, 서버는 위치가 늦게 와도 지나간 적을 벤다', () => {
    const host = world(30), a = host.player;
    host.players.set('b', new PlayerState('b', '친구', '#fff', false));
    const b = host.players.get('b')!;
    b.x = a.x; b.y = a.y; b.inventory.replaceAllSlots([]);
    b.inventory.setSlot(b.selectedHotbarSlot, { id: ItemId.WoodSpear, count: 1 });
    setLevel(host, 'combat', 30, '친구');
    const guest = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT, localPlayerId: 'b' });
    guest.world.applyModifiedTiles(host.world.getModifiedTiles());
    const pull = () => applyStatePacket(guest, JSON.parse(JSON.stringify(buildStatePacket(host, 1, 'b'))));
    pull();
    const idle = (): PlayerInputState => ({ ...createEmptyInput(b.selectedHotbarIndex), aimWorldX: a.x + 9, aimWorldY: a.y });
    const predictor = new MovementPredictor(), start = b.x, target = foe(host, 3);
    // 서버가 이 사람을 위치를 보내는 참가자로 알게 한다.
    host.tickMultiplayer(0.05, new Map([['b', { ...idle(), claimX: b.x, claimY: b.y }]]));
    b.rushCooldown = 0.2;
    // 0.2초 늦게 도착하는 회선.
    const wire: PlayerInputState[] = [];
    for (let i = 0; i < 24; i++) {
      const input = { ...idle(), ...(i === 0 ? { skillPressed: 'rush' as const } : {}) };
      predictor.predict(guest, input, 0.05);
      wire.push(JSON.parse(JSON.stringify(input)));
      host.tickMultiplayer(0.05, new Map([['b', i >= 4 ? wire[i - 4]! : idle()]]));
      predictor.reconcile(guest, pull);
    }
    expect(guest.player.x - start).toBeCloseTo(5.1, 1);
    expect(b.x).toBeCloseTo(guest.player.x, 3);
    expect(b.moveEpoch).toBe(guest.player.moveEpoch);
    expect(target.hp).toBeLessThan(1000);
    expect(guest.player.rushCooldown).toBeGreaterThan(10);
  });

  it('보내지 못한 기술 누름은 다음 입력에 남는다', () => {
    const merged = mergePlayerInput({ ...createEmptyInput(), skillPressed: 'slam' }, createEmptyInput());
    expect(merged.skillPressed).toBe('slam');
  });
});

describe('제작 해금', () => {
  const mats = [ItemId.Stone, ItemId.Wood, ItemId.Fiber];
  const bench = (level: number) => {
    const sim = world(1, ItemId.None);
    setLevel(sim, 'craft', level);
    sim['nearStations'] = () => new Set(['workshop'] as const);
    for (const id of [ItemId.Wood, ItemId.Stone, ItemId.Fiber, ItemId.CopperOre]) sim['addStock'](id, 100);
    return sim;
  };
  const made = (sim: GameSimulation) => sim.nights!.orders!.at(-1)!.forge!;

  it('20부터 만든 물건의 특성이 세지고, 섞인 화살은 겹치지 않는다', () => {
    const low = bench(19), high = bench(20);
    expect([low, high].map((s) => s.tryAssemble('spear', mats))).toEqual([true, true]);
    expect([made(low).keen, made(high).keen]).toEqual([undefined, true]);
    expect(traitPoints(made(high)).knock! / traitPoints(made(low)).knock!).toBeCloseTo(CRAFT_FX.KEEN);
    const plain = { mats, by: 'a' };
    expect(sameKind({ id: ItemId.Arrow, count: 1, forge: plain }, { id: ItemId.Arrow, count: 1, forge: { ...plain, keen: true } })).toBe(false);
    expect(sameKind({ id: ItemId.Arrow, count: 1, forge: { ...plain, keen: true } }, { id: ItemId.Arrow, count: 1, forge: { ...plain, keen: true } })).toBe(true);
  });

  it('30부터 특성 칸에 하나 더 넣고, 재료가 들며 취소하면 돌아온다', () => {
    const extra = { id: ItemId.CopperOre, lv: 1 }, low = bench(29);
    expect(low.tryAssemble('spear', mats, [], low.player.id, '', extra)).toBe(false);
    const sim = bench(30), has = () => [ItemId.Stone, ItemId.CopperOre].map((id) => sim.stock.get(id)), before = has();
    applyClientAction(sim, sim.player.id, { type: 'assemble', weapon: 'spear', mats, lvs: [1, 1, 1], extra });
    expect(made(sim).extra).toEqual(extra);
    expect(sim.stock.get(ItemId.CopperOre)).toBe(before[1]! - 8);
    expect(traitPoints(made(sim)).fire).toBeCloseTo(CRAFT_FX.KEEN);
    // 특성만 얹고 피해·레벨은 그대로다.
    const { extra: _, ...rest } = made(sim);
    expect(weaponFor({ id: ItemId.WoodSpear, count: 1, forge: made(sim) })!.damage).toBe(weaponFor({ id: ItemId.WoodSpear, count: 1, forge: rest })!.damage);
    const loaded = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));
    expect(loaded.nights!.orders!.at(-1)!.forge).toMatchObject({ extra, keen: true });
    expect(sim.cancelOrder('arm:spear')).toBe(true);
    expect(has()).toEqual(before);
  });

  it('같은 재료를 날과 특성 칸에 함께 넣으면 합쳐서 센다', () => {
    const sim = bench(30);
    sim.stock.set(ItemId.Stone, 12);
    expect(sim.tryAssemble('spear', mats, [], sim.player.id, '', { id: ItemId.Stone, lv: 1 })).toBe(false);
    expect(sim.stock.get(ItemId.Stone)).toBe(12);
  });

  it('듣지 않는 재료와 엉뚱한 값은 받지 않는다', () => {
    const sim = bench(30);
    for (const bad of [{ id: ItemId.Fiber, lv: 1 }, { id: 9999, lv: 1 }, { id: '__proto__', lv: 1 }, { id: undefined, lv: NaN }]) {
      expect(sim.tryAssemble('spear', mats, [], sim.player.id, '', bad as never), JSON.stringify(bad)).toBe(false);
    }
    expect(fitsExtra(findCrafted('armor')!, ItemId.Claw)).toBe(false);
    expect(fitsExtra(findCrafted('armor')!, ItemId.Hide)).toBe(true);
    expect(CRAFTED.filter((c) => fitsExtra(c, ItemId.Wood)).map((c) => c.id)).not.toContain('backpack');
    expect(fitsExtra(findCrafted('arrow')!, ItemId.CopperOre)).toBe(false);
  });
});
