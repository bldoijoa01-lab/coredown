import './classicRules';
import { describe, expect, it } from 'vitest';
import {
  BALANCE, BiomeType, CARDS, CARD_FX, CARD_IDS, GameSimulation, GroundType, ItemId, LASTING_CARDS, NEW_WORLD_LAYOUT, NIGHT, TileObjectType, applyStatePacket,
  buildStatePacket, createEmptyInput, createTileWithObject, deserializeSimulation, drawCards, prologueWaveFlag, serializeSimulation, tileKey, type CardId,
} from '../src/core';

const base = (...cards: CardId[]) => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  for (const i of [0, 1]) sim.guideFlags.add(prologueWaveFlag(i));
  sim.nights!.cards.push(...cards);
  sim.timeOfDay = 0.5;
  return sim;
};
const run = (sim: GameSimulation, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += 0.1) { sim.tick(0.1, createEmptyInput()); each?.(); }
};
const at = (sim: GameSimulation, dx: number, dy = 6) => ({ x: sim.coreCoord!.x + dx, y: sim.coreCoord!.y + dy, layer: 0 });
const put = (sim: GameSimulation, dx: number, object: TileObjectType, dy = 6) => {
  const c = at(sim, dx, dy);
  sim.world.setTile(c, createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, object));
  return c;
};
const foe = (sim: GameSimulation, dx = 8, hp = 1000, dy = 6) => {
  for (let x = dx - 2; x <= dx + 2; x++) for (let y = dy - 1; y <= dy + 6; y++) if (![TileObjectType.WoodWall, TileObjectType.Turret, TileObjectType.DecoyBeacon].includes(sim.world.getTile(at(sim, x, y)).object)) put(sim, x, TileObjectType.None, y);
  const e = sim.spawnEnemy('charger', sim.coreCoord!.x + dx + 0.5, sim.coreCoord!.y + dy + 0.5);
  e.hp = e.maxHp = hp;
  return e;
};
const hit = (sim: GameSimulation, e: ReturnType<typeof foe>, damage: number) => sim['damageEnemy'](e, damage, 0, 0);
const turret = (sim: GameSimulation, dx: number, dy = 6) => {
  const coord = put(sim, dx, TileObjectType.Turret, dy);
  const t = { coord, ammo: 20, maxAmmo: 20, fireTimer: 0, aimAngleRad: 0, targetEnemyId: null };
  sim.turrets.set(tileKey(coord), t);
  return t;
};
const pass = (sim: GameSimulation) => {
  sim.timeOfDay = 0.5; run(sim, 0.2);
  sim.timeOfDay = NIGHT.DUSK - 1 / 600;
  for (let i = 0; i < 4000 && !(sim.timeOfDay > 0.2 && sim.timeOfDay < 0.3 && !sim.nights!.started); i++) { sim.tick(0.1, createEmptyInput()); sim.enemies.length = 0; }
};
const pickCard = (sim: GameSimulation, id: CardId) => { sim.nights!.dawn!.options[0] = id; sim.voteCard(0); };

describe('카드 뽑기', () => {
  it('has 40 cards and favours rarer ones later', () => {
    expect(CARD_IDS).toHaveLength(40);
    const legends = (night: number) => {
      let n = 0;
      for (let s = 0; s < 400; s++) n += drawCards([], 3, (i) => { const v = Math.sin((i + 1) * 91.7 + s * 47.3) * 43758.5; return v - Math.floor(v); }, [], night).filter((c) => CARDS[c].rarity === 'legend').length;
      return n;
    };
    expect(legends(1)).toBeGreaterThan(0);
    expect(legends(15)).toBeGreaterThan(legends(1) * 2);
  });
  it('skips team cards alone, 올인 with no legend left, and stops when all lasting cards are owned', () => {
    const all = drawCards([], 40, () => 0.5, [], 5, true);
    expect(all.some((c) => CARDS[c].coop)).toBe(false);
    expect(drawCards(CARD_IDS.filter((c) => CARDS[c].rarity === 'legend'), 40, () => 0.5)).not.toContain('allin');
    expect(drawCards(LASTING_CARDS, 4, () => 0.5)).toEqual([]);
  });
});

