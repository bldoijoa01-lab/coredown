import { type Outpost } from '../outposts';
import { SIEGE_LEADER, raidEnemy, type RaidTypeId } from '../namedRaids';
import { BALANCE } from '../../config/balance';
import { type TileCoord } from '../../world/coords';
import { ANIMALS, isAnimal } from '../wildlife';
import { bossReturns, type BossKind } from '../bosses';
import type { EnemyEntity, EnemyKind, NestEntity } from '../entities';
import { NEST_ARCHETYPES, type NestModifierId } from '../nestCatalog';
import { GamePhase, isPlayerBuiltStructure, RAID_FIELD_RADIUS, RAID_SPAWN_MAX } from './shared';
import { SimPower } from './power';

/** 적을 내보내기: 습격이 걸어올 길과 자리. */
export abstract class SimSpawning extends SimPower {
  // 뒤 묶음이 채우는 것
  protected abstract crownBoss(e: EnemyEntity, boss: BossKind, returns?: boolean, name?: string): void;
  public abstract get outposts(): readonly Outpost[];
  protected abstract overlapsSolid(centerX: number, centerY: number, radius: number, layer: number, throughWalls?: boolean, friendly?: boolean): boolean;

  public spawnEnemy(
    kind: EnemyKind,
    x: number,
    y: number,
    layer = 0,
    opts?: {
      modifiers?: readonly NestModifierId[];
      homeNestId?: number | null;
      isNestGuard?: boolean;
    },
  ): EnemyEntity {
    const hpMult = this.threat.getEnemyHpMultiplier();
    const dmgMult = this.threat.getEnemyDamageMultiplier();
    const mods = opts?.modifiers ? [...opts.modifiers] : [];
    const swarmHpMult = mods.includes('swarm') ? BALANCE.NEST_MOD_SWARM_HP_MULT : 1.0;

    let baseHp: number = BALANCE.CHARGER_MAX_HP;
    let baseDmg: number = BALANCE.CHARGER_DAMAGE;
    let radius: number = BALANCE.CHARGER_RADIUS;
    let speed: number = BALANCE.CHARGER_SPEED;
    let cooldown: number = BALANCE.CHARGER_ATTACK_COOLDOWN;

    if (kind === 'burrower') {
      baseHp = BALANCE.BURROWER_MAX_HP;
      baseDmg = BALANCE.BURROWER_DAMAGE;
      radius = BALANCE.BURROWER_RADIUS;
      speed = BALANCE.BURROWER_SPEED;
      cooldown = BALANCE.BURROWER_ATTACK_COOLDOWN;
    } else if (kind === 'attracted') {
      baseHp = BALANCE.ATTRACTED_MAX_HP;
      baseDmg = BALANCE.ATTRACTED_DAMAGE;
      radius = BALANCE.ATTRACTED_RADIUS;
      speed = BALANCE.ATTRACTED_SPEED;
      cooldown = BALANCE.ATTRACTED_ATTACK_COOLDOWN;
    } else if (isAnimal(kind)) {
      ({ hp: baseHp, damage: baseDmg, radius, speed, cooldown } = ANIMALS[kind]);
    } else if (kind === 'flyer' || kind === 'tank' || kind === 'spore') {
      const k = kind.toUpperCase() as 'FLYER' | 'TANK' | 'SPORE';
      baseHp = BALANCE[`${k}_MAX_HP`];
      baseDmg = BALANCE[`${k}_DAMAGE`];
      radius = BALANCE[`${k}_RADIUS`];
      speed = BALANCE[`${k}_SPEED`];
      cooldown = BALANCE[`${k}_ATTACK_COOLDOWN`];
    }

    const maxHp = Math.max(10, Math.round(baseHp * hpMult * swarmHpMult));
    const attackDamage = Math.max(1, Math.round(baseDmg * dmgMult));
    const enemy: EnemyEntity = {
      id: this.nextEntityId++,
      kind,
      x,
      y,
      layer,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      radius,
      speed,
      attackDamage,
      attackCooldown: cooldown,
      attackTimer: 0,
      hurtFlashTimer: 0,
      facingX: -1,
      burrowed: kind === 'burrower',
      drainingNodeId: null,
      modifiers: mods,
      lastDamagedTimer: 0,
      homeNestId: opts?.homeNestId ?? null,
      isNestGuard: opts?.isNestGuard ?? false,
    };
    this.enemies.push(enemy);
    return enemy;
  }

