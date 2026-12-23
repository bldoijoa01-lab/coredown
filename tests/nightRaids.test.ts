import { describe, expect, it } from 'vitest';
import {
  FIRST_DAY_DONE,
  BALANCE, BiomeType, CARD_IDS, GamePhase, GameSimulation, GroundType, ItemId, NEW_WORLD_LAYOUT, NIGHT, TileObjectType, applyClientAction, applyStatePacket, attackCount,
  buildStatePacket, createEmptyInput, createTileWithObject, deserializeSimulation, drawCards, nightStrength, noiseBonus, planAttacks, strengthCap, wildAttacks, prologueWaveFlag,
  serializeSimulation, tallyVotes, waveShare, type CardId,
} from '../src/core';

const base = (seed = 7) => {
  const sim = new GameSimulation(seed, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim.guideFlags.add(prologueWaveFlag(0));
  sim.guideFlags.add(prologueWaveFlag(1));
  sim.guideFlags.add(FIRST_DAY_DONE);
  return sim;
};
const run = (sim: GameSimulation, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += 0.1) { sim.tick(0.1, createEmptyInput()); each?.(); }
};
const raiders = (sim: GameSimulation) => sim.enemies.filter((e) => !e.isNestGuard && !e.nightRoamer);
const sweep = (sim: GameSimulation) => { sim.enemies.length = 0; };
/** 낮에 계획을 세우게 한 뒤 해질녘으로 보낸다. */
const toDusk = (sim: GameSimulation) => { sim.timeOfDay = 0.5; run(sim, 0.2); sim.timeOfDay = NIGHT.DUSK - 1 / 600; };
const pass = (sim: GameSimulation) => { toDusk(sim); run(sim, 245, () => sweep(sim)); };
const save = (sim: GameSimulation) => serializeSimulation(sim, { worldId: 'w', worldName: 'w', reason: 'manual' });
const withCards = (sim: GameSimulation, ...cards: CardId[]) => { sim.nights!.cards.push(...cards); return sim; };

describe('밤 계획', () => {
  it('teaches one type a night, then a boss, then two directions', () => {
    const sim = base();
    const plan = (night: number) => planAttacks(night, sim.nests, sim.coreCoord!, () => true, (i) => ((i * 37 + night * 11) % 100) / 100);
    expect([1, 2, 3, 4, 5].map((n) => plan(n).map((a) => a.raid))).toEqual([[null], ['rush'], ['tunnel'], ['blackout'], ['siege']]);
    for (let n = 6; n <= 20; n++) {
      const attacks = plan(n);
      expect(attacks).toHaveLength(2);
      expect(attacks[0]!.nestId).not.toBe(attacks[1]!.nestId);
      expect(attacks[0]!.raid).not.toBe(attacks[1]!.raid);
      expect(attacks[0]!.raid === 'siege').toBe(n % 5 === 0);
    }
    expect(planAttacks(6, [], sim.coreCoord!, () => true, () => 0)).toEqual([]);
  });

  it('noise only adds enemies and is gentle for three nights; solo faces fewer', () => {
    expect(noiseBonus(2, 1000)).toBe(NIGHT.NOISE_MAX_GENTLE);
    expect(noiseBonus(6, 1000)).toBe(NIGHT.NOISE_MAX);
    const attack = { nestId: 1, directionRad: 0, directionLabel: '동쪽', raid: 'rush' as const, firstTime: false, size: 10 };
    expect(attackCount(attack, 1, 0)).toBe(10);
    expect(attackCount(attack, 1, 0.5)).toBe(15);
    expect(attackCount(attack, 1.9, 0)).toBe(19);
    expect([0, 1, 2].map((k) => waveShare(10, 3, k))).toEqual([3, 3, 4]);
  });
});

describe('날짜에 따른 난이도와 대습격 기한', () => {
  it('keeps growing slowly past the tier cap', () => {
    expect([1, 6, 7, 8, 10, 24].map((n) => nightStrength(n, strengthCap(0)))).toEqual([1, 6, 6, 7, 8, 15]);
    expect(nightStrength(10, strengthCap(1))).toBe(10);
  });

  it('still sends a smaller raid from anywhere when no nest is left', () => {
    const sim = base();
    const wild = wildAttacks(8, sim.coreCoord!, () => true, () => 0.3, 7);
    expect(wild).toHaveLength(2);
    expect(wild.every((a) => a.nestId < 0)).toBe(true);
    sim.nests.length = 0;
    sim.timeOfDay = 0.5;
    run(sim, 1);
    expect(sim.nights!.attacks.length).toBeGreaterThan(0);
    pass(sim);
    expect(sim.nights!.night).toBe(2);
  });

  it('forces a great raid on the deadline night and counts 25 more after it', () => {
    const sim = base();
    sim.nights!.night = NIGHT.GREAT_DEADLINE - 1;
    sim.timeOfDay = 0.5;
    run(sim, 1);
    expect(sim.nights!.great).toBeFalsy();
    pass(sim);
    sim.timeOfDay = 0.5;
    run(sim, 1);
    expect(sim.nights!.night).toBe(NIGHT.GREAT_DEADLINE);
    expect(sim.nights!.forced).toBe(true);
    expect(sim.nights!.attacks).toHaveLength(3);
    pass(sim);
    expect(sim.nights!.great).toBeFalsy();
    expect(sim.nights!.greatDue).toBe(NIGHT.GREAT_DEADLINE * 2);
  });

  it('gives an old world past the deadline a few nights of warning', () => {
    const sim = base();
    sim.nights!.night = 40;
    sim.timeOfDay = 0.5;
    run(sim, 1);
    expect(sim.nights!.great).toBeFalsy();
    expect(sim.nights!.greatDue).toBe(40 + NIGHT.GREAT_GRACE);
  });
});