describe('화력 카드', () => {
  it('첫 발·처형·검은 결정·최후의 저항·지휘관 change damage', () => {
    const lost = (cards: CardId[], prep: (sim: GameSimulation, e: ReturnType<typeof foe>) => void = () => {}) => {
      const sim = base(...cards), e = foe(sim);
      prep(sim, e);
      const before = e.hp;
      hit(sim, e, 100);
      return before - e.hp;
    };
    expect(lost([])).toBe(100);
    expect(lost(['firstshot'])).toBe(200);
    expect(lost(['firstshot'], (_, e) => { e.hp -= 1; })).toBe(100);
    expect(lost(['black'])).toBe(140);
    expect(lost(['laststand'])).toBe(100);
    expect(lost(['laststand'], (sim) => { sim.coreState!.hp = 10; })).toBe(150);
    expect(lost(['commander'], (sim, e) => sim.emitPing(e.x + 1, e.y))).toBe(130);
    const sim = base('execute'), e = foe(sim, 8, 100);
    hit(sim, e, 86);
    expect(sim.enemies).not.toContain(e);
    const boss = foe(sim, 8, 100); boss.leader = true;
    hit(sim, boss, 86);
    expect(sim.enemies).toContain(boss);
  });

  it('화염탄 burns for 12, 냉기탄 slows, 연쇄 번개 jumps to neighbours', () => {
    const sim = base('fire', 'frost', 'chain');
    const [a, b, far] = [foe(sim, 8), foe(sim, 10), foe(sim, 20)];
    for (const e of [a, b, far]) { e.shockSeconds = 99; e.shockStun = true; }
    sim['spawnProjectile']('turret', a.x - 1, a.y, 0, 0, 6, 20, 0, 3, '#fff');
    run(sim, 0.4);
    expect(a.chillSeconds).toBeGreaterThan(0);
    expect(b.hp).toBe(990);
    expect(far.hp).toBe(1000);
    run(sim, 4);
    expect(a.hp).toBe(1000 - 20 - 12);
    const walk = (...cards: CardId[]) => { const s = base(...cards), e = foe(s, 14); e.chillSeconds = cards.length ? 9 : 0; const x = e.x; run(s, 1); return x - e.x; };
    expect(walk('frost')).toBeLessThan(walk() * 0.8);
  });

  it('탄약 재활용 saves some ammo, 유리 요새 fires further and faster', () => {
    const shots = (...cards: CardId[]) => {
      const sim = base(...cards), t = turret(sim, 6);
      sim['addPowerNodeFor'](t.coord, 'consumer', 0);
      sim.power.autoLink(tileKey(t.coord));
      const e = foe(sim, 9); e.shockSeconds = 99; e.shockStun = true; e.hp = e.maxHp = 1e6;
      let fired = 0;
      sim.onShot(() => { fired++; });
      t.ammo = t.maxAmmo = 500;
      run(sim, 40);
      return { fired, used: 500 - t.ammo };
    };
    const plain = shots(), saved = shots('recycle'), glass = shots('glass');
    expect(plain.used).toBe(plain.fired);
    expect(saved.used / saved.fired).toBeGreaterThan(0.5);
    expect(saved.used / saved.fired).toBeLessThan(0.85);
    expect(glass.fired).toBeGreaterThan(plain.fired * 1.15);
    expect(base('glass').turretRange).toBeCloseTo(BALANCE.TURRET_RANGE * 1.2);
  });

  it('폭발 최후 blows up around a turret the enemy broke, 외다리 방어 favours the busiest side', () => {
    const sim = base('lastblast');
    const t = turret(sim, 8), e = foe(sim, 9);
    sim['enemyAttackStructure'](t.coord, 1e5, e);
    expect(e.hp).toBe(940);
    const one = base();
    const east = [turret(one, 8, 0), turret(one, 9, 0)], west = turret(one, -8, 0), south = turret(one, 0, 9);
    one['gainCard']('oneleg');
    expect(one.nights!.stance).toBe(0);
    expect([east[0]!, west, south].map((x) => one['turretDamage'](x.coord))).toEqual([18 * 1.6, 18 * 0.8, 18]);
  });
});