  /** 둥지·웨이브 수에 영향을 주지 않는 약한 달리는 좀비 2마리. 시작하지 못하면 false. */
  public startPracticeRaid(playerId?: string): boolean {
    const core = this.coreCoord;
    if (!core || this.phase !== GamePhase.ActiveDefense) {
      this.emitToast('연습 습격은 코어를 설치한 뒤에 할 수 있어요.', playerId);
      return false;
    }
    if (this.threat.isWarningActive || this.enemies.some((e) => !e.isNestGuard && !e.nightRoamer)) {
      this.emitToast('지금은 적이 있거나 습격 예고 중이에요.', playerId);
      return false;
    }
    const angle = this.timeOfDay * Math.PI * 2;
    for (let i = 0; i < 2; i++) {
      const a = angle + i * 0.2;
      let dist = 14;
      while (dist > 4 && this.world.isSolid({ x: Math.floor(core.x + .5 + Math.cos(a) * dist), y: Math.floor(core.y + .5 + Math.sin(a) * dist), layer: core.layer })) dist -= 1;
      const enemy = this.spawnEnemy('charger', core.x + .5 + Math.cos(a) * dist, core.y + .5 + Math.sin(a) * dist, core.layer, {
        modifiers: [], homeNestId: null, isNestGuard: false,
      });
      enemy.practice = true;
      enemy.hp = Math.ceil(enemy.hp / 2);
    }
    this.emitToast('연습 습격 시작! 약한 달리는 좀비 2마리가 옵니다.');
    return true;
  }

