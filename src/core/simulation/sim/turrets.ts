import { FOCUS_FX } from '../focus';
import { RESEARCH_EFFECT } from '../research';
import { OUTPOST, isFort } from '../outposts';
import { TURRET_SPECIALS, AMMO, ROUND_KINDS, TURRET_STATS, levelScale, type TurretKind, DEFENSE, buildingFor } from '../build';
import { CROPS } from '../farming';
import { BALANCE } from '../../config/balance';
import { ItemId } from '../../items/itemTypes';
import { tileKey, type TileCoord } from '../../world/coords';
import { TileObjectType } from '../../world/types';
import { BUILD_FX } from '../skills';
import type { EnemyEntity, ProjectileEntity } from '../entities';
import { PlayerState } from '../playerState';
import { CARD_FX } from '../dawnCards';
import { angleDiff } from './shared';
import { SimNests } from './nests';

/** 포탑·함정·보호막 같은 방어 설비. */
export abstract class SimTurrets extends SimNests {
  // 뒤 묶음이 채우는 것
  protected abstract spawnProjectile(source: 'player' | 'turret', x: number, y: number, layer: number, angleRad: number, speed: number, damage: number, knockback: number, range: number, color: string, turretCoord?: TileCoord, ownerPlayerId?: string, emitSound?: boolean, weaponId?: string, burst?: ProjectileEntity['burst'], armorPierce?: boolean): void;

  protected tickElectricalDefenses(dt: number): void {
    for (const n of this.power.nodes.values()) {
      if (n.kind !== 'fence' && n.kind !== 'coil') continue;
      n.pulseCooldown = Math.max(0, (n.pulseCooldown ?? 0) - dt);
      if (n.pulseCooldown > 0 || this.power.satisfactionOf(n.id) < .999) continue;
      if (this.nights && !this.isLinked({ x: Math.floor(n.x), y: Math.floor(n.y), layer: Number(n.id.split(',')[2]) })) continue;
      const coil = n.kind === 'coil';
      const layer = Number(n.id.split(',')[2]);
      const radius = coil ? BALANCE.COIL_SHOCK_RADIUS : BALANCE.FENCE_SHOCK_RADIUS;
      const targets = this.enemies.filter((e) => e.layer === layer && !e.burrowed && !e.wild && (coil || e.kind !== 'flyer') && Math.hypot(n.x - e.x, n.y - e.y) <= radius + (coil ? 0 : e.radius));
      if (!targets.length) continue;
      n.pulseCooldown = coil ? BALANCE.COIL_SHOCK_COOLDOWN : BALANCE.FENCE_SHOCK_COOLDOWN;
      for (const e of targets) {
        e.shockSeconds = coil ? 1 : 1.3;
        e.shockStun = coil;
        this.damageEnemy(e, coil ? BALANCE.COIL_SHOCK_DAMAGE : BALANCE.FENCE_SHOCK_DAMAGE, 0, 0);
      }
      if (coil) {
        for (const p of this.getConnectedPlayers()) if (p.layer === layer && Math.hypot(n.x - p.x, n.y - p.y) <= radius) this.damagePlayer(BALANCE.COIL_FRIENDLY_DAMAGE, p.id);
        for (const l of this.explosionListeners) l({ x: n.x, y: n.y, radius });
      }
    }
  }
  public get turretRange(): number {
    return BALANCE.TURRET_RANGE * (this.hasCard('tower') ? CARD_FX.TOWER_RANGE : 1) * (this.hasCard('glass') ? CARD_FX.GLASS_RANGE : 1);
  }

  protected turretInterval(): number {
    return BALANCE.TURRET_FIRE_INTERVAL * (this.hasCard('twin') ? CARD_FX.TWIN_INTERVAL : 1) * (this.hasCard('glass') ? CARD_FX.GLASS_INTERVAL : 1);
  }