describe('기지 카드', () => {
  it('이중 벽 holds once a night, 전류 벽 slows, 유리 요새 weakens', () => {
    const sim = base('double'), c = put(sim, 8, TileObjectType.WoodWall), e = foe(sim, 9);
    const max = sim.world.getTile(c).objectMaxHp;
    sim['enemyAttackStructure'](c, 1e4, e);
    expect(sim.world.getTile(c).objectHp).toBe(Math.ceil(max / 2));
    sim['enemyAttackStructure'](c, 1e4, e);
    expect(sim.world.getTile(c).object).toBe(TileObjectType.None);
    const s2 = base('shockwall', 'glass'), c2 = put(s2, 8, TileObjectType.WoodWall), e2 = foe(s2, 9);
    s2['enemyAttackStructure'](c2, 10, e2);
    expect(s2.world.getTile(c2).objectHp).toBe(max - 15);
    expect(e2.hp).toBe(992);
    expect(e2.shockSeconds).toBe(1);
  });

  it('자동문 lets the team through walls but not enemies', () => {
    const cross = (...cards: CardId[]) => {
      const sim = base(...cards), p = sim.player;
      for (let dx = 4; dx <= 12; dx++) for (let dy = 5; dy <= 7; dy++) put(sim, dx, dx === 8 ? TileObjectType.StoneWallBuilt : TileObjectType.None, dy);
      p.x = sim.coreCoord!.x + 6.5; p.y = sim.coreCoord!.y + 6.5;
      for (let i = 0; i < 15; i++) sim.tick(0.05, { ...createEmptyInput(), moveX: 1 });
      return p.x - sim.coreCoord!.x;
    };
    expect(cross()).toBeLessThan(8);
    expect(cross('door')).toBeGreaterThan(9);
  });

  it('함정 재장전 blasts twice, 끈끈이 바닥 slows beside a mine', () => {
    const blasts = (...cards: CardId[]) => {
      const sim = base(...cards), e = foe(sim, 8);
      e.shockSeconds = 99; e.shockStun = true;
      sim.mines.push({ id: 1, x: e.x, y: e.y, layer: 0, armTimer: 0, armed: true, triggerRadius: 1, blastRadius: 2, damage: 50, knockback: 0 });
      run(sim, 4);
      return (1000 - e.hp) / 50;
    };
    expect(blasts()).toBe(1);
    expect(blasts('rearm')).toBe(2);
    const walk = (...cards: CardId[]) => {
      const sim = base(...cards), e = foe(sim, 14);
      sim.mines.push({ id: 1, x: e.x, y: e.y + 1, layer: 0, armTimer: 99, armed: false, triggerRadius: 1, blastRadius: 2, damage: 0, knockback: 0 });
      const x = e.x; run(sim, 0.5); return x - e.x;
    };
    expect(walk('sticky')).toBeLessThan(walk() * 0.75);
  });

  it('비상 발전 tops up a short grid at night for 90 seconds', () => {
    const power = (...cards: CardId[]) => {
      const sim = base(...cards);
      for (const dx of [6, 7, 8, 9]) { const t = turret(sim, dx); sim['addPowerNodeFor'](t.coord, 'consumer', 20); sim.power.autoLink(tileKey(t.coord)); }
      const key = tileKey(at(sim, 6));
      sim.timeOfDay = 0.85;
      const seen: number[] = [];
      for (const s of [5, 100]) { run(sim, s, () => { sim.enemies.length = 0; }); seen.push(sim.power.satisfactionOf(key)); }
      return seen;
    };
    expect(power()[0]).toBeCloseTo(0.5);
    expect(power('backup')[0]).toBe(1);
    expect(power('backup')[1]).toBeCloseTo(0.5);
  });

  it('미끼 인형 draws chargers without power', () => {
    const sim = base('decoy'), c = put(sim, 14, TileObjectType.DecoyBeacon, 14), e = foe(sim, 18, 1000, 14);
    sim.decoyBeacons.set(tileKey(c), c);
    sim.player.x = sim.coreCoord!.x - 10;
    const start = sim.world.getTile(c).objectHp;
    run(sim, 6);
    expect(Math.hypot(e.x - c.x - 0.5, e.y - c.y - 0.5)).toBeLessThan(2);
    expect(sim.world.getTile(c).objectHp).toBeLessThan(start);
  });
});