describe('밤마다 오는 습격', () => {
  it('announces by day, comes in waves at night and offers a card at dawn', () => {
    const sim = base();
    sim.timeOfDay = 0.5;
    run(sim, 1);
    expect(sim.nights!.attacks).toHaveLength(1);
    expect(sim.threat.isWarningActive).toBe(false);
    sim.timeOfDay = 0.75;
    run(sim, 1);
    expect(sim.threat.isWarningActive).toBe(true);
    run(sim, 29);
    expect(raiders(sim)).toHaveLength(0);
    run(sim, 12);
    expect(raiders(sim)).toHaveLength(2);
    sweep(sim);
    run(sim, 1);
    expect(sim.stats.wavesCleared).toBe(0);
    run(sim, 98);
    expect(raiders(sim)).toHaveLength(2);
    sweep(sim);
    run(sim, 1);
    expect(sim.stats.wavesCleared).toBe(1);
    expect(sim.nights!.dawn).toBeNull();
    run(sim, 130, () => sweep(sim));
    expect(sim.nights!.night).toBe(2);
    expect(sim.nights!.dawn).toMatchObject({ night: 1, clean: true });
    expect(sim.nights!.dawn!.options).toHaveLength(4);
    sim.voteCard(0);
    expect(sim.nights!.cards).toHaveLength(1);
    expect(sim.nights!.dawn).toBeNull();
  });

  it('walks around trees and rocks all the way to the base', () => {
    for (const seed of [7, 42, 99]) {
      const sim = base(seed);
      toDusk(sim);
      let near = Infinity;
      run(sim, 45, () => { for (const e of raiders(sim)) near = Math.min(near, Math.hypot(e.x - sim.coreCoord!.x, e.y - sim.coreCoord!.y)); });
      expect(near).toBeLessThan(6);
      expect(sim.coreState!.hp).toBeGreaterThan(0);
    }
  });

  it('sends nothing right after the base starts', () => {
    const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
    sim['activateShipBase'](sim.player);
    run(sim, 100);
    expect(raiders(sim)).toHaveLength(0);
  });

  it('still raids the first night when the base is powered on late', () => {
    for (const at of [20, 120, 200, 260]) {
      const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
      const alive = () => { sim.player.hp = sim.player.maxHp; if (sim.coreState) sim.coreState.hp = sim.coreState.maxHp; };
      run(sim, at);
      sim['activateShipBase'](sim.player);
      sim.guideFlags.add(FIRST_DAY_DONE);
      let raided = -1;
      run(sim, 560 - at, () => { alive(); if (sim.nights!.sent && raided < 0) raided = sim.timeOfDay; });
      expect(raided, `${at}s`).not.toBe(-1);
      run(sim, 130, alive);
      expect(sim.nights!.night, `${at}s`).toBe(2);
    }
  });

  it('drops an attack when its nest dies and stays quiet with no nests', () => {
    const sim = base();
    sim.timeOfDay = 0.5;
    run(sim, 0.2);
    const nest = sim.nests.find((n) => n.id === sim.nights!.attacks[0]!.nestId)!;
    sim.damageNest(nest, 1e9);
    run(sim, 0.2);
    expect(sim.nights!.attacks).toHaveLength(0);
    toDusk(sim);
    run(sim, 245, () => expect(raiders(sim)).toHaveLength(0));
    expect(sim.nights!.dawn).not.toBeNull();
    sim.nests.length = 0;
    // 이미 예고된 밤까지는 보상이 있고, 그다음부터는 조용하다.
    for (let i = 0; i < 2; i++) { sim.voteCard(0); toDusk(sim); run(sim, 245); }
    expect(sim.nights!.dawn).toBeNull();
  });

  it('offers three cards after base damage and sends a leftover boss away after sunrise', () => {
    const sim = base();
    sim.nights!.night = 5;
    toDusk(sim);
    run(sim, 152, () => { sim.coreState!.hp = sim.coreState!.maxHp; sim.player.hp = sim.player.maxHp; });
    expect(sim.enemies.filter((e) => e.leader)).toHaveLength(1);
    const boss = sim.enemies.find((e) => e.leader)!;
    sim['enemyAttackStructure'](sim.coreCoord!, 1, boss);
    run(sim, 90, () => { sim.player.hp = sim.player.maxHp; for (const e of raiders(sim)) { e.x = sim.coreCoord!.x + 40; e.y = sim.coreCoord!.y; } });
    expect(sim.nights!.started).toBe(true);
    run(sim, 60, () => { sim.player.hp = sim.player.maxHp; for (const e of raiders(sim)) { e.x = sim.coreCoord!.x + 40; e.y = sim.coreCoord!.y; } });
    expect(raiders(sim)).toHaveLength(0);
    expect(sim.nights!.dawn!.options).toHaveLength(3);
  });

  it('repeats the night without a card after the core falls', () => {
    const sim = base();
    toDusk(sim);
    run(sim, 20);
    sim['enemyAttackStructure'](sim.coreCoord!, 1e9);
    run(sim, 1);
    expect(sim.phase).not.toBe(GamePhase.GameOver);
    expect(sim.coreState!.hp).toBe(sim.coreState!.maxHp);
    expect(raiders(sim)).toHaveLength(0);
    expect(sim.nights).toMatchObject({ night: 1, dawn: null, started: false });
  });

  it('starts old saves on night 1 and resends the wave being fought', () => {
    const sim = base();
    toDusk(sim);
    run(sim, 12);
    const { nights, ...old } = save(sim);
    expect(nights!.remaining).toBeGreaterThan(0);
    expect(deserializeSimulation(old as ReturnType<typeof save>).nights).toMatchObject({ night: 1, cards: [] });
    // 함선이 없던 예전 배치의 월드도 밤마다 습격이 온다.
    const legacy = new GameSimulation(7);
    legacy.world.setTile({ x: 1, y: 0, layer: 0 }, createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None));
    legacy.player.inventory.setSlot(0, { id: ItemId.CoreKit, count: 1 });
    legacy.tick(0, { ...createEmptyInput(), aimWorldX: 1.5, aimWorldY: 0.5, primaryPressed: true });
    expect(legacy.coreCoord).not.toBeNull();
    const { nights: none, ...legacySave } = save(legacy);
    expect(none).toBeNull();
    const resumed = deserializeSimulation(JSON.parse(JSON.stringify(legacySave)));
    expect(resumed.coreCoord).not.toBeNull();
    toDusk(resumed);
    let most = 0;
    run(resumed, 30, () => { most = Math.max(most, raiders(resumed).length); });
    expect(most).toBeGreaterThan(0);
    const loaded = deserializeSimulation(JSON.parse(JSON.stringify(save(sim))));
    expect(raiders(loaded)).toHaveLength(0);
    run(loaded, 11);
    expect(raiders(loaded).length).toBeGreaterThan(0);
    expect(new GameSimulation(7).nights).toBeNull();
  });
});

