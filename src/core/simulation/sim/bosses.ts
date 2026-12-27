import { GUARD_FX } from '../skills';
import { BALANCE } from '../../config/balance';
import { tileKey, type TileCoord } from '../../world/coords';
import { HIVE } from '../expeditions';
import { BOSS, BOSS_HINTS, BOSS_NAMES, bossPatternFor, withParticle, type BossKind } from '../bosses';
import type { EnemyEntity } from '../entities';
import { PlayerState } from '../playerState';
import { isPlayerBuiltStructure, angleDiff } from './shared';
import { SimCombat } from './combat';

/** 보스의 패턴. */
export abstract class SimBosses extends SimCombat {
  // 뒤 묶음이 채우는 것
  protected abstract enemyAttackStructure(at: TileCoord, damage: number, by?: EnemyEntity): void;

  protected crownBoss(e: EnemyEntity, boss: BossKind, returns = false, name = BOSS_NAMES[boss]): void {
    const team = Math.max(1, this.surfaceCrew().length);
    e.boss = boss;
    e.bossReturns = returns;
    e.hp = e.maxHp = Math.round(e.maxHp * BOSS.HP[boss] * (returns ? BOSS.RETURN_HP : 1) * (1 + (team - 1) * BOSS.HP_PER_PLAYER));
    // 능력치는 대장 그대로이고 겉모습만 바꾼다.
    if (boss === 'storm') e.kind = 'flyer';
    if (boss === 'colossus') e.kind = 'tank';
    if (boss === 'mother') e.kind = 'spore';
    e.radius = boss === 'colossus' || boss === 'mother' ? 0.75 : 0.6;
    e.burrowed = false;
    e.bossTurn = 0;
    this.restBoss(e);
    this.emitToast(`⚠ ${withParticle(name, '이', '가')} 나타났어요! ${BOSS_HINTS[boss]}`);
  }

  /** 걷는 상태로 돌아가며 다음에 쓸 패턴을 고른다. */
  protected restBoss(e: EnemyEntity): void {
    const turn = e.bossTurn ?? 0;
    e.bossTurn = turn + 1;
    e.bossPattern = bossPatternFor(e.boss!, e.hp / e.maxHp, !!e.bossReturns, turn);
    e.bossPhase = 'walk';
    e.bossTimer = { charge: BOSS.CHARGE_EVERY, queen: BOSS.QUEEN_WALK, storm: BOSS.STORM_EVERY, colossus: BOSS.COLOSSUS_EVERY }[e.bossPattern];
  }

