import { ABILITY_FX } from '../abilities';
import { SIEGE_LEADER } from '../namedRaids';
import { withArrow } from '../../combat/forge';
import { FIST, type OnHit, type WeaponDefinition } from '../../combat/weaponCatalog';
import { BALANCE } from '../../config/balance';
import { ItemId, getItemDefinition } from '../../items/itemTypes';
import { type TileCoord } from '../../world/coords';
import { TileObjectType } from '../../world/types';
import { WILD } from '../wildlife';
import { BOSS, BOSS_NAMES, withParticle } from '../bosses';
import { STAT_XP, ARROW_FX } from '../skills';
import type { EnemyDamagedEvent, EnemyEntity, ProjectileEntity } from '../entities';
import { PlayerState } from '../playerState';
import { CARD_FX } from '../dawnCards';
import { type MeleeSwingEvent, type ExplosionEvent, type ShotEvent, isPlayerBuiltStructure, angleDiff, DODGE } from './shared';
import { SimExpeditions } from './expeditions';

/** 사람의 공격과 날아가는 것, 적이 받는 피해. */
export abstract class SimCombat extends SimExpeditions {
  // 뒤 묶음이 채우는 것
  protected abstract emitSwing(p: PlayerState, swing: Omit<MeleeSwingEvent, 'x' | 'y' | 'angleRad'>, angleRad?: number): void;
  public abstract get lastStand(): boolean;
  protected abstract leaveCarcass(enemy: EnemyEntity): void;

  protected critical(onHit: OnHit | undefined): number {
    return onHit?.crit && this.nestRand(++this.gatherRolls + 613, this.day) < onHit.crit ? 2 : 1;
  }

  protected strikeByHand(p: PlayerState, e: EnemyEntity, damage: number, kx: number, ky: number, pierce: boolean, onHit: OnHit | undefined): void {
    e.lastBy = p.id;
    e.how = 'melee';
    this.damageEnemy(e, damage * this.critical(onHit), kx, ky, pierce, undefined, true);
    if (onHit) this.applyOnHit(p, e, onHit);
  }

  /** 불·독은 적에게, 흡혈·회복은 때린 사람에게. */
  protected applyOnHit(p: PlayerState | undefined, e: EnemyEntity, onHit: OnHit): void {
    if (e.hp > 0) {
      if (onHit.burn) e.burnSeconds = Math.max(e.burnSeconds ?? 0, onHit.burn);
      if (onHit.poison) { e.poisonSeconds = 3; e.poisonDps = Math.max(e.poisonDps ?? 0, onHit.poison); }
    }
    if (!p || !p.isAlive) return;
    const heal = (onHit.leech ?? 0) + (e.hp <= 0 ? onHit.mend ?? 0 : 0);
    if (heal) p.hp = Math.min(p.maxHp, p.hp + Math.round(heal));
  }

  /** 원거리 ‘화살 아낌’: 그 확률로 화살을 쓰지 않는다. */
  protected sparesArrow(p: PlayerState): boolean {
    const chance = this.perk('ranged', 1, p.id);
    return chance > 0 && this.nestRand(++this.gatherRolls + 4057, this.day) < chance;
  }

  protected fistReaches(p: PlayerState): boolean {
    const touches = (o: { x: number; y: number; layer: number; radius: number }): boolean =>
      o.layer === p.layer && Math.hypot(o.x - p.x, o.y - p.y) <= FIST.range + o.radius
      && Math.abs(angleDiff(Math.atan2(o.y - p.y, o.x - p.x), p.aimAngleRad)) <= FIST.arcRad * 0.5;
    return this.enemies.some((e) => !e.burrowed && touches(e)) || this.nests.some(touches);
  }