  protected turretDamage(coord: TileCoord): number {
    const post = this.outpostAt(coord);
    let damage = BALANCE.TURRET_DAMAGE * (post && isFort(post) ? OUTPOST.FORT_DAMAGE : 1) * (this.hasCard('overcharge') ? CARD_FX.OVERCHARGE_DAMAGE : 1) * (this.researched('turret_tune') ? RESEARCH_EFFECT.TURRET : 1);
    const stance = this.nights?.stance;
    if (this.hasCard('oneleg') && typeof stance === 'number' && this.coreCoord) {
      const gap = Math.abs(angleDiff(Math.atan2(coord.y - this.coreCoord.y, coord.x - this.coreCoord.x), stance));
      damage *= gap <= Math.PI / 4 ? CARD_FX.ONE_LEG_FRONT : gap >= (Math.PI * 3) / 4 ? CARD_FX.ONE_LEG_BACK : 1;
    }
    return damage;
  }

  /** 가끔 탄약을 아끼는 카드. */
  protected savesAmmo(): boolean { return this.hasCard('recycle') && this.nestRand(this.nextEntityId, 911) < CARD_FX.RECYCLE_CHANCE; }

  protected dropBomb(p: PlayerState): void {
    const { radius, damage, fuse } = CARD_FX.BOMB;
    this.grenades.push({ id: this.nextEntityId++, x: p.x, y: p.y, layer: p.layer, startX: p.x, startY: p.y, targetX: p.x, targetY: p.y,
      fuseTimer: fuse, maxFuse: fuse, damage, blastRadius: radius, knockback: 2, ownerPlayerId: p.id, safe: true });
  }

  /** 미끼 인형 카드가 있으면 전기 없이도 켜져 있다. */
  protected isDecoyOn(key: string): boolean {
    return this.hasCard('decoy') || this.power.satisfactionOf(key) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION;
  }

  /** 끈끈이 바닥이 붙는 함정 자리. */
  protected stickySpots(): Array<{ x: number; y: number; layer: number }> {
    if (!this.hasCard('sticky')) return [];
    const spots: Array<{ x: number; y: number; layer: number }> = this.mines.map((m) => ({ x: m.x, y: m.y, layer: m.layer }));
    for (const n of this.power.nodes.values()) if (n.kind === 'fence' || n.kind === 'coil') spots.push({ x: n.x, y: n.y, layer: Number(n.id.split(',')[2]) });
    return spots;
  }