describe('개척자 카드', () => {
  it('불사조 saves each player once a day', () => {
    const sim = base('phoenix'), p = sim.player;
    sim.damagePlayer(999); expect(p.hp).toBe(Math.round(p.maxHp * CARD_FX.PHOENIX_HP));
    p.invulnTimer = 0; sim.damagePlayer(999); expect(p.lifeState).toBe('downed');
  });

  it('전우애 needs a teammate nearby, 빠른 구조 takes a second', () => {
    const sim = base('comrade', 'rescue');
    const p2 = sim.addOrReconnectPlayer('p2', '둘')!;
    p2.x = sim.player.x + 1; p2.y = sim.player.y;
    sim.damagePlayer(20); expect(sim.player.maxHp - sim.player.hp).toBe(15);
    expect(sim.reviveSeconds).toBe(1);
    sim.player.invulnTimer = 0; p2.x += 20;
    sim.damagePlayer(20); expect(sim.player.maxHp - sim.player.hp).toBe(35);
  });

  it('야식 stops hunger at night only, 폭탄 배낭 hurts only enemies', () => {
    const hunger = (time: number, ...cards: CardId[]) => { const sim = base(...cards); sim.timeOfDay = time; run(sim, 20, () => { sim.enemies.length = 0; }); return 60 - sim.player.satiety; };
    expect(hunger(0.85)).toBeGreaterThan(0.5);
    expect(hunger(0.85, 'snack')).toBe(0);
    expect(hunger(0.5, 'snack')).toBeGreaterThan(0.5);
    const sim = base('bombbag'), p = sim.player;
    const e = sim.spawnEnemy('charger', p.x + 1.4, p.y); e.hp = e.maxHp = 1000; e.shockSeconds = 9; e.shockStun = true;
    sim.tick(0.05, { ...createEmptyInput(), dashPressed: true, moveY: 1 });
    expect(sim.grenades).toHaveLength(1);
    run(sim, 1);
    expect(e.hp).toBe(965);
    expect(p.hp).toBe(p.maxHp);
  });

  it('새벽마다 화염병과 미끼를 주고 화염병은 태운다', () => {
    const sim = base();
    pass(sim);
    pickCard(sim, 'molotov');
    expect(sim.player.inventory.countOf(ItemId.Molotov)).toBe(2);
    pass(sim);
    expect(sim.player.inventory.countOf(ItemId.Molotov)).toBe(4);
    const e = foe(sim, 8); e.shockSeconds = 99; e.shockStun = true;
    sim.timeOfDay = 0.5;
    const p = sim.player; p.x = e.x - 3; p.y = e.y;
    const slot = p.inventory.getSlotsSnapshot().findIndex((s) => s.id === ItemId.Molotov);
    p.inventory.setSlot(0, { id: ItemId.Molotov, count: 1 }); expect(slot).toBeGreaterThanOrEqual(0);
    p.selectedHotbarIndex = 0;
    sim.tick(0.05, { ...createEmptyInput(), selectedHotbarSlot: 0, primaryPressed: true, primaryHeld: true, aimWorldX: e.x, aimWorldY: e.y });
    run(sim, 9);
    expect(1000 - e.hp).toBe(10 + 24);
  });
});