  protected tickBoss(e: EnemyEntity, dt: number, speed: number, damage: number, alive: readonly PlayerState[]): void {
    const home = e.guardAt;
    const near = alive.filter((p) => p.layer === e.layer && (!home || Math.hypot(p.x - home.x, p.y - home.y) <= HIVE.LEASH))
      .reduce<PlayerState | null>((best, p) => (Math.hypot(p.x - e.x, p.y - e.y) < (best ? Math.hypot(best.x - e.x, best.y - e.y) : 10) ? p : best), null);
    const core = home ? null : this.coreCoord;
    const tx = near ? near.x : core ? core.x + 0.5 : home?.x ?? e.x;
    const ty = near ? near.y : core ? core.y + 0.5 : home?.y ?? e.y;
    const dist = Math.hypot(tx - e.x, ty - e.y);
    const pattern = e.bossPattern ?? 'charge';
    e.bossTimer = (e.bossTimer ?? 0) - dt;

    // 걷지 않는 동안: 예고, 기술, 쉬기.
    if (e.bossPhase !== 'walk') {
      if (e.bossPhase === 'charge') { this.tickCharge(e, dt, damage, alive); return; }
      if (e.bossTimer > 0) return;
      if (e.bossPhase === 'aim') {
        if (pattern === 'storm') { this.stormGust(e, damage, alive); e.bossPhase = 'land'; e.bossTimer = BOSS.STORM_LAND; }
        else if (pattern === 'colossus') { this.colossusSlam(e, damage, alive); e.bossPhase = 'rest'; e.bossTimer = BOSS.SLAM_REST; }
        else { e.bossPhase = 'charge'; e.bossTimer = BOSS.CHARGE_DISTANCE / BOSS.CHARGE_SPEED; e.bossHit = false; }
      } else if (e.bossPhase === 'dig') this.queenEmerge(e, damage, alive);
      else this.restBoss(e);
      return;
    }

    const aim = (seconds: number): void => {
      e.bossPhase = 'aim';
      e.bossTimer = seconds;
      e.bossX = (tx - e.x) / Math.max(0.01, dist);
      e.bossY = (ty - e.y) / Math.max(0.01, dist);
      e.facingX = e.bossX >= 0 ? 1 : -1;
    };
    if (e.bossTimer <= 0 && (!home || near)) {
      if (pattern === 'charge' && dist <= BOSS.CHARGE_DISTANCE && dist > 0.1) { aim(BOSS.CHARGE_AIM); return; }
      if (pattern === 'storm' && near && dist <= BOSS.GUST_RADIUS && !this.overlapsSolid(e.x, e.y, e.radius, e.layer)) { aim(BOSS.GUST_AIM); return; }
      if (pattern === 'colossus' && dist <= BOSS.SLAM_RADIUS) { aim(BOSS.SLAM_AIM); return; }
      if (pattern === 'queen' && (home || (core && e.layer === core.layer && Math.hypot(e.x - core.x, e.y - core.y) <= 20))) {
        const spot = home ? { x: near!.x, y: near!.y } : this.queenSpot(e, alive);
        e.bossPhase = 'dig';
        e.bossTimer = BOSS.QUEEN_DIG;
        e.bossX = spot.x;
        e.bossY = spot.y;
        e.burrowed = true;
        return;
      }
    }

    let turning = false;
    if (pattern === 'colossus' && dist > 0.01) {
      const angle = Math.atan2(ty - e.y, tx - e.x);
      e.heading ??= angle;
      const turn = angleDiff(angle, e.heading);
      e.heading += Math.max(-BOSS.COLOSSUS_TURN * dt, Math.min(BOSS.COLOSSUS_TURN * dt, turn));
      e.facingX = Math.cos(e.heading) >= 0 ? 1 : -1;
      turning = Math.abs(turn) > 1;
    }
    // 걸어서 다가가 문다. 막히면 앞을 부순다.
    if (near && dist <= BALANCE.CHARGER_ATTACK_RANGE + e.radius - 0.3) {
      if (!turning && e.attackTimer <= 0) { e.attackTimer = e.attackCooldown; this.damagePlayer(damage, near.id); }
      return;
    }
    if (dist <= 0.1) return;
    // 나는 패턴은 벽을 넘는다. 패턴이 바뀔 때 벽 위였으면 빠져나올 때까지 넘는다.
    const flies = pattern === 'storm' || this.overlapsSolid(e.x, e.y, e.radius, e.layer);
    const [mx, my] = near || flies ? [(tx - e.x) / dist, (ty - e.y) / dist] : this.raidHeading(e, tx, ty);
    const step = speed * dt * (pattern === 'colossus' ? BOSS.COLOSSUS_SPEED : 1);
    const canX = flies || !this.overlapsSolid(e.x + mx * step, e.y, e.radius, e.layer);
    const canY = flies || !this.overlapsSolid(e.x, e.y + my * step, e.radius, e.layer);
    if (canX) e.x += mx * step;
    if (canY) e.y += my * step;
    if (Math.abs(mx) > 0.05 && pattern !== 'colossus') e.facingX = mx > 0 ? 1 : -1;
    if ((!canX || !canY) && e.attackTimer <= 0) {
      const at = { x: Math.floor(e.x + mx * (e.radius + 0.35)), y: Math.floor(e.y + my * (e.radius + 0.35)), layer: e.layer };
      if (isPlayerBuiltStructure(this.world.getTile(at).object)) { e.attackTimer = e.attackCooldown; this.enemyAttackStructure(at, damage, e); }
    }
  }

  /** 돌풍: 둘레의 사람을 밀쳐 낸다. 구르는 순간은 버틴다. */
  protected stormGust(e: EnemyEntity, damage: number, alive: readonly PlayerState[]): void {
    for (const p of alive) {
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (p.layer !== e.layer || p.invulnTimer > 0 || d > BOSS.GUST_RADIUS) continue;
      const dx = d > 0.01 ? (p.x - e.x) / d : 1, dy = d > 0.01 ? (p.y - e.y) / d : 0;
      for (let left = this.hasUnlock('defense', GUARD_FX.BRACE_AT, p.id) ? 0 : BOSS.GUST_PUSH; left > 0; left -= 0.25) {
        const x = p.x + dx * 0.25, y = p.y + dy * 0.25;
        if (this.overlapsSolid(x, y, p.radius, p.layer, false, true)) break;
        p.x = x;
        p.y = y;
      }
      p.moveEpoch++;
      this.damagePlayer(Math.round(damage * BOSS.GUST_DAMAGE), p.id);
    }
  }

  protected colossusSlam(e: EnemyEntity, damage: number, alive: readonly PlayerState[]): void {
    for (const p of alive) {
      if (p.layer === e.layer && Math.hypot(p.x - e.x, p.y - e.y) <= BOSS.SLAM_RADIUS) this.damagePlayer(Math.round(damage * BOSS.SLAM_DAMAGE), p.id);
    }
    this.smashAround(e, Math.ceil(BOSS.SLAM_RADIUS), damage * BOSS.SLAM_WALL_DAMAGE);
  }