  /** 불타는 적에게 1초마다 피해를 주고, 표시와 냉기를 줄인다. */
  protected tickAfflictions(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!;
      if (e.markSeconds) e.markSeconds = Math.max(0, e.markSeconds - dt);
      if (e.chillSeconds) e.chillSeconds = Math.max(0, e.chillSeconds - dt);
      if (e.poisonSeconds) {
        e.poisonTick = (e.poisonTick ?? 1) - dt;
        e.poisonSeconds = Math.max(0, e.poisonSeconds - dt);
        if (e.poisonTick <= 0 || e.poisonSeconds === 0) {
          e.poisonTick = 1;
          this.damageEnemy(e, Math.round(e.poisonDps ?? 0), 0, 0, true, undefined, !!e.hunted);
          if (e.hp <= 0) continue;
        }
      }
      if (!e.burnSeconds) continue;
      e.burnTick = (e.burnTick ?? 1) - dt;
      e.burnSeconds = Math.max(0, e.burnSeconds - dt);
      if (e.burnTick > 0 && e.burnSeconds > 0) continue;
      e.burnTick = 1;
      this.damageEnemy(e, CARD_FX.BURN_DPS, 0, 0, true, undefined, !!e.hunted);
    }
  }
  public get turretWatts(): number { return BALANCE.POWER_TURRET_WATTS * (this.hasCard('overcharge') ? CARD_FX.OVERCHARGE_WATTS : 1); }

  /** 이 자리 포탑의 사거리. */
  public turretRangeAt(coord: TileCoord): number {
    const mod = this.buildingMod(coord), kind = mod?.kind;
    return this.turretRange * (mod?.special ? TURRET_SPECIALS[mod.special].range ?? 1 : 1) * (kind && kind in TURRET_STATS ? TURRET_STATS[kind as TurretKind].range / TURRET_STATS.arrow.range : 1)
      + (this.watchedBy(coord) ? DEFENSE.WATCH_RANGE : 0);
  }

  /** 방어 특화 4단계: 밤마다 한 번, 적이 몰리거나 코어가 많이 다치면 둘레를 밀쳐 낸다. */
  protected coreWave(): void {
    const n = this.nights, core = this.coreCoord, { WAVE } = FOCUS_FX;
    if (!n?.started || n.waved || !core || !this.coreState || this.focusRank('defense') < 4) return;
    const x = core.x + 0.5, y = core.y + 0.5;
    const near = this.enemies.map((e) => ({ e, far: Math.hypot(e.x - x, e.y - y) })).filter(({ e, far }) => e.layer === core.layer && !e.burrowed && !e.wild && far <= WAVE.RADIUS);
    if (!near.length || (near.filter(({ far }) => far <= WAVE.NEAR).length < WAVE.ENEMIES && this.coreState.hp >= this.coreState.maxHp * WAVE.HP)) return;
    n.waved = true;
    for (const { e, far } of near) this.damageEnemy(e, WAVE.DAMAGE, ((e.x - x) / Math.max(0.01, far)) * WAVE.PUSH, ((e.y - y) / Math.max(0.01, far)) * WAVE.PUSH, true, undefined, true);
    for (const l of this.explosionListeners) l({ x, y, radius: WAVE.RADIUS });
    this.emitToast('코어가 충격파로 적을 밀쳐 냈어요! 오늘 밤은 다시 쓸 수 없어요.');
  }

  /** 방어 특화 1단계: 코어가 가장 가까운 적을 스스로 쏜다. 탄약도 연결기도 쓰지 않는다. */
  protected tickCoreGun(dt: number): void {
    this.coreWave();
    this.coreGunTimer = Math.max(0, this.coreGunTimer - dt);
    const core = this.coreCoord;
    if (!core || this.coreGunTimer > 0 || !this.focusRank('defense')) return;
    const x = core.x + 0.5, y = core.y + 0.5;
    let near: number = FOCUS_FX.GUN_RANGE, target: { x: number; y: number } | null = null;
    for (const e of this.enemies) {
      const far = Math.hypot(e.x - x, e.y - y);
      if (e.layer === core.layer && !e.burrowed && !e.wild && far <= near) { near = far; target = e; }
    }
    if (!target) return;
    this.coreGunTimer = FOCUS_FX.GUN_SECONDS;
    this.spawnProjectile('turret', x, y, core.layer, Math.atan2(target.y - y, target.x - x), BALANCE.TURRET_PROJECTILE_SPEED, Math.round(this.turretDamage(core) * FOCUS_FX.GUN_DAMAGE), 1.4, FOCUS_FX.GUN_RANGE + 1.5, '#7fe8ff', core);
  }

  protected tickTurrets(dt: number): void {
    if (!this.turrets.size) return;
    const hubs = this.connectorHubs();
    const full = this.overloadedTurrets(hubs);
    let depots: Map<string, { at: TileCoord; hubs?: ReturnType<SimTurrets['ammoHubs']> }> | undefined;
    for (const t of this.turrets.values()) {
      if (!this.isLinked(t.coord, hubs) || full.has(tileKey(t.coord))) { t.targetEnemyId = null; continue; }

      if (t.fireTimer > 0) {
        t.fireTimer = Math.max(0, t.fireTimer - dt);
      }

      const powerSat = this.power.satisfactionOf(tileKey(t.coord));
      if (powerSat < BALANCE.POWER_MIN_OPERATING_SATISFACTION) {
        // 전력이 없으면 조준도 사격도 하지 않는다 (v0.5 §4-5: 포탑은 전력 + 탄약)
        t.targetEnemyId = null;
        continue;
      }

      const mod = this.buildingMod(t.coord);
      const kind = mod?.kind && mod.kind in TURRET_STATS ? mod.kind as TurretKind : 'arrow';
      const stats = TURRET_STATS[kind], special = mod?.special && TURRET_SPECIALS[mod.special];
      const wait = (this.turretInterval() * (stats.interval / TURRET_STATS.arrow.interval) * (special?.pace ?? 1)) / Math.min(1, powerSat);
      const scale = levelScale(mod?.level) * (special?.damage ?? 1);
      const range = this.turretRangeAt(t.coord);
      const { x: tx, y: ty } = this.buildingCenter(t.coord);
      let target: { id: number; x: number; y: number } | null = null;
      let bestDistSq = range * range;
      let toughest = -1;
      for (const e of this.enemies) {
        if (e.layer !== t.coord.layer || e.burrowed || e.wild) continue;
        const dx = e.x - tx;
        const dy = e.y - ty;
        const dSq = dx * dx + dy * dy;
        if (kind === 'mortar') {
          if (dSq > range * range || dSq < DEFENSE.MORTAR_MIN ** 2) continue;
          // 가장 많이 뭉친 곳. 좀비 새는 덜 친다.
          const crowd = this.enemies.reduce((sum, o) => sum + (o.layer === e.layer && !o.burrowed && Math.hypot(o.x - e.x, o.y - e.y) <= stats.splash! ? (o.kind === 'flyer' ? stats.flyerMult! : 1) : 0), 0);
          if (crowd > toughest) { toughest = crowd; target = e; }
        } else if (kind === 'sniper' || kind === 'laser') {
          // 저격은 대장, 그다음 가장 튼튼한 적을 고른다.
          const weight = e.leader ? Infinity : e.maxHp;
          if (dSq <= range * range && weight > toughest) { toughest = weight; target = e; }
        } else if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          target = e;
        }
      }
      if (!target) {
        for (const n of this.nests) {
          if (n.layer !== t.coord.layer) continue;
          const dx = n.x - tx;
          const dy = n.y - ty;
          const dSq = dx * dx + dy * dy;
          if (dSq <= bestDistSq && !(kind === 'mortar' && dSq < DEFENSE.MORTAR_MIN ** 2)) {
            bestDistSq = dSq;
            target = n;
          }
        }
      }

      if (target) {
        t.targetEnemyId = target.id;
        t.aimAngleRad = Math.atan2(target.y - ty, target.x - tx);
        if (t.fireTimer <= 0 && kind === 'steam') {
          t.fireTimer = wait;
          this.blowSteam(t.coord, t.aimAngleRad, range, scale);
        }
        if (t.fireTimer <= 0) {
          t.fireTimer = wait;
          const usesAmmo = !!this.nights && kind !== 'laser' && kind !== 'steam';
          if (usesAmmo) depots ??= new Map(this.ammoDepots().map((at) => [this.ammoArea(at), { at }]));
          const depot = usesAmmo ? depots?.get(this.ammoArea(t.coord)) : undefined;
          const network = depot && (depot.hubs ??= this.ammoHubs(depot.at));
          const rounds = depot && depot.at.layer === t.coord.layer && network?.length && this.isLinked(depot.at, network) && this.isLinked(t.coord, network)
            ? this.buildingMod(depot.at)?.rounds : undefined;
          const shot = rounds && ROUND_KINDS.find((type) => (rounds[type] ?? 0) > 0);
          if (kind === 'laser') {
            t.ramp = t.rampTarget === target.id ? (t.ramp ?? 0) + 1 : 0;
            t.rampTarget = target.id;
          }
          const ramp = kind === 'laser' ? Math.min(DEFENSE.LASER_MAX, 1 + (t.ramp ?? 0) * DEFENSE.LASER_RAMP) : 1;
          if (shot && !this.savesAmmo()) rounds![shot]!--;
          this.spawnProjectile(
            'turret',
            tx,
            ty,
            t.coord.layer,
            t.aimAngleRad,
            BALANCE.TURRET_PROJECTILE_SPEED * (kind === 'sniper' || kind === 'laser' ? 2 : 1),
            Math.round(this.turretDamage(t.coord) * (stats.damage / TURRET_STATS.arrow.damage) * scale * (this.world.getTile(t.coord).tuned ? BUILD_FX.TURRET : 1) * (shot === 'pierce' ? AMMO.PIERCE_DAMAGE : usesAmmo && !shot ? AMMO.DRY_DAMAGE : 1) * (kind === 'cannon' && this.researched('cannon') ? RESEARCH_EFFECT.CANNON : 1) * ramp),
            1.4,
            range + 1.5,
            stats.color,
            t.coord,
          );
          Object.assign(this.projectiles[this.projectiles.length - 1]!, {
            splash: stats.splash,
            burn: shot === 'flame' ? Math.max(stats.burn ?? 0, AMMO.BURN) : stats.burn,
            chill: shot === 'frost' ? Math.max(stats.chill ?? 0, AMMO.CHILL) : stats.chill,
            armorPierce: shot === 'pierce' || stats.armorPierce,
            flyerMult: stats.flyerMult,
          });
          if (kind === 'mortar') {
            // 총구에서 노린 자리까지만 날아간다.
            const shell = this.projectiles[this.projectiles.length - 1]!;
            shell.lobbed = true;
            shell.remainingDistance = Math.hypot(target.x - shell.x, target.y - shell.y);
          }
        }
      } else {
        t.targetEnemyId = null;
      }
    }
  }

  /** 증기 포탑: 앞의 부채꼴을 한꺼번에 뿜어 밀친다. 총알을 먹지 않고 중장갑도 뚫는다. */
  protected blowSteam(coord: TileCoord, angle: number, range: number, scale: number): void {
    const { x, y } = this.buildingCenter(coord), stats = TURRET_STATS.steam;
    const damage = Math.round(this.turretDamage(coord) * (stats.damage / TURRET_STATS.arrow.damage) * scale * (this.world.getTile(coord).tuned ? BUILD_FX.TURRET : 1));
    const inside = (o: { x: number; y: number; layer: number; radius: number }): boolean => o.layer === coord.layer && Math.hypot(o.x - x, o.y - y) <= range + o.radius
      && Math.abs(angleDiff(Math.atan2(o.y - y, o.x - x), angle)) <= DEFENSE.STEAM_ARC / 2;
    for (const listener of this.meleeSwingListeners) listener({ x, y, angleRad: angle, range, arcRad: DEFENSE.STEAM_ARC, kind: 'arc', color: stats.color, skill: 'steam' });
    for (const e of this.enemies.filter((o) => !o.burrowed && !o.wild && !(o.bossPattern === 'storm' && o.bossPhase !== 'land') && inside(o))) {
      const away = Math.atan2(e.y - y, e.x - x);
      e.chillSeconds = Math.max(e.chillSeconds ?? 0, stats.chill ?? 0);
      this.damageEnemy(e, damage, Math.cos(away) * DEFENSE.STEAM_PUSH, Math.sin(away) * DEFENSE.STEAM_PUSH, true);
    }
    for (const n of this.nests.filter(inside)) this.damageNest(n, damage);
  }

  /** 보호막이 지금 켜져 있는지. */
  public get shieldUp(): boolean {
    return this.threat.elapsedActiveTime < (this.nights?.shield?.until ?? 0);
  }

  /** 코어 둘레가 맞으면 이어진 발생기가 잠깐 막는다. */
  protected shieldBlocks(coord: TileCoord): boolean {
    const core = this.coreCoord, n = this.nights;
    if (!n || !core || coord.layer !== core.layer || Math.hypot(coord.x - core.x, coord.y - core.y) > DEFENSE.SHIELD_RADIUS) return false;
    if (this.shieldUp) return true;
    const now = this.threat.elapsedActiveTime;
    if (!this.shielding || now < (n.shield?.ready ?? 0)) return false;
    n.shield = { until: now + DEFENSE.SHIELD_SECONDS, ready: now + DEFENSE.SHIELD_SECONDS + DEFENSE.SHIELD_COOLDOWN };
    this.emitToast(`보호막이 켜졌어요! ${DEFENSE.SHIELD_SECONDS}초 동안 코어 둘레를 막아요.`);
    return true;
  }

  protected tickDefenseBuildings(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!;
      if (e.spikeSeconds) e.spikeSeconds = Math.max(0, e.spikeSeconds - dt);
      if (e.spikeSeconds || this.underfoot(e) !== TileObjectType.SpikeTrap) continue;
      e.spikeSeconds = DEFENSE.SPIKE_SECONDS;
      this.damageEnemy(e, DEFENSE.SPIKE_DAMAGE * (this.groundOf(e).tuned ? BUILD_FX.SPIKE : 1), 0, 0, true);
    }
    this.tickThrowers(dt);
    const time = (this.workSeconds.get('towers') ?? DEFENSE.REPAIR_SECONDS) + dt;
    if (time < DEFENSE.REPAIR_SECONDS) { this.workSeconds.set('towers', time); return; }
    this.workSeconds.set('towers', 0);
    const hubs = this.connectorHubs();
    const built = [...this.world.getModifiedTiles()];
    this.throwers = built.filter((t) => t.newTile.object === TileObjectType.StoneThrower).map((t) => ({ ...t.coord }));
    const linked = (object: TileObjectType) => built.filter((t) => t.newTile.object === object && this.isLinked(t.coord, hubs));
    this.watching = linked(TileObjectType.WatchTower).length > 0;
    this.shielding = linked(TileObjectType.ShieldTower).length > 0;
    // 새로 놓은 텃밭은 곡물부터 키운다.
    for (const t of [...linked(TileObjectType.Planter), ...linked(TileObjectType.MushroomBed), ...linked(TileObjectType.BigGarden)]) {
      const key = tileKey(t.coord), crop = t.newTile.object === TileObjectType.MushroomBed ? ItemId.Spore : ItemId.GrainSeed;
      if (!CROPS[this.planters.get(key)?.crop ?? ItemId.None]) this.planters.set(key, { coord: { ...t.coord }, crop, progress: 0 });
    }
    const towers = linked(TileObjectType.RepairTower);
    if (!towers.length) return;
    for (const { coord, newTile } of built) {
      if (newTile.objectHp <= 0 || newTile.objectHp >= newTile.objectMaxHp || !buildingFor(newTile.object, this.buildingMod(coord)?.kind)) continue;
      if (!towers.some((t) => t.coord.layer === coord.layer && Math.hypot(t.coord.x - coord.x, t.coord.y - coord.y) <= DEFENSE.REPAIR_RADIUS)) continue;
      this.world.setTile(coord, { ...newTile, objectHp: Math.min(newTile.objectMaxHp, newTile.objectHp + DEFENSE.REPAIR_HP) });
    }
  }

  /** 투석 함정: 연결 없이 가장 뭉친 곳에 돌을 던진다. */
  protected tickThrowers(dt: number): void {
    for (const at of this.throwers) {
      const key = `throw:${tileKey(at)}`, left = (this.workSeconds.get(key) ?? 0) - dt;
      this.workSeconds.set(key, Math.max(0, left));
      if (left > 0 || this.world.getTile(at).object !== TileObjectType.StoneThrower) continue;
      const x = at.x + 0.5, y = at.y + 0.5;
      const foes = this.enemies.filter((e) => e.layer === at.layer && !e.burrowed && !e.wild && Math.hypot(e.x - x, e.y - y) <= DEFENSE.THROW_RANGE);
      const crowd = (e: EnemyEntity): number => foes.reduce((sum, o) => sum + (Math.hypot(o.x - e.x, o.y - e.y) <= DEFENSE.THROW_SPLASH ? (o.kind === 'flyer' ? 0.35 : 1) : 0), 0);
      const aim = foes.sort((a, b) => crowd(b) - crowd(a))[0];
      if (!aim) continue;
      this.workSeconds.set(key, DEFENSE.THROW_SECONDS);
      this.spawnProjectile('turret', x, y, at.layer, Math.atan2(aim.y - y, aim.x - x), BALANCE.TURRET_PROJECTILE_SPEED * 0.8, DEFENSE.THROW_DAMAGE, 0, DEFENSE.THROW_RANGE + 1, '#c9b99a', at);
      const stone = this.projectiles[this.projectiles.length - 1]!;
      Object.assign(stone, { lobbed: true, splash: DEFENSE.THROW_SPLASH, flyerMult: 0.35, remainingDistance: Math.hypot(aim.x - stone.x, aim.y - stone.y) });
    }
  }

  /** 땅을 걷는 적이 밟고 있는 것. */
  protected underfoot(e: EnemyEntity): TileObjectType {
    if (e.kind === 'flyer' || e.burrowed) return TileObjectType.None;
    return this.groundOf(e).object;
  }

  protected bogSpeed(e: EnemyEntity): number {
    return this.underfoot(e) !== TileObjectType.StickyBog ? 1 : this.groundOf(e).tuned ? BUILD_FX.BOG : DEFENSE.BOG_SPEED;
  }

  /** 곁에 이어진 감시탑이 있는 포탑은 더 멀리 쏜다. 여러 개여도 한 번만. */
  protected watchedBy(coord: TileCoord): boolean {
    const r = DEFENSE.WATCH_RADIUS;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.hypot(dx, dy) > r) continue;
      const at = { x: coord.x + dx, y: coord.y + dy, layer: coord.layer };
      if (this.world.getTile(at).object === TileObjectType.WatchTower && this.isLinked(at)) return true;
    }
    return false;
  }
}