  protected spawnWave(
    count: number,
    directionRad: number,
    waveNumber = 1,
    sourceNest: NestEntity | null = null,
    target = this.coreCoord,
    raid: RaidTypeId | null = null,
    /** 공성 대장의 세기. 0이면 대장 없이 호위만 온다. */
    leaderScale = 1,
    boss: BossKind | null = null,
  ): void {
    if (!this.coreCoord || !target) return;
    const cx = target.x + 0.5;
    const cy = target.y + 0.5;
    // 밤 습격은 둥지 쪽에서 오되, 밤이 끝나기 전에 닿도록 멀어도 45칸 앞에서 나타난다.
    const baseDist = sourceNest ? Math.min(this.nights?.started ? RAID_SPAWN_MAX : Infinity, Math.hypot(sourceNest.x - cx, sourceNest.y - cy)) : 22;

    const mods = sourceNest ? sourceNest.modifiers : [];
    const effectiveCount =
      waveNumber >= 2 && mods.includes('swarm') && !this.nights?.started
        ? Math.max(count + 1, Math.round(count * BALANCE.NEST_MOD_SWARM_COUNT_MULT))
        : count;

    const burrowerCount =
      waveNumber === 2
        ? effectiveCount >= 4
          ? Math.max(1, Math.floor(effectiveCount * 0.25))
          : 0
        : waveNumber >= 3
          ? Math.floor(effectiveCount * 0.25)
          : 0;
    const attractedCount = waveNumber >= 3 ? Math.floor(effectiveCount * 0.25) : 0;

    for (let i = 0; i < effectiveCount; i++) {
      const spread = (i - (effectiveCount - 1) * 0.5) * 0.14;
      const ang = directionRad + spread;
      let sx = cx + Math.cos(ang) * baseDist;
      let sy = cy + Math.sin(ang) * baseDist;

      let kind: EnemyKind = 'charger';
      if (waveNumber >= 2 && sourceNest && i >= effectiveCount - Math.max(1, Math.floor(effectiveCount * 0.3))) {
        const pool = NEST_ARCHETYPES[sourceNest.archetypeId].enemyPool;
        const pick = pool[i % pool.length];
        // 새 종은 코어 Lv2부터 만난다.
        kind = (this.coreState?.level ?? 1) < 2 && (pick === 'flyer' || pick === 'tank' || pick === 'spore') ? 'charger' : pick;
      } else if (i >= effectiveCount - attractedCount) {
        kind = 'attracted';
      } else if (i >= effectiveCount - attractedCount - burrowerCount) {
        kind = 'burrower';
      }

      // 이름 붙은 습격은 구성이 정해져 있다.
      if (raid) kind = raidEnemy(raid, i, effectiveCount);
      // 가운데 한 마리가 대장이다.
      const leads = raid === 'siege' && leaderScale > 0 && i === Math.floor(effectiveCount / 2);
      if (leads && boss) kind = boss === 'queen' ? 'burrower' : 'charger';

      if (kind !== 'burrower') {
        for (let step = 0; step < 8; step++) {
          const tc = { x: Math.floor(sx), y: Math.floor(sy), layer: this.coreCoord.layer };
          if (!this.world.isSolid(tc)) break;
          sx -= Math.cos(ang) * 1.1;
          sy -= Math.sin(ang) * 1.1;
        }
        if (this.nights?.started) [sx, sy] = this.raidSpawnPoint(cx + Math.cos(ang) * baseDist, cy + Math.sin(ang) * baseDist);
      }

      const enemy = this.spawnEnemy(kind, sx, sy, this.coreCoord.layer, {
        modifiers: waveNumber >= 2 ? mods : [],
        homeNestId: sourceNest?.id ?? null,
        isNestGuard: false,
      });
      enemy.facingX = Math.cos(ang) > 0 ? -1 : 1;
      if (sourceNest || this.nights?.started) enemy.raidTarget = { ...target };
      if (raid) enemy.raid = raid;
      if (this.nights?.started && this.nights.night === 1 && !this.nights.great) enemy.attackDamage = Math.ceil(enemy.attackDamage / 2);
      if (raid === 'rush') enemy.hp = enemy.maxHp = Math.max(10, Math.round(enemy.maxHp * 0.6));
      if (leads) {
        enemy.leader = true;
        enemy.hp = enemy.maxHp = Math.round(enemy.maxHp * SIEGE_LEADER.HP * leaderScale);
        enemy.attackDamage = Math.round(enemy.attackDamage * SIEGE_LEADER.DAMAGE);
        enemy.speed *= SIEGE_LEADER.SPEED;
        if (boss) this.crownBoss(enemy, boss, bossReturns(this.nights?.night ?? 0));
      }
    }
  }

  /** 지형(사람이 지은 것은 뺀다)에 막히는지. 습격대는 사람이 지은 것을 부수고 지나간다. */
  protected terrainBlocks(x: number, y: number): boolean {
    const at = { x: Math.floor(x), y: Math.floor(y), layer: 0 };
    return this.world.isSolid(at) && !isPlayerBuiltStructure(this.world.getTile(at).object);
  }