  /** 둘레의 건물을 한 번씩 친다. */
  protected smashAround(e: EnemyEntity, reach: number, damage: number): void {
    const hit = new Set<string>();
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const at = this.world.anchorOf({ x: Math.floor(e.x) + dx, y: Math.floor(e.y) + dy, layer: e.layer });
      if (hit.has(tileKey(at)) || !isPlayerBuiltStructure(this.world.getTile(at).object)) continue;
      hit.add(tileKey(at));
      this.enemyAttackStructure(at, damage, e);
    }
  }

  /** 돌진: 곧게 달리며 부딪힌 사람을 치고, 벽이나 건물에 박으면 부수고 기절한다. 구르는 순간은 맞지 않는다. */
  protected tickCharge(e: EnemyEntity, dt: number, damage: number, alive: readonly PlayerState[]): void {
    const dx = e.bossX ?? 0, dy = e.bossY ?? 0;
    // 한 번에 멀리 건너뛰면 벽을 지나치므로 잘게 나눠 간다.
    for (let left = BOSS.CHARGE_SPEED * dt; left > 0; left -= 0.3) {
      const step = Math.min(0.3, left);
      const ahead = { x: Math.floor(e.x + dx * (step + e.radius)), y: Math.floor(e.y + dy * (step + e.radius)), layer: e.layer };
      const built = isPlayerBuiltStructure(this.world.getTile(ahead).object);
      if (this.overlapsSolid(e.x + dx * step, e.y + dy * step, e.radius, e.layer)) {
        if (built) this.enemyAttackStructure(ahead, damage * BOSS.CHARGE_WALL_DAMAGE, e);
        e.bossPhase = 'stun';
        e.bossTimer = BOSS.STUN;
        return;
      }
      e.x += dx * step;
      e.y += dy * step;
      if (!e.bossHit) {
        for (const p of alive) {
          if (p.layer !== e.layer || Math.hypot(p.x - e.x, p.y - e.y) > BOSS.CHARGE_HIT) continue;
          if (p.invulnTimer > 0) { this.dodged(p); continue; }
          e.bossHit = true;
          this.damagePlayer(Math.round(damage * BOSS.CHARGE_DAMAGE), p.id);
        }
      }
    }
    if ((e.bossTimer ?? 0) <= 0) { e.bossPhase = 'walk'; e.bossTimer = BOSS.CHARGE_EVERY; }
  }

  /** 여왕이 솟을 자리: 기지에 있는 사람 곁, 없으면 코어 둘레의 빈 땅. */
  protected queenSpot(e: EnemyEntity, alive: readonly PlayerState[]): { x: number; y: number } {
    const core = this.coreCoord!;
    const home = alive.filter((p) => p.layer === core.layer && Math.hypot(p.x - core.x, p.y - core.y) <= 14);
    const roll = (i: number): number => this.nestRand(e.id * 31 + Math.floor(this.threat.elapsedActiveTime * 10) + i, this.day);
    if (home.length) {
      const p = home[Math.floor(roll(1) * home.length)]!;
      return { x: p.x, y: p.y };
    }
    for (let i = 0; i < 12; i++) {
      const angle = roll(i * 2) * Math.PI * 2, r = 2 + roll(i * 2 + 1) * 3;
      const x = core.x + 0.5 + Math.cos(angle) * r, y = core.y + 0.5 + Math.sin(angle) * r;
      if (!this.overlapsSolid(x, y, e.radius, core.layer)) return { x, y };
    }
    return { x: e.x, y: e.y };
  }

  protected queenEmerge(e: EnemyEntity, damage: number, alive: readonly PlayerState[]): void {
    e.x = e.bossX ?? e.x;
    e.y = e.bossY ?? e.y;
    e.burrowed = false;
    e.bossPhase = 'rest';
    e.bossTimer = BOSS.QUEEN_REST;
    for (const p of alive) {
      if (p.layer === e.layer && Math.hypot(p.x - e.x, p.y - e.y) <= BOSS.QUEEN_HIT) this.damagePlayer(damage, p.id);
    }
    this.smashAround(e, 1, damage);
    const brood = Math.min(BOSS.QUEEN_BROOD + this.surfaceCrew().length - 1, BOSS.QUEEN_BROOD_MAX - (e.brood ?? 0));
    for (let i = 0; i < brood; i++) {
      const angle = (i / Math.max(1, brood)) * Math.PI * 2;
      const x = e.x + Math.cos(angle) * 1.2, y = e.y + Math.sin(angle) * 1.2;
      const open = !this.overlapsSolid(x, y, BALANCE.CHARGER_RADIUS, e.layer);
      const child = this.spawnEnemy('charger', open ? x : e.x, open ? y : e.y, e.layer, { homeNestId: e.homeNestId ?? null });
      child.hp = child.maxHp = Math.max(10, Math.round(child.maxHp * 0.6));
      if (e.guardAt) Object.assign(child, { isNestGuard: true, guardAt: e.guardAt });
      else if (this.coreCoord) child.raidTarget = { ...this.coreCoord };
    }
    e.brood = (e.brood ?? 0) + Math.max(0, brood);
  }
}
