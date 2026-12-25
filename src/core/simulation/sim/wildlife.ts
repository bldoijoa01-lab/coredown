import { BALANCE } from '../../config/balance';
import { ANIMALS, KEEPER_ACTS, LOCAL_BEAST, WILD, crackAngles, isAnimal } from '../wildlife';
import { withParticle } from '../bosses';
import { LESSON_FOE } from '../lessons';
import type { EnemyEntity, EnemyKind, WildKind } from '../entities';
import { PlayerState } from '../playerState';
import { angleDiff } from './shared';
import { SimResearch } from './research';

/** 야생 동물의 움직임과 공격. */
export abstract class SimWildlife extends SimResearch {
  // 뒤 묶음이 채우는 것
  public abstract damagePlayer(amount: number, playerId?: string, bypassInvuln?: boolean): void;
  protected abstract addSporeCloud(e: EnemyEntity, x: number, y: number, fly: number, life: number, damage?: number): void;

  /** 사람 둘레의 들에 동물을 채우고, 멀어진 것은 치운다. */
  protected tickWildlife(dt: number): void {
    if (!this.nights) return;
    this.wildTimer -= dt;
    if (this.wildTimer > 0) return;
    this.wildTimer = WILD.SPAWN_SECONDS;
    const players = this.surfaceCrew().filter((p) => p.isAlive && p.layer === 0);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!;
      if (e.wild && e.layer === 0 && !players.some((p) => Math.hypot(p.x - e.x, p.y - e.y) <= WILD.GONE)) this.enemies.splice(i, 1);
    }
    const core = this.coreCoord;
    const roll = (): number => this.nestRand(++this.wildRolls + 4211, this.day);
    for (const p of players) {
      const near = (kind: EnemyKind): number => this.enemies.filter((e) => e.kind === kind && Math.hypot(p.x - e.x, p.y - e.y) <= WILD.GONE).length;
      // 맹수는 기지를 켠 뒤부터 나온다.
      const fierce = this.enemies.filter((e) => e.wild && !e.lesson && e.kind !== 'grazer' && Math.hypot(p.x - e.x, p.y - e.y) <= WILD.GONE).length;
      const kind: WildKind | null = near('grazer') < WILD.GRAZERS && (!core || fierce >= WILD.BEASTS || roll() < 0.6) ? 'grazer'
        : core && fierce < WILD.BEASTS ? 'beast' : null;
      if (!kind) continue;
      const clear = kind === 'beast' ? WILD.BEAST_FROM_CORE : WILD.GRAZER_FROM_CORE;
      for (let tries = 0; tries < 8; tries++) {
        const angle = roll() * Math.PI * 2, r = WILD.NEAR + roll() * (WILD.FAR - WILD.NEAR);
        const x = p.x + Math.cos(angle) * r, y = p.y + Math.sin(angle) * r;
        const tile = { x: Math.floor(x), y: Math.floor(y), layer: 0 };
        if (!this.world.isInBounds(tile) || this.overlapsSolid(x, y, 0.45, 0) || this.isInBuildArea(tile)) continue;
        if (core && Math.hypot(x - core.x, y - core.y) < clear) continue;
        const local = LOCAL_BEAST[this.world.getTile(tile).biome];
        const animal = this.spawnAnimal(kind === 'beast' && local && roll() < WILD.LOCAL_CHANCE ? local : kind, x, y);
        // 따로 뽑는다. 자리를 정하는 굴림이 밀리지 않게.
        if (this.nestRand(animal.id * 31 + 977, this.day) < WILD.RARE_CHANCE) {
          animal.rare = true;
          animal.hp = animal.maxHp = Math.round(animal.maxHp * WILD.RARE_HP);
          this.emitToast(`✨ 근처에 빛나는 ${withParticle(ANIMALS[animal.kind as WildKind].name, '이', '가')} 나타났어요!`, p.id);
        }
        break;
      }
    }
  }

  /** 그 자리의 재료 레벨만큼 자란 야생 동물. */
  public spawnAnimal(kind: WildKind, x: number, y: number, lv = this.levelAt(x, y), layer = 0): EnemyEntity {
    const e = this.spawnEnemy(kind, x, y, layer, { isNestGuard: true });
    e.wild = true;
    e.lv = lv;
    e.hp = e.maxHp = Math.round(e.maxHp * WILD.HP[lv - 1]!);
    e.attackDamage = Math.round(e.attackDamage * WILD.DAMAGE[lv - 1]!);
    return e;
  }

  /** 지역 동물이 싸우는 법. 갈퀴늑대처럼 그냥 다가가 물면 false. */
  protected tickHunter(e: EnemyEntity, near: PlayerState, dist: number, dt: number, speed: number, damage: number): boolean {
    const toward = Math.atan2(near.y - e.y, near.x - e.x);
    if (e.kind === 'rockback') {
      e.heading ??= toward;
      const turn = angleDiff(toward, e.heading), most = BALANCE.TANK_TURN_PER_SEC * dt;
      e.heading += Math.max(-most, Math.min(most, turn));
      e.facingX = Math.cos(e.heading) >= 0 ? 1 : -1;
      if (Math.abs(turn) > 0.6) return true;
      if (dist > BALANCE.TANK_ATTACK_RANGE) this.walkAnimal(e, e.heading, speed, dt);
      else if (e.attackTimer <= 0) { e.attackTimer = e.attackCooldown; this.damagePlayer(damage, near.id); }
      return true;
    }
    if (e.kind === 'spitter') {
      if (e.attackTimer <= 0 && dist <= WILD.SPIT_RANGE) {
        e.attackTimer = e.attackCooldown;
        this.addSporeCloud(e, near.x, near.y, BALANCE.SPORE_FLY_SECONDS, WILD.SPIT_SECONDS, damage);
      }
      if (dist < 3.2) this.walkAnimal(e, toward + Math.PI, speed, dt);
      else if (dist > 5) this.walkAnimal(e, toward, speed, dt);
      e.facingX = near.x >= e.x ? 1 : -1;
      return true;
    }
    if (e.kind === 'magmaw') return this.tickMagmaw(e, near, dist, dt, speed, damage);
    if (e.kind === 'frosthorn') return this.tickCracker(e, near, dist, dt, speed, damage);
    if (e.kind === 'cavebear') return this.tickPounder(e, near, dist, dt, speed, damage);
    if (e.kind !== 'firemane') return false;
    e.prowlLeft = (e.prowlLeft ?? 0) - dt;
    const over = e.prowlLeft <= 0;
    if (e.prowl === 'aim') {
      if (over) { e.prowl = 'dash'; e.prowlLeft = WILD.DASH_SECONDS; }
    } else if (e.prowl === 'dash') {
      const hit = dist <= BALANCE.CHARGER_ATTACK_RANGE;
      if (hit) { e.attackTimer = e.attackCooldown; this.damagePlayer(damage, near.id); }
      if (hit || over || !this.walkAnimal(e, e.heading!, WILD.DASH_SPEED, dt, true)) { e.prowl = 'rest'; e.prowlLeft = WILD.REST_SECONDS; }
    } else if (e.prowl === 'rest') {
      if (over) e.prowl = undefined;
    } else if (dist <= WILD.DASH_RANGE) {
      // 노린 쪽으로만 달리므로 옆으로 비키면 피한다.
      e.prowl = 'aim';
      e.prowlLeft = WILD.AIM_SECONDS;
      e.heading = toward;
      e.facingX = near.x >= e.x ? 1 : -1;
    } else this.walkAnimal(e, toward, speed, dt);
    return true;
  }

  /** 용암아귀는 불기둥만, 심장지기는 불기둥·갈라지는 땅·내려찍기를 돌려 쓴다. */
  protected tickMagmaw(e: EnemyEntity, near: PlayerState, dist: number, dt: number, speed: number, damage: number): boolean {
    if (!e.warden) return this.tickBurster(e, near, dist, dt, speed, damage);
    const was = e.prowl;
    if (!was) e.act = KEEPER_ACTS[(e.bossTurn ?? 0) % KEEPER_ACTS.length];
    const done = e.act === 'crack' ? this.tickCracker(e, near, dist, dt, speed, damage) : e.act === 'pound' ? this.tickPounder(e, near, dist, dt, speed, damage) : this.tickBurster(e, near, dist, dt, speed, damage);
    if (was === 'aim' && e.prowl === 'rest' && e.hp < e.maxHp / 2) e.prowlLeft! *= WILD.KEEPER_HURRY;
    if (was === 'rest' && !e.prowl) e.bossTurn = (e.bossTurn ?? 0) + 1;
    return done;
  }

  /** 사람들의 발밑과 그 둘레를 달궜다가 불기둥을 터뜨린다. 빨간 원에서 나오면 피한다. */
  protected tickBurster(e: EnemyEntity, near: PlayerState, dist: number, dt: number, speed: number, damage: number): boolean {
    e.prowlLeft = (e.prowlLeft ?? 0) - dt;
    if (e.prowl === 'aim') {
      if (e.prowlLeft > 0) return true;
      for (const p of this.getConnectedPlayers()) if (p.isAlive && p.layer === e.layer && e.spots?.some((s) => Math.hypot(p.x - s.x, p.y - s.y) <= WILD.BURST_RADIUS + p.radius * 0.5)) this.damagePlayer(damage, p.id);
      e.prowl = 'rest';
      e.prowlLeft = WILD.BURST_REST;
      e.attackTimer = e.attackCooldown;
    } else if (e.prowl === 'rest') {
      if (e.prowlLeft <= 0) { e.prowl = undefined; e.spots = undefined; }
    } else if (dist <= WILD.BURST_RANGE) {
      const roll = (): number => this.nestRand(++this.wildRolls + 7411, this.day);
      const spots = (e.warden ? this.getConnectedPlayers().filter((p) => p.isAlive && p.layer === e.layer && Math.hypot(p.x - e.x, p.y - e.y) <= 14) : [near]).map((p) => ({ x: p.x, y: p.y }));
      for (let i = 1; i < (e.warden ? WILD.KEEPER_BURSTS : WILD.BURSTS); i++) {
        const angle = roll() * Math.PI * 2, r = 1.8 + roll() * (e.warden ? 3.5 : 1.4);
        spots.push({ x: near.x + Math.cos(angle) * r, y: near.y + Math.sin(angle) * r });
      }
      e.prowl = 'aim';
      e.prowlLeft = WILD.BURST_AIM;
      e.spots = spots;
      e.facingX = near.x >= e.x ? 1 : -1;
    } else this.walkAnimal(e, Math.atan2(near.y - e.y, near.x - e.x), speed, dt);
    return true;
  }

  /** 굴곰: 다가와 몸을 일으켰다가 둘레를 내려찍고 잠깐 쉰다. 일으킨 동안 물러나면 피한다. */
  protected tickPounder(e: EnemyEntity, near: PlayerState, dist: number, dt: number, speed: number, damage: number): boolean {
    const reach = WILD.POUND_RANGE * (e.warden ? 1.35 : 1);
    e.prowlLeft = (e.prowlLeft ?? 0) - dt;
    if (e.prowl === 'aim') {
      if (e.prowlLeft > 0) return true;
      for (const p of this.getConnectedPlayers()) if (p.isAlive && p.layer === e.layer && Math.hypot(p.x - e.x, p.y - e.y) <= reach + p.radius) this.damagePlayer(damage, p.id);
      e.prowl = 'rest';
      e.prowlLeft = WILD.POUND_REST;
      e.attackTimer = e.attackCooldown;
    } else if (e.prowl === 'rest') {
      if (e.prowlLeft <= 0) e.prowl = undefined;
    } else if (dist <= reach * 0.7) {
      e.prowl = 'aim';
      e.prowlLeft = WILD.REAR_SECONDS;
      e.facingX = near.x >= e.x ? 1 : -1;
    } else this.walkAnimal(e, Math.atan2(near.y - e.y, near.x - e.x), speed, dt);
    return true;
  }

  /** 서리뿔: 노린 쪽으로 땅을 찍어 얼음을 한 줄로 갈라 보내고 쉰다. 옆으로 비키면 피한다. */
  protected tickCracker(e: EnemyEntity, near: PlayerState, dist: number, dt: number, speed: number, damage: number): boolean {
    e.prowlLeft = (e.prowlLeft ?? 0) - dt;
    if (e.prowl === 'aim') {
      if (e.prowlLeft > 0) return true;
      const lines = crackAngles(e.heading!, !!e.warden).map((angle) => [angle, this.crackReach(e, angle)] as const);
      for (const p of this.getConnectedPlayers()) {
        if (!p.isAlive || p.layer !== e.layer) continue;
        const dx = p.x - e.x, dy = p.y - e.y;
        if (lines.some(([a, far]) => { const along = dx * Math.cos(a) + dy * Math.sin(a); return along >= -0.2 && along <= far + p.radius && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) <= WILD.CRACK_WIDTH + p.radius; })) this.damagePlayer(damage, p.id);
      }
      e.prowl = 'rest';
      e.prowlLeft = WILD.CRACK_REST;
      e.attackTimer = e.attackCooldown;
    } else if (e.prowl === 'rest') {
      if (e.prowlLeft <= 0) e.prowl = undefined;
    } else if (dist <= WILD.CRACK_LENGTH * 0.7) {
      e.prowl = 'aim';
      e.prowlLeft = WILD.CRACK_AIM;
      e.heading = Math.atan2(near.y - e.y, near.x - e.x);
      e.facingX = near.x >= e.x ? 1 : -1;
    } else this.walkAnimal(e, Math.atan2(near.y - e.y, near.x - e.x), speed, dt);
    return true;
  }

  /** 얼음 줄기가 뻗는 길이. 바위에 막히면 거기서 끝난다. */
  public crackReach(e: Pick<EnemyEntity, 'x' | 'y' | 'layer'>, angle: number): number {
    let far = 0.5;
    while (far < WILD.CRACK_LENGTH && !this.world.isSolid({ x: Math.floor(e.x + Math.cos(angle) * far), y: Math.floor(e.y + Math.sin(angle) * far), layer: e.layer })) far += 0.25;
    return Math.min(far, WILD.CRACK_LENGTH);
  }

  /** 막히면 비스듬히 돌아간다(straight면 멈춘다). 한 걸음이라도 가면 true. */
  protected walkAnimal(e: Pick<EnemyEntity, 'x' | 'y' | 'layer' | 'radius'> & { facingX?: number }, angle: number, pace: number, dt: number, straight = false): boolean {
    for (const turn of straight ? [0] : [0, 0.8, -0.8, 1.6, -1.6]) {
      const x = e.x + Math.cos(angle + turn) * pace * dt, y = e.y + Math.sin(angle + turn) * pace * dt;
      if (this.overlapsSolid(x, y, e.radius, e.layer)) continue;
      e.x = x;
      e.y = y;
      if (Math.abs(Math.cos(angle + turn)) > 0.1) e.facingX = Math.cos(angle + turn) > 0 ? 1 : -1;
      return true;
    }
    return false;
  }

  protected tickAnimal(e: EnemyEntity, dt: number, speed: number, damage: number, alive: readonly PlayerState[]): void {
    e.angrySeconds = Math.max(0, (e.angrySeconds ?? 0) - dt);
    const near = alive.filter((p) => p.layer === e.layer && (!e.lesson || p.id === e.lesson))
      .reduce<PlayerState | null>((best, p) => (!best || Math.hypot(p.x - e.x, p.y - e.y) < Math.hypot(best.x - e.x, best.y - e.y) ? p : best), null);
    const dist = near ? Math.hypot(near.x - e.x, near.y - e.y) : Infinity;
    let angle: number;
    let pace = speed;
    const sight = isAnimal(e.kind) ? ANIMALS[e.kind].sight : 0;
    if (near && e.kind === 'firemane' && dist <= WILD.HEAT_RANGE) {
      const beat = this.threat.elapsedActiveTime + e.id * 0.37;
      if (Math.floor(beat) !== Math.floor(beat - dt)) this.damagePlayer(Math.round(WILD.HEAT_DAMAGE * WILD.DAMAGE[(e.lv ?? 1) - 1]!), near.id, true);
    }
    if (near && (e.lesson || e.prowl || (sight > 0 && (dist <= sight || (e.angrySeconds > 0 && dist <= 14))))) {
      if (!e.lesson && this.tickHunter(e, near, dist, dt, speed, damage)) return;
      if (dist <= BALANCE.CHARGER_ATTACK_RANGE) {
        // 연습 상대는 사람을 쓰러뜨리지 않는다.
        if (e.attackTimer <= 0 && !(e.lesson && near.hp <= near.maxHp * LESSON_FOE.SPARE_HP)) { e.attackTimer = e.attackCooldown; this.damagePlayer(damage, near.id); }
        return;
      }
      angle = Math.atan2(near.y - e.y, near.x - e.x);
    } else if (e.kind === 'grazer' && near && e.angrySeconds > 0) {
      angle = Math.atan2(e.y - near.y, e.x - near.x);
      pace = WILD.GRAZER_FLEE;
    } else {
      // 한가하면 잠깐 걷고 잠깐 선다.
      const beat = Math.floor((this.threat.elapsedActiveTime + e.id * 1.3) / 3);
      if ((beat + e.id) % 2) return;
      angle = this.nestRand(e.id, beat) * Math.PI * 2;
      pace = speed * 0.45;
    }
    if (e.kind === 'rockback') e.heading = angle;
    this.walkAnimal(e, angle, pace, dt);
  }
}