  /** 근접·원거리의 피해 강화와, 아슬아슬하게 피한 뒤 첫 공격의 덤을 얹는다. */
  protected sharpened(p: PlayerState, weapon: WeaponDefinition): WeaponDefinition {
    const trained = this.perk(weapon.kind === 'ranged' ? 'ranged' : 'melee', 0, p.id);
    if (trained > 0) weapon = { ...weapon, damage: Math.round(weapon.damage * (1 + trained)) };
    const str = this.ability('str', p.id);
    if (str > 0) weapon = { ...weapon, damage: Math.round(weapon.damage * (1 + ABILITY_FX.STR_DAMAGE * str)) };
    if (p.perfectSeconds > 0) {
      weapon = { ...weapon, damage: Math.round(weapon.damage * DODGE.DAMAGE) };
      p.perfectSeconds = 0;
    }
    return weapon;
  }

  /** 닿는 적과 둥지를 모두 때린다. hits에 있는 것은 건너뛰고 새로 때린 것을 적는다. 적을 때렸으면 true. */
  protected meleeHit(p: PlayerState, weapon: WeaponDefinition, touches: (o: { x: number; y: number; radius: number }) => boolean, hits = new Set<number>()): boolean {
    const struck: EnemyEntity[] = [];
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e || e.layer !== p.layer || hits.has(e.id) || e.burrowed || (e.bossPattern === 'storm' && e.bossPhase !== 'land') || !touches(e)) continue;
      hits.add(e.id);
      const toEnemy = Math.atan2(e.y - p.y, e.x - p.x);
      this.strikeByHand(p, e, weapon.damage, Math.cos(toEnemy) * weapon.knockback, Math.sin(toEnemy) * weapon.knockback, !!weapon.armorPierce, weapon.onHit);
      if (weapon.slowSeconds) { e.shockSeconds = weapon.slowSeconds; e.shockStun = false; }
      struck.push(e);
    }
    if (weapon.chain && struck[0]) this.chainLightning(struck, weapon.chain);
    for (let i = this.nests.length - 1; i >= 0; i--) {
      const n = this.nests[i];
      if (!n || n.layer !== p.layer || hits.has(n.id) || !touches(n)) continue;
      hits.add(n.id);
      this.damageNest(n, weapon.damage, p);
    }
    return struck.length > 0;
  }

  protected useWeaponFor(p: PlayerState, weapon: WeaponDefinition): void {
    if (p.attackCooldownTimer > 0) {
      return;
    }
    p.riding = false;
    weapon = this.sharpened(p, weapon);

    const angle = p.aimAngleRad;
    if (weapon.kind === 'melee_thrust' || weapon.kind === 'melee_arc') {
      p.attackCooldownTimer = weapon.cooldown;
      this.emitSwing(p, { range: weapon.range, arcRad: weapon.arcRad, kind: weapon.kind === 'melee_thrust' ? 'thrust' : 'arc', color: weapon.color }, angle);
      const near = (o: { x: number; y: number; radius: number }): boolean =>
        Math.hypot(o.x - p.x, o.y - p.y) <= weapon.range + o.radius && Math.abs(angleDiff(Math.atan2(o.y - p.y, o.x - p.x), angle)) <= weapon.arcRad * 0.5;
      if (this.meleeHit(p, weapon, near)) this.wearHeld(p, weapon);
      return;
    }

    if (weapon.kind === 'ranged') {
      // 가방에서 가장 앞에 있는 화살을 쏜다.
      const ammoSlot = weapon.ammoId === ItemId.None ? -1 : p.inventory.getSlotsSnapshot().findIndex((s) => s.id === weapon.ammoId);
      const arrow = ammoSlot < 0 ? null : p.inventory.getSlot(ammoSlot);
      if (weapon.ammoId !== ItemId.None && !(arrow && (this.savesAmmo() || this.sparesArrow(p) || p.inventory.removeAt(ammoSlot, 1)))) {
        this.emitToast(`${getItemDefinition(weapon.ammoId).displayName}이 부족합니다!`, p.id);
        p.attackCooldownTimer = 0.35;
        return;
      }
      p.attackCooldownTimer = weapon.cooldown;
      this.wearHeld(p, weapon);
      if (arrow) weapon = withArrow(weapon, arrow);
      const pellets = Math.max(1, weapon.pelletCount ?? 1);
      const spread = weapon.spreadRad ?? 0;
      // 연달아 쏘기: 곁으로 약한 화살 두 발이 더 나간다.
      const volley = arrow && this.hasUnlock('ranged', ARROW_FX.VOLLEY_AT, p.id) ? [-ARROW_FX.SPREAD, ARROW_FX.SPREAD] : [];
      for (let i = 0; i < pellets + volley.length; i++) {
        const offset = i >= pellets ? volley[i - pellets]! : pellets === 1 ? 0 : (i / (pellets - 1) - 0.5) * spread;
        this.spawnProjectile(
          'player',
          p.x,
          p.y,
          p.layer,
          angle + offset,
          weapon.projectileSpeed,
          i >= pellets ? weapon.damage * ARROW_FX.VOLLEY : weapon.damage,
          weapon.knockback,
          weapon.range,
          weapon.color,
          undefined,
          p.id,
          i === 0,
          weapon.id,
          weapon.burst,
          weapon.armorPierce,
        );
        const shot = this.projectiles[this.projectiles.length - 1]!;
        if (weapon.through) { shot.pierce = weapon.through; shot.hitIds = []; }
        if (arrow && this.hasUnlock('ranged', ARROW_FX.PIERCE_AT, p.id)) { shot.pierce = (shot.pierce ?? 0) + 1; shot.hitIds ??= []; }
        if (arrow && this.hasUnlock('ranged', ARROW_FX.SLOW_AT, p.id)) shot.chill = Math.max(shot.chill ?? 0, ARROW_FX.SLOW_SECONDS);
        if (weapon.onHit) shot.onHit = pellets === 1 ? weapon.onHit : { ...weapon.onHit, ...(weapon.onHit.leech ? { leech: weapon.onHit.leech / pellets } : {}) };
        if (weapon.chain && i === 0) shot.chain = weapon.chain;
      }
      return;
    }
  }

  protected spawnProjectile(
    source: 'player' | 'turret',
    x: number,
    y: number,
    layer: number,
    angleRad: number,
    speed: number,
    damage: number,
    knockback: number,
    range: number,
    color: string,
    turretCoord?: TileCoord,
    ownerPlayerId?: string,
    emitSound = true,
    weaponId?: string,
    burst?: ProjectileEntity['burst'],
    armorPierce = false,
  ): void {
    this.projectiles.push({
      ...(burst ? { burst } : {}),
      ...(armorPierce ? { armorPierce } : {}),
      ...(this.hasCard('pierce') ? { pierce: CARD_FX.PIERCE, hitIds: [] } : {}),
      ...(weaponId === 'bow' || weaponId === 'burst_rifle' ? { rifle: true } : {}),
      id: this.nextEntityId++,
      source,
      x: x + Math.cos(angleRad) * 0.45,
      y: y + Math.sin(angleRad) * 0.45,
      layer,
      vx: Math.cos(angleRad) * speed,
      vy: Math.sin(angleRad) * speed,
      damage,
      knockback,
      remainingDistance: range,
      color,
      ownerPlayerId,
    });
    if (emitSound) {
      this.addSignalNoise({ x: Math.floor(x), y: Math.floor(y), layer }, source === 'turret' ? 1 : 2.4);
      const ev: ShotEvent = {
        source,
        x,
        y,
        angleRad,
        ...(turretCoord ? { turretCoord } : {}),
        ...(weaponId ? { weaponId } : {}),
      };
      for (const listener of this.shotListeners) {
        listener(ev);
      }
    }
  }

  protected tickProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const stepX = p.vx * dt;
      const stepY = p.vy * dt;
      p.x += stepX;
      p.y += stepY;
      p.remainingDistance -= Math.hypot(stepX, stepY);

      if (p.lobbed) {
        if (p.remainingDistance > 0) continue;
        for (const e of this.enemies.filter((o) => o.layer === p.layer && !o.burrowed && Math.hypot(o.x - p.x, o.y - p.y) <= (p.splash ?? 0))) {
          this.damageEnemy(e, Math.round(p.damage * (e.kind === 'flyer' ? p.flyerMult ?? 1 : 1)), 0, 0, p.armorPierce);
        }
        for (const n of this.nests.filter((o) => o.layer === p.layer && Math.hypot(o.x - p.x, o.y - p.y) <= (p.splash ?? 0))) this.damageNest(n, p.damage, null);
        for (const l of this.explosionListeners) l({ x: p.x, y: p.y, radius: p.splash ?? 1 });
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.remainingDistance <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const tc = { x: Math.floor(p.x), y: Math.floor(p.y), layer: p.layer };
      const tile = this.world.getTile(tc);
      if (
        tile.object !== TileObjectType.None &&
        tile.object !== TileObjectType.AlienGrass &&
        tile.object !== TileObjectType.Torch &&
        !isPlayerBuiltStructure(tile.object)
      ) {
        this.projectiles.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (e.burrowed || p.hitIds?.includes(e.id)) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const r = e.radius + 0.22;
        if (dx * dx + dy * dy <= r * r) {
          const speed = Math.max(0.01, Math.hypot(p.vx, p.vy));
          const flying = (other: EnemyEntity): number => other.kind === 'flyer' ? p.flyerMult ?? 1 : 1;
          const near = p.splash ? this.enemies.filter((o) => o !== e && o.layer === p.layer && !o.burrowed && Math.hypot(o.x - e.x, o.y - e.y) <= p.splash!) : [];
          for (const hurt of [e, ...near]) {
            if (p.burn) hurt.burnSeconds = Math.max(hurt.burnSeconds ?? 0, p.burn);
            if (p.chill) hurt.chillSeconds = Math.max(hurt.chillSeconds ?? 0, p.chill);
          }
          this.shooting = p.source === 'player';
          if (p.source === 'player') for (const other of near) other.lastBy = p.ownerPlayerId;
          for (const other of near) this.damageEnemy(other, Math.round(p.damage * flying(other)), 0, 0, false, undefined, p.source === 'player');
          if (p.source === 'player') { e.lastBy = p.ownerPlayerId; e.how = p.burst ? 'blast' : 'shot'; }
          this.damageEnemy(e, this.critical(p.onHit) * Math.round(p.damage * flying(e) * (p.rifle && e.leader && this.hasCard('marksman') ? CARD_FX.MARKSMAN_DAMAGE : 1)), (p.vx / speed) * p.knockback, (p.vy / speed) * p.knockback, p.armorPierce, undefined, p.source === 'player');
          const owner = p.ownerPlayerId ? this.players.get(p.ownerPlayerId) : undefined;
          if (p.onHit) this.applyOnHit(owner, e, p.onHit);
          if (p.chain) this.chainLightning([e], p.chain);
          if (p.burst) this.burstAt(p.x, p.y, p.layer, p.burst, e.id);
          this.shooting = false;
          if (this.hasCard('fire')) e.burnSeconds = Math.max(e.burnSeconds ?? 0, CARD_FX.BURN_SECONDS);
          if (this.hasCard('frost')) e.chillSeconds = Math.max(e.chillSeconds ?? 0, CARD_FX.FROST_SECONDS);
          if (p.source === 'turret' && this.hasCard('chain')) this.chainLightning([e], { ...CARD_FX.CHAIN, damage: Math.round(p.damage * CARD_FX.CHAIN.share) });
          hit = !p.pierce;
          if (p.pierce) { p.pierce -= 1; p.hitIds!.push(e.id); }
          break;
        }
      }
      if (!hit) {
        for (let j = this.nests.length - 1; j >= 0; j--) {
          const n = this.nests[j];
          if (n.layer !== p.layer) continue;
          const dx = n.x - p.x;
          const dy = n.y - p.y;
          const r = n.radius + 0.22;
          if (dx * dx + dy * dy <= r * r) {
            const attacker = p.ownerPlayerId ? this.players.get(p.ownerPlayerId) ?? null : null;
            this.damageNest(n, p.damage, attacker);
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  protected tickGrenades(dt: number): void {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuseTimer -= dt;
      const progress = Math.min(1, 1 - g.fuseTimer / g.maxFuse);
      g.x = g.startX + (g.targetX - g.startX) * progress;
      g.y = g.startY + (g.targetY - g.startY) * progress;

      if (g.fuseTimer <= 0) {
        if (g.safe) {
          if (g.burn) {
            for (const e of this.enemies) {
              if (e.layer === g.layer && !e.burrowed && Math.hypot(e.x - g.targetX, e.y - g.targetY) <= g.blastRadius) e.burnSeconds = Math.max(e.burnSeconds ?? 0, g.burn);
            }
          }
          this.burstAt(g.targetX, g.targetY, g.layer, { radius: g.blastRadius, damage: g.damage }, -1);
        } else this.detonateBlast(g.targetX, g.targetY, g.layer, g.damage, g.blastRadius, g.knockback, g.ownerPlayerId);
        this.grenades.splice(i, 1);
      }
    }
  }

  protected tickMines(dt: number): void {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      if (!m.armed) {
        m.armTimer = Math.max(0, m.armTimer - dt);
        if (m.armTimer <= 0) {
          m.armed = true;
        }
        continue;
      }
      let triggered = false;
      for (const e of this.enemies) {
        if (e.layer !== m.layer || e.burrowed || e.kind === 'flyer') continue;
        const r = m.triggerRadius + e.radius;
        const dx = e.x - m.x;
        const dy = e.y - m.y;
        if (dx * dx + dy * dy <= r * r) {
          triggered = true;
          break;
        }
      }
      if (triggered) {
        this.detonateBlast(m.x, m.y, m.layer, m.damage, m.blastRadius, m.knockback, m.ownerPlayerId);
        if (this.hasCard('rearm') && !m.rearmed) Object.assign(m, { rearmed: true, armed: false, armTimer: CARD_FX.REARM_SECONDS });
        else this.mines.splice(i, 1);
      }
    }
  }

  protected detonateBlast(
    tx: number,
    ty: number,
    layer: number,
    damage: number,
    blastRadius: number,
    knockback: number,
    ownerPlayerId?: string,
  ): void {
    const rSq = blastRadius * blastRadius;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dx = e.x - tx;
      const dy = e.y - ty;
      const dSq = dx * dx + dy * dy;
      if (dSq <= rSq) {
        if (e.burrowed) e.burrowed = false;
        const dist = Math.max(0.01, Math.sqrt(dSq));
        e.lastBy = ownerPlayerId;
        e.how = 'blast';
        this.damageEnemy(e, damage, (dx / dist) * knockback, (dy / dist) * knockback, true, undefined, true);
      }
    }

    // 폭발은 독구름을 흩어 버린다.
    for (let i = this.sporeClouds.length - 1; i >= 0; i--) {
      const c = this.sporeClouds[i]!;
      if (c.fly <= 0 && c.layer === layer && Math.hypot(c.x - tx, c.y - ty) <= blastRadius) this.sporeClouds.splice(i, 1);
    }

    const attacker = ownerPlayerId ? this.players.get(ownerPlayerId) ?? null : null;
    for (let i = this.nests.length - 1; i >= 0; i--) {
      const n = this.nests[i];
      if (n.layer !== layer) continue;
      const dx = n.x - tx;
      const dy = n.y - ty;
      const maxR = blastRadius + n.radius;
      if (dx * dx + dy * dy <= maxR * maxR) {
        this.damageNest(n, damage, attacker);
      }
    }

    // v0.5 §4-4: Explosives & traps inflict friendly/environmental damage on ALL connected players inside blast
    const friendlyDmg = Math.round(damage * 0.45);
    for (const pl of this.getConnectedPlayers()) {
      if (!pl.isAlive || pl.layer !== layer) continue;
      const pdx = pl.x - tx;
      const pdy = pl.y - ty;
      if (pdx * pdx + pdy * pdy <= rSq) {
        this.damagePlayer(friendlyDmg, pl.id);
      }
    }

    const ev: ExplosionEvent = { x: tx, y: ty, radius: blastRadius };
    for (const listener of this.explosionListeners) {
      listener(ev);
    }
  }

  /** 맞은 적들에서 가까운 다른 적으로 번개가 튄다. */
  protected chainLightning(struck: readonly EnemyEntity[], chain: { targets: number; radius: number; damage: number; burn?: number }): void {
    const from = struck[0]!;
    const near = this.enemies
      .filter((e) => !e.burrowed && e.layer === from.layer && !struck.includes(e) && Math.hypot(e.x - from.x, e.y - from.y) <= chain.radius)
      .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))
      .slice(0, chain.targets);
    for (const e of near) {
      if (chain.burn) e.burnSeconds = Math.max(e.burnSeconds ?? 0, chain.burn);
      this.damageEnemy(e, chain.damage, 0, 0, true, { x: from.x, y: from.y }, true);
    }
  }

  protected burstAt(x: number, y: number, layer: number, burst: { radius: number; damage: number }, skipId: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!;
      const d = Math.hypot(e.x - x, e.y - y);
      if (e.id === skipId || e.layer !== layer || e.burrowed || d > burst.radius) continue;
      this.damageEnemy(e, burst.damage, ((e.x - x) / Math.max(0.01, d)) * 2, ((e.y - y) / Math.max(0.01, d)) * 2, true, undefined, true);
    }
    for (const l of this.explosionListeners) l({ x, y, radius: burst.radius });
  }

  /** pierce: 폭발·감전처럼 방향이 없어 중장갑의 앞판이 막지 못하는 피해. */
  /** 구르는 도중에 공격이 스치면 다음 공격이 세지고 구르기가 빨리 돌아온다. 한 번 구를 때 한 번. */
  protected dodged(p: PlayerState): void {
    if (!p.isAlive || !p.isDashing || p.perfectSeconds > 0) return;
    p.perfectSeconds = DODGE.SECONDS;
    p.dashCooldownTimer *= DODGE.COOLDOWN;
    this.emitToast('아슬아슬! 다음 공격이 훨씬 세져요', p.id);
  }

  protected damageEnemy(enemy: EnemyEntity, rawDamage: number, kx: number, ky: number, pierce = false, arcFrom?: { x: number; y: number }, hunter = false): void {
    enemy.hunted = hunter;
    if (enemy.wild) enemy.angrySeconds = WILD.ANGRY_SECONDS;
    if (enemy.bossPhase === 'stun') rawDamage = Math.round(rawDamage * BOSS.STUN_HURT);
    if (enemy.bossPhase === 'land') rawDamage = Math.round(rawDamage * BOSS.LAND_HURT);
    const boost = (this.hasCard('black') ? CARD_FX.BLACK_DAMAGE : 1) * (this.lastStand ? CARD_FX.LAST_STAND_DAMAGE : 1)
      * (enemy.markSeconds ? CARD_FX.MARK_DAMAGE : 1) * (enemy.hp >= enemy.maxHp && this.hasCard('firstshot') ? CARD_FX.FIRST_SHOT : 1);
    if (boost !== 1) rawDamage = Math.round(rawDamage * boost);
    const push = Math.hypot(kx, ky);
    const stone = enemy.bossPattern === 'colossus';
    const plated = enemy.kind === 'tank' || enemy.kind === 'rockback';
    const blocked = (plated || stone) && !pierce && push > 0 &&
      (kx * Math.cos(enemy.heading ?? 0) + ky * Math.sin(enemy.heading ?? 0)) / push < -0.35;
    if (plated) { kx *= 0.25; ky *= 0.25; }
    const damage = blocked || enemy.modifiers?.includes('armored')
      ? Math.max(1, Math.round(rawDamage * (blocked ? (stone ? BOSS.COLOSSUS_FRONT : BALANCE.TANK_FRONT_DAMAGE_MULT) : 1) * (enemy.modifiers?.includes('armored') ? BALANCE.NEST_MOD_ARMORED_DAMAGE_MULT : 1)))
      : rawDamage;
    const fighter = hunter && enemy.lastBy ? this.players.get(enemy.lastBy) : undefined;
    if (fighter) this.train(fighter, this.shooting ? 'ranged' : 'melee', Math.min(damage, Math.max(0, enemy.hp)) * STAT_XP.DAMAGE);
    enemy.hp -= damage;
    if (!enemy.leader && !enemy.den && !enemy.hive && !enemy.warden && enemy.hp > 0 && enemy.hp < enemy.maxHp * CARD_FX.EXECUTE_BELOW && this.hasCard('execute')) enemy.hp = 0;
    enemy.hurtFlashTimer = 0.16;
    enemy.lastDamagedTimer = BALANCE.NEST_REGEN_DELAY_SECONDS;
    enemy.vx += kx;
    enemy.vy += ky;
    let killed = false;
    if (enemy.hp <= 0) {
      const idx = this.enemies.indexOf(enemy);
      if (idx !== -1) {
        this.enemies.splice(idx, 1);
        if (!enemy.wild) { this.stats.enemiesKilled += 1; this.threat.addActivity(0.1); }
        const killer = !enemy.wild && enemy.hunted && enemy.lastBy ? this.players.get(enemy.lastBy)?.name : undefined;
        if (killer && this.nights) (this.nights.tally ??= {})[killer] = (this.nights.tally[killer] ?? 0) + 1;
        this.learnFight(enemy, fighter);
        if (fighter) this.train(fighter, this.shooting ? 'ranged' : 'melee', enemy.boss || enemy.den || enemy.hive || enemy.warden || enemy.leader ? STAT_XP.KILL_BIG : enemy.wild ? STAT_XP.KILL_WILD : STAT_XP.KILL);
        killed = true;
        // 둥지 여왕은 심장이 바로 창고로 간다. 모체의 전용 재료는 나오지 않는다.
        if (!enemy.hive && (enemy.hunted || enemy.boss || enemy.den)) this.leaveCarcass(enemy);
        if (enemy.den) this.clearDen();
        if (enemy.warden) this.clearWarden(enemy);
        if (enemy.hive) this.clearHive();
        if (enemy.kind === 'spore') this.addSporeCloud(enemy, enemy.x, enemy.y, 0, BALANCE.SPORE_DEATH_CLOUD_SECONDS);
        if (enemy.leader) {
          this.dropBags.push({ id: this.nextEntityId++, x: enemy.x, y: enemy.y, layer: enemy.layer,
            items: [{ id: ItemId.MechanicalPart, count: SIEGE_LEADER.REWARD_PARTS }, { id: ItemId.NestCrystal, count: 1 }] });
          this.emitToast(enemy.boss ? `${withParticle(BOSS_NAMES[enemy.boss], '을', '를')} 쓰러뜨렸어요! 사체를 우클릭해 채집하세요.` : '공성 대장을 쓰러뜨렸어요! 괴수 핵과 기계 부품을 떨어뜨렸어요.');
        }
      }
    }
    const ev: EnemyDamagedEvent = {
      enemyId: enemy.id,
      x: enemy.x,
      y: enemy.y,
      damage,
      killed,
      remainingHp: Math.max(0, enemy.hp),
      ...(blocked ? { blocked } : {}),
      ...(arcFrom ? { arcFrom } : {}),
    };
    for (const l of this.enemyDamagedListeners) l(ev);
  }
}