  /** 코어까지의 걸음 수. 나무와 바위에 걸려 멈추지 않도록 습격대가 따라간다. */
  protected raidField(): { core: TileCoord; at: number; x0: number; y0: number; steps: Int16Array } | null {
    const core = this.coreCoord;
    if (!core || !this.nights) return null;
    const now = this.threat.elapsedActiveTime;
    const old = this.raidFieldCache;
    if (old && old.core === core && now - old.at < 60 && now >= old.at) return old;
    const R = RAID_FIELD_RADIUS, size = R * 2 + 1;
    const x0 = core.x - R, y0 = core.y - R;
    const steps = new Int16Array(size * size).fill(-1);
    const queue = [R * size + R];
    steps[queue[0]!] = 0;
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q]!, x = i % size, y = (i - x) / size;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx, ny = y + dy, n = ny * size + nx;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size || steps[n] !== -1 || this.terrainBlocks(x0 + nx, y0 + ny)) continue;
        steps[n] = steps[i]! + 1;
        queue.push(n);
      }
    }
    return (this.raidFieldCache = { core, at: now, x0, y0, steps });
  }

  /** 두 점 사이를 몸이 지형에 걸리지 않고 곧장 갈 수 있는지. */
  protected raidPathClear(x: number, y: number, tx: number, ty: number, radius: number): boolean {
    const dist = Math.hypot(tx - x, ty - y);
    for (let d = 0.4; d < dist; d += 0.4) {
      const px = x + ((tx - x) / dist) * d, py = y + ((ty - y) / dist) * d;
      for (const ox of [-radius, radius]) for (const oy of [-radius, radius]) if (this.terrainBlocks(px + ox, py + oy)) return false;
    }
    return true;
  }

  /** 습격대가 걸을 방향(단위 벡터). 길이 트였으면 곧장, 막혔으면 돌아가는 길을 따른다. */
  protected raidHeading(e: EnemyEntity, tx: number, ty: number): [number, number] {
    const toward = (x: number, y: number): [number, number] => {
      const d = Math.max(0.01, Math.hypot(x - e.x, y - e.y));
      return [(x - e.x) / d, (y - e.y) / d];
    };
    const field = e.layer === 0 && !e.nightRoamer && !e.isNestGuard && !e.guardAt && !(e.raidTarget && this.outposts.some((o) => o.x === e.raidTarget!.x && o.y === e.raidTarget!.y)) ? this.raidField() : null;
    if (!field) return toward(tx, ty);
    const now = this.threat.elapsedActiveTime;
    let way = this.raidWaypoints.get(e);
    if (!way || now >= way.until || (!way.direct && Math.hypot(way.x - e.x, way.y - e.y) < 0.15)) {
      way = { x: tx, y: ty, direct: true, until: now + 0.4 };
      const radius = Math.min(e.radius, 0.45);
      const size = RAID_FIELD_RADIUS * 2 + 1;
      let cx = Math.floor(e.x) - field.x0, cy = Math.floor(e.y) - field.y0;
      const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= size || y >= size ? -1 : field.steps[y * size + x]!);
      if (at(cx, cy) > 0 && !this.raidPathClear(e.x, e.y, tx, ty, radius)) {
        way = { x: cx + field.x0 + 0.5, y: cy + field.y0 + 0.5, direct: false, until: now + 1.5 };
        for (let k = 0; k < 10; k++) {
          const here = at(cx, cy);
          const next = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).find(([dx, dy]) => { const n = at(cx + dx, cy + dy); return n >= 0 && n < here; });
          if (!next) break;
          cx += next[0]; cy += next[1];
          const x = cx + field.x0 + 0.5, y = cy + field.y0 + 0.5;
          if (!this.raidPathClear(e.x, e.y, x, y, radius)) break;
          way.x = x; way.y = y;
        }
      }
      this.raidWaypoints.set(e, way);
    }
    return way.direct ? toward(tx, ty) : toward(way.x, way.y);
  }

  /** 습격대가 나타날 자리. 코어까지 걸어올 수 있는 칸 중 가장 가까운 곳. */
  protected raidSpawnPoint(x: number, y: number): [number, number] {
    const field = this.raidField();
    if (!field) return [x, y];
    const size = RAID_FIELD_RADIUS * 2 + 1;
    let best: [number, number] = [x, y], bestDist = Infinity;
    for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
      const tx = Math.floor(x) + dx - field.x0, ty = Math.floor(y) + dy - field.y0;
      if (tx < 0 || ty < 0 || tx >= size || ty >= size || field.steps[ty * size + tx]! <= 0) continue;
      const px = tx + field.x0 + 0.5, py = ty + field.y0 + 0.5, d = Math.hypot(px - x, py - y);
      if (d < bestDist && !this.overlapsSolid(px, py, 0.45, 0)) { bestDist = d; best = [px, py]; }
    }
    return best;
  }
}