describe('새벽 보상 카드', () => {
  it('never offers owned cards and picks by votes, captain breaking ties', () => {
    const owned = CARD_IDS.slice(0, 7);
    const drawn = drawCards(owned, 4, () => 0.5);
    expect(drawn).toHaveLength(4);
    expect(drawn.some((id) => owned.includes(id))).toBe(false);
    expect(tallyVotes({}, 'a')).toBeNull();
    expect(tallyVotes({ a: 2, b: 0 }, 'a')).toBe(2);
    expect(tallyVotes({ a: 2, b: 0 }, 'b')).toBe(0);
    expect(tallyVotes({ a: 2, b: 0, c: 0 }, 'a')).toBe(0);
  });

  it('waits for the team, allows one reroll and ignores bad votes', () => {
    const sim = base();
    sim.addOrReconnectPlayer('p2', '둘째');
    pass(sim);
    const first = [...sim.nights!.dawn!.options];
    applyClientAction(sim, 'p2', { type: 'vote_card', index: 99 });
    applyClientAction(sim, 'p2', { type: 'vote_card', index: 1 });
    applyClientAction(sim, 'p2', { type: 'reroll_cards' });
    expect(sim.nights!.dawn!.options.some((c) => !first.includes(c))).toBe(true);
    expect(sim.nights!.dawn!.votes).toEqual({});
    const second = [...sim.nights!.dawn!.options];
    sim.rerollCards();
    expect(sim.nights!.dawn!.options).toEqual(second);
    applyClientAction(sim, 'p2', { type: 'vote_card', index: 1 });
    const mirror = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
    applyStatePacket(mirror, JSON.parse(JSON.stringify(buildStatePacket(sim, 1, 'p2'))));
    expect(mirror.nights!.dawn!.votes).toEqual({ p2: 1 });
    expect(mirror.captain).toBe(sim.captain);
    run(sim, NIGHT.VOTE_SECONDS + 1);
    expect(sim.nights!.cards).toEqual([second[1]]);
  });

  it('settles before the next night even if nobody picks', () => {
    const sim = base();
    pass(sim);
    sim.timeOfDay = NIGHT.PICK_UNTIL;
    run(sim, 0.2);
    expect(sim.nights!.cards).toHaveLength(1);
  });
});