describe('도박 카드', () => {
  it('피의 신호 gives two picks after one bigger night', () => {
    const sim = base();
    pass(sim);
    pickCard(sim, 'blood');
    expect(sim.nights!.dawn).toBeNull();
    const plain = base(); pass(plain); pickCard(plain, 'tower');
    for (const s of [sim, plain]) { s.timeOfDay = 0.5; run(s, 0.2); }
    expect(sim.nightEnemyTotal).toBeGreaterThan(plain.nightEnemyTotal);
    pass(sim);
    expect(sim.nights!.cards).not.toContain('blood');
    expect(sim.nights!.dawn!.picks).toBe(2);
    pickCard(sim, 'tower');
    expect(sim.nights!.dawn!.options).not.toContain('tower');
    pickCard(sim, 'twin');
    expect(sim.nights!.dawn).toBeNull();
    expect(sim.nights!.cards).toEqual(['tower', 'twin']);
  });

  it('침묵 thins one night and skips its reward', () => {
    const sim = base();
    pass(sim); pickCard(sim, 'silence'); pass(sim);
    expect(sim.nights!.dawn).toBeNull();
    expect(sim.nights!.cards).toEqual([]);
    pass(sim);
    expect(sim.nights!.dawn).not.toBeNull();
  });

  it('올인 grants a legend and halves the core, 여섯 번째 그릇 always does something', () => {
    const sim = base();
    pass(sim);
    const hp = sim.coreState!.hp;
    pickCard(sim, 'allin');
    expect(sim.nights!.cards).toHaveLength(1);
    expect(CARDS[sim.nights!.cards[0]!].rarity).toBe('legend');
    expect(sim.coreState!.hp).toBe(Math.ceil(hp / 2));
    const seen = new Set<number>();
    for (let night = 1; night <= 30; night++) {
      const bowl = base();
      expect(bowl['playInstantCard']('bowl', night)).not.toBe('');
      if (!bowl.nights!.cards.length) expect(bowl.player.satiety).toBe(0);
      seen.add(bowl.nights!.cards.length);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });

  it('광부의 욕심 doubles ore and lengthens the night; 검은 결정 adds a leader every night', () => {
    const length = (...cards: CardId[]) => { const sim = base(...cards); sim.timeOfDay = 0.8; let t = 0; while (sim.isNight()) { sim.tick(0.1, createEmptyInput()); sim.enemies.length = 0; t += 0.1; } return t; };
    expect(length('greed') - length()).toBeCloseTo(80, -1);
    const ore = (...cards: CardId[]) => { const sim = base(...cards), c = put(sim, 8, TileObjectType.CopperOreWall); sim['destroyTileObject'](c, sim.player); return sim.player.inventory.countOf(ItemId.CopperOre); };
    expect(ore('greed')).toBe(ore() * 2);
    const sim = base('black');
    run(sim, 0.2); sim.timeOfDay = NIGHT.DUSK - 1 / 600;
    let leaders = 0;
    run(sim, 200, () => { leaders += sim.enemies.filter((e) => e.leader).length; sim.enemies.length = 0; });
    expect(leaders).toBe(1);
  });

  it('꺼진 불 halves how far enemies notice people', () => {
    const chase = (...cards: CardId[]) => {
      const sim = base(...cards), e = foe(sim, 14);
      sim.player.x = e.x; sim.player.y = e.y + 5;
      const y = e.y; run(sim, 0.6); return e.y - y;
    };
    expect(chase()).toBeGreaterThan(0.3);
    expect(chase('dim')).toBeLessThan(0.3);
  });
});

it('모든 카드를 가진 채 밤을 보내도 멈추지 않고, 저장과 협동 화면에 그대로 전해진다', () => {
  const sim = base(...LASTING_CARDS);
  sim.nights!.night = 7;
  run(sim, 0.2); sim.timeOfDay = NIGHT.DUSK - 1 / 600;
  for (const dx of [6, 7, 8]) put(sim, dx, TileObjectType.WoodWall);
  for (const dx of [5, -6]) { const t = turret(sim, dx); sim['addPowerNodeFor'](t.coord, 'consumer', 20); sim.power.autoLink(tileKey(t.coord)); }
  run(sim, 120);
  Object.assign(sim.nights!, { stance: 1, braced: ['1,2,0'], phoenix: ['a'], lastPick: { id: 'bowl', note: '배탈' } });
  const mirror = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  applyStatePacket(mirror, JSON.parse(JSON.stringify(buildStatePacket(sim, 1, 'p2'))));
  const loaded = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'w', reason: 'manual' }))));
  for (const other of [mirror, loaded]) expect(other.nights).toMatchObject({ cards: LASTING_CARDS, stance: 1, braced: ['1,2,0'], phoenix: ['a'], lastPick: { id: 'bowl' } });
});