describe('카드 효과', () => {
  const wall = (sim: GameSimulation, dx = 8) => {
    const at = { x: sim.coreCoord!.x + dx, y: sim.coreCoord!.y + 6, layer: 0 };
    sim.world.setTile(at, createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.WoodWall));
    return at;
  };
  it('관통탄 hits three in a line, 명사수 hurts the leader more', () => {
    const shoot = (sim: GameSimulation) => {
      const { x, y } = sim.coreCoord!;
      const row = [0, 1.2, 2.4, 3.6].map((d) => sim.spawnEnemy('charger', x + 4 + d, y + 6.5));
      row.forEach((e) => { e.hp = e.maxHp = 500; e.shockSeconds = 9; e.shockStun = true; });
      row[0]!.leader = true;
      sim['spawnProjectile']('player', x + 2, y + 6.5, 0, 0, 20, 10, 0, 12, '#fff', undefined, undefined, true, 'bolt_rifle');
      for (let i = 0; i < 60; i++) sim['tickProjectiles'](0.02);
      return row.map((e) => 500 - e.hp);
    };
    const clear = (sim: GameSimulation) => { for (let i = 0; i < 12; i++) sim.world.setTile({ x: sim.coreCoord!.x + i, y: sim.coreCoord!.y + 6, layer: 0 }, createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None)); return sim; };
    expect(shoot(clear(base()))).toEqual([10, 0, 0, 0]);
    expect(shoot(clear(withCards(base(), 'pierce', 'marksman')))).toEqual([25, 10, 10, 0]);
  });
  it('망루·과충전·쌍열 포신 change turrets', () => {
    const sim = base();
    const at = { x: sim.coreCoord!.x + 2, y: sim.coreCoord!.y + 3, layer: 0 };
    sim.turrets.set(`${at.x},${at.y},0`, { coord: at, ammo: 20, maxAmmo: 50, fireTimer: 0, aimAngleRad: 0, targetEnemyId: null });
    sim['addPowerNodeFor'](at, 'consumer', sim.turretWatts);
    sim.nights!.dawn = { night: 1, options: ['overcharge'], votes: {}, rerolled: false, clean: false, kills: 0, lost: 0, voteTimer: null };
    sim.voteCard(0);
    expect(sim.power.nodes.get(`${at.x},${at.y},0`)!.demandWatts).toBe(BALANCE.POWER_TURRET_WATTS * 1.5);
    withCards(sim, 'tower');
    expect(sim.turretRange).toBeCloseTo(BALANCE.TURRET_RANGE * 1.25);
  });
  it('가시 벽 hurts attackers and 자가 수리 restores walls', () => {
    const sim = withCards(base(), 'thorns', 'mend');
    const broken = wall(sim), hurt = wall(sim, 9);
    toDusk(sim);
    run(sim, 2);
    const e = sim.spawnEnemy('charger', broken.x, broken.y + 1.5);
    const hp = e.hp;
    sim['enemyAttackStructure'](hurt, 5, e);
    expect(e.hp).toBe(hp - 12);
    sim['enemyAttackStructure'](broken, 1e9);
    expect(sim.world.getTile(broken).object).toBe(TileObjectType.None);
    run(sim, 245, () => sweep(sim));
    expect(sim.world.getTile(broken).object).toBe(TileObjectType.WoodWall);
    const tile = sim.world.getTile(hurt);
    expect(tile.objectHp).toBe(tile.objectMaxHp);
    expect(sim.nights!.dawn).toMatchObject({ clean: false, lost: 1 });
  });
  it('지뢰 공장 gives mines now and each dawn; 전투 수리공 doubles repairs', () => {
    const sim = withCards(base(), 'mechanic');
    sim.nights!.dawn = { night: 1, options: ['mines'], votes: {}, rerolled: false, clean: false, kills: 0, lost: 0, voteTimer: null };
    sim.voteCard(0);
    expect(sim.player.inventory.countOf(ItemId.ShockMine)).toBe(2);
    pass(sim);
    expect(sim.player.inventory.countOf(ItemId.ShockMine)).toBe(4);
  });
});
