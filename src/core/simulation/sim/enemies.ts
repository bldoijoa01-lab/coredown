import { GUARD_FX } from '../skills';
import { BALANCE } from '../../config/balance';
import { ItemId } from '../../items/itemTypes';
import { tileKey, type TileCoord } from '../../world/coords';
import { BiomeType, TileObjectType } from '../../world/types';
import type { EnemyEntity } from '../entities';
import { PlayerState } from '../playerState';
import { CARD_FX } from '../dawnCards';
import { GamePhase, isPlayerBuiltStructure, angleDiff, POWER_SOURCE_KINDS, WALLS } from './shared';
import { SimClimate } from './climate';

/** 적의 움직임과 건물 공격. */
export abstract class SimEnemies extends SimClimate {
  /** 포탑에 탄약을 대는 상자 중 가장 가까운 것. */
  protected findNearestSupplyChest(x: number, y: number, layer: number): TileCoord | null {
    let best: TileCoord | null = null;
    let bestSq = Infinity;
    const radius = BALANCE.TURRET_SUPPLY_RADIUS;
    for (const turret of this.turrets.values()) {
      if (turret.coord.layer !== layer) continue;
      for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
        const c = { x: turret.coord.x + dx, y: turret.coord.y + dy, layer };
        if (this.world.getTile(c).object !== TileObjectType.Chest) continue;
        const d = (c.x + .5 - x) ** 2 + (c.y + .5 - y) ** 2;
        if (d < bestSq) { bestSq = d; best = c; }
      }
    }
    return best;
  }

  protected findNearestInfraTarget(x: number, y: number, layer: number): TileCoord | null {
    let best: TileCoord | null = null;
    let bestSq = Infinity;
    const consider = (c: TileCoord): void => {
      if (c.layer !== layer) return;
      const dx = c.x + 0.5 - x;
      const dy = c.y + 0.5 - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = c;
      }
    };
    for (const g of this.generators.values()) consider(g.coord);
    if (layer < 0) for (const m of this.miners.values()) consider(m.coord);
    for (const c of this.solarPanels.values()) consider(c);
    for (const c of this.geothermalGenerators.values()) consider(c);
    for (const c of this.oxygenGenerators.values()) consider(c);
    for (const a of this.assemblers.values()) consider(a.coord);
    for (const c of this.researchStations.values()) consider(c);
    for (const c of this.vibrationSensors.values()) consider(c);
    for (const c of this.decoyBeacons.values()) consider(c);
    for (const c of this.electricLamps.values()) consider(c);
    for (const t of this.turrets.values()) consider(t.coord);
    for (const f of this.furnaces.values()) consider(f.coord);
    if (this.rocketState) consider(this.rocketState.coord);
    for (const n of this.power.nodes.values()) {
      if (n.kind === 'relay' || n.kind === 'battery') {
        const tc = { x: Math.floor(n.x), y: Math.floor(n.y), layer: 0 };
        if (this.world.getTile(tc).object !== TileObjectType.None) {
          consider(tc);
        }
      }
    }
    if (!best && this.coreCoord && this.coreCoord.layer === layer) {
      return this.coreCoord;
    }
    return best;
  }

  protected tickEnemies(dt: number): void {
    const alivePlayers = this.getConnectedPlayers().filter((pl) => pl.isAlive);
    const night = this.isNight();
    this.tickAfflictions(dt);
    const sticky = this.stickySpots();
    const sight = this.hasCard('dim') ? CARD_FX.DIM_SIGHT : 1;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      e.detectedBySensor = false;
      if (e.hurtFlashTimer > 0) e.hurtFlashTimer = Math.max(0, e.hurtFlashTimer - dt);
      if (e.attackTimer > 0) e.attackTimer = Math.max(0, e.attackTimer - dt);
      if ((e.lastDamagedTimer ?? 0) > 0) {
        e.lastDamagedTimer = Math.max(0, (e.lastDamagedTimer ?? 0) - dt);
      }
      if (e.modifiers?.includes('regenerating') && (e.lastDamagedTimer ?? 0) <= 0 && e.hp < e.maxHp) {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * BALANCE.NEST_MOD_REGEN_PCT_PER_SEC * dt);
      }

      const nocMult = e.modifiers?.includes('nocturnal') && night ? BALANCE.NEST_MOD_NOCTURNAL_MULT : 1.0;
      e.shockSeconds = Math.max(0, (e.shockSeconds ?? 0) - dt);
      if (e.shockSeconds > 0 && e.shockStun) continue;
      const stuck = e.kind !== 'flyer' && !e.burrowed && sticky.some((s) => s.layer === e.layer && Math.hypot(s.x - e.x, s.y - e.y) <= CARD_FX.STICKY_RADIUS);
      const moveSpeed = e.speed * nocMult * (e.shockSeconds > 0 ? .45 : 1) * (e.chillSeconds ? CARD_FX.FROST_SPEED : 1) * (stuck ? CARD_FX.STICKY_SPEED : 1)
        * this.bogSpeed(e);
      const effDamage = Math.max(1, Math.round(e.attackDamage * nocMult));

      if (e.boss) {
        e.vx = e.vy = 0;
        this.tickBoss(e, dt, e.speed * nocMult * (e.chillSeconds ? CARD_FX.FROST_SPEED : 1) * this.bogSpeed(e), Math.max(1, Math.round(e.attackDamage * nocMult)), alivePlayers);
        continue;
      }

      if (!e.burrowed && (Math.abs(e.vx) > 0.01 || Math.abs(e.vy) > 0.01)) {
        const kx = e.vx * dt;
        const ky = e.vy * dt;
        if (!this.overlapsSolid(e.x + kx, e.y, e.radius, e.layer)) e.x += kx;
        if (!this.overlapsSolid(e.x, e.y + ky, e.radius, e.layer)) e.y += ky;
        const damp = Math.exp(-8 * dt);
        e.vx *= damp;
        e.vy *= damp;
      }

      // Stage 7: Vibration sensor checks for burrowed enemies
      let burrowSensorMult = 1.0;
      if (e.burrowed && this.vibrationSensors.size > 0) {
        let minSensorDist = Infinity;
        for (const [key, sc] of this.vibrationSensors) {
          if (sc.layer !== e.layer) continue;
          if (this.power.satisfactionOf(key) < BALANCE.POWER_MIN_OPERATING_SATISFACTION) continue;
          const d = Math.hypot(sc.x + 0.5 - e.x, sc.y + 0.5 - e.y);
          if (d < minSensorDist) minSensorDist = d;
        }
        if (minSensorDist <= BALANCE.VIBRATION_SENSOR_RADIUS) {
          e.detectedBySensor = true;
          burrowSensorMult = BALANCE.VIBRATION_SENSOR_BURROW_SLOW_MULT;
          if (
            minSensorDist <= BALANCE.VIBRATION_SENSOR_FORCE_SURFACE_RADIUS &&
            !this.overlapsSolid(e.x, e.y, e.radius, e.layer)
          ) {
            e.burrowed = false;
          }
        }
      }

      if (e.wild) {
        this.tickAnimal(e, dt, moveSpeed, effDamage, alivePlayers);
        continue;
      }

      if (e.kind === 'flyer' || e.kind === 'tank' || e.kind === 'spore' || e.guardAt) {
        this.tickSpecialEnemy(e, dt, moveSpeed, effDamage, alivePlayers);
        continue;
      }

      // Nest guard patrol AI (stays around home nest unless player enters 9-tile aggro range)
      if (e.nightRoamer) {
        const prey = alivePlayers.filter((p) => p.layer === e.layer && this.world.getTile(p.currentTileCoord).biome !== BiomeType.LandingPlains)
          .reduce<PlayerState | null>((best, p) => {
            const d = Math.hypot(p.x - e.x, p.y - e.y);
            return d < (best ? Math.hypot(best.x - e.x, best.y - e.y) : 8 * sight) ? p : best;
          }, null);
        const angle = prey ? Math.atan2(prey.y - e.y, prey.x - e.x) : this.threat.elapsedActiveTime * .38 + e.id;
        if (prey && Math.hypot(prey.x - e.x, prey.y - e.y) <= BALANCE.CHARGER_ATTACK_RANGE) {
          if (e.attackTimer <= 0) { e.attackTimer = e.attackCooldown; this.damagePlayer(effDamage, prey.id); }
        } else {
          const nx = e.x + Math.cos(angle) * moveSpeed * dt * (prey ? 1 : .35);
          const ny = e.y + Math.sin(angle) * moveSpeed * dt * (prey ? 1 : .35);
          const tc = { x: Math.floor(nx), y: Math.floor(ny), layer: e.layer };
          if (this.world.getTile(tc).biome !== BiomeType.LandingPlains && !this.overlapsSolid(nx, ny, e.radius, e.layer)) { e.x = nx; e.y = ny; e.facingX = Math.cos(angle) >= 0 ? 1 : -1; }
        }
        continue;
      }
      if (e.isNestGuard && e.homeNestId !== null && e.homeNestId !== undefined) {
        const homeNest = this.nests.find((n) => n.id === e.homeNestId) ?? null;
        let guardTarget: PlayerState | null = null;
        let bestSq = (9 * sight) ** 2;
        for (const pl of alivePlayers) {
          if (pl.layer !== e.layer) continue;
          const dSq = (pl.x - e.x) * (pl.x - e.x) + (pl.y - e.y) * (pl.y - e.y);
          if (dSq <= bestSq) {
            bestSq = dSq;
            guardTarget = pl;
          }
        }
        if (guardTarget) {
          if (e.burrowed && bestSq <= BALANCE.BURROWER_EMERGE_RANGE * BALANCE.BURROWER_EMERGE_RANGE) {
            e.burrowed = false;
          }
          const dx = guardTarget.x - e.x;
          const dy = guardTarget.y - e.y;
          const dist = Math.hypot(dx, dy);
          if (dx !== 0) e.facingX = dx > 0 ? 1 : -1;
          if (!e.burrowed && dist <= BALANCE.CHARGER_ATTACK_RANGE) {
            if (e.attackTimer <= 0) {
              e.attackTimer = e.attackCooldown;
              this.damagePlayer(effDamage, guardTarget.id);
            }
          } else if (dist > 0.05) {
            const step = (e.burrowed ? BALANCE.BURROWER_UNDERGROUND_SPEED * burrowSensorMult : moveSpeed) * dt;
            const nx = e.x + (dx / dist) * step;
            const ny = e.y + (dy / dist) * step;
            if (e.burrowed || !this.overlapsSolid(nx, ny, e.radius, e.layer)) {
              e.x = nx;
              e.y = ny;
            }
          }
          continue;
        }
        if (homeNest) {
          const dx = homeNest.x - e.x;
          const dy = homeNest.y - e.y;
          const dist = Math.hypot(dx, dy);
          if (dist > homeNest.radius + 2.8) {
            const step = moveSpeed * 0.65 * dt;
            if (!this.overlapsSolid(e.x + (dx / dist) * step, e.y + (dy / dist) * step, e.radius, e.layer)) {
              e.x += (dx / dist) * step;
              e.y += (dy / dist) * step;
            }
          }
          continue;
        }
      }

      if (e.kind === 'burrower') {
        const infraCoord = (e.raid === 'tunnel' ? this.findNearestSupplyChest(e.x, e.y, e.layer) : null) ?? this.findNearestInfraTarget(e.x, e.y, e.layer);
        // 지하의 땅굴 좀비는 설비가 없으면 승강기로 가고, 닿으면 지상으로 올라온다.
        const shaft = e.layer < 0 ? this.elevator : null;
        if (shaft && Math.hypot(shaft.x + 0.5 - e.x, shaft.y + 1.5 - e.y) < 1.6 && !alivePlayers.some((pl) => pl.layer < 0)) {
          e.layer = 0;
          this.emitToast('⚠ 땅굴 좀비가 승강기를 타고 지상으로 올라왔어요!');
        }
        const unwatched = shaft !== null && !alivePlayers.some((pl) => pl.layer === e.layer);
        const fallback = shaft && e.layer < 0 ? { x: shaft.x, y: shaft.y + 1 } : this.coreCoord;
        const goal = unwatched ? fallback : infraCoord ?? fallback;
        const tx = goal ? goal.x + 0.5 : this.player.x;
        const ty = goal ? goal.y + 0.5 : this.player.y;
        const dx = tx - e.x;
        const dy = ty - e.y;
        const dist = Math.hypot(dx, dy);
        if (dx !== 0) e.facingX = dx > 0 ? 1 : -1;

        if (e.burrowed) {
          if (dist > 0.05) {
            const step = Math.min(dist, BALANCE.BURROWER_UNDERGROUND_SPEED * nocMult * burrowSensorMult * dt);
            e.x += (dx / dist) * step;
            e.y += (dy / dist) * step;
          }
          const nearEnough = dist <= BALANCE.BURROWER_EMERGE_RANGE;
          const openHere = !this.overlapsSolid(e.x, e.y, e.radius, e.layer);
          if ((nearEnough && openHere) || dist <= 1.4) {
            e.burrowed = false;
          }
          continue;
        }

        if (infraCoord && dist <= 1.45) {
          if (e.attackTimer <= 0) {
            e.attackTimer = e.attackCooldown;
            this.enemyAttackStructure(infraCoord, effDamage, e);
          }
          continue;
        }
      } else if (e.kind === 'attracted') {
        let targetNode: { id: string; x: number; y: number; kind: string } | null = null;
        let bestSq = Infinity;
        // Stage 7: Powered Decoy Beacons lure attracted enemies within 16 tiles first
        const lureRSq = BALANCE.DECOY_BEACON_LURE_RADIUS * BALANCE.DECOY_BEACON_LURE_RADIUS;
        for (const [key, dc] of this.decoyBeacons) {
          if (dc.layer !== e.layer) continue;
          if (!this.isDecoyOn(key)) continue;
          const n = this.power.nodes.get(key);
          if (!n) continue;
          const dSq = (n.x - e.x) * (n.x - e.x) + (n.y - e.y) * (n.y - e.y);
          if (dSq <= lureRSq && dSq < bestSq) {
            bestSq = dSq;
            targetNode = n;
          }
        }
        if (!targetNode) {
          bestSq = Infinity;
          for (const n of this.power.nodes.values()) {
            if (n.kind === 'core') continue;
            // 정전 사냥꾼은 발전기·배터리·중계기가 있으면 그것부터 노린다.
            if (e.raid === 'blackout' && !POWER_SOURCE_KINDS.has(n.kind) && [...this.power.nodes.values()].some((o) => POWER_SOURCE_KINDS.has(o.kind))) continue;
            const dSq = (n.x - e.x) * (n.x - e.x) + (n.y - e.y) * (n.y - e.y);
            if (dSq < bestSq) {
              bestSq = dSq;
              targetNode = n;
            }
          }
        }
        if (!targetNode && this.coreCoord) {
          const coreNode = this.power.nodes.get(tileKey(this.coreCoord));
          if (coreNode) targetNode = coreNode;
        }
        if (targetNode) {
          const dx = targetNode.x - e.x;
          const dy = targetNode.y - e.y;
          const dist = Math.hypot(dx, dy);
          if (dx !== 0) e.facingX = dx > 0 ? 1 : -1;
          if (dist <= BALANCE.ATTRACTED_ATTACH_RANGE) {
            e.drainingNodeId = targetNode.id;
            const nodeTile: TileCoord = { x: Math.floor(targetNode.x), y: Math.floor(targetNode.y), layer: e.layer };
            if (e.attackTimer <= 0 && this.world.getTile(nodeTile).object !== TileObjectType.None) {
              e.attackTimer = e.attackCooldown;
              this.enemyAttackStructure(nodeTile, effDamage, e);
            }
            continue;
          }
          e.drainingNodeId = null;
          const [mx, my] = this.raidHeading(e, targetNode.x, targetNode.y);
          const stepX = mx * moveSpeed * dt;
          const stepY = my * moveSpeed * dt;
          const canX = !this.overlapsSolid(e.x + stepX, e.y, e.radius, e.layer);
          const canY = !this.overlapsSolid(e.x, e.y + stepY, e.radius, e.layer);
          if (canX) e.x += stepX;
          if (canY) e.y += stepY;
          if (!canX || !canY) {
            const probeX = e.x + mx * (e.radius + 0.35);
            const probeY = e.y + my * (e.radius + 0.35);
            const blockCoord = { x: Math.floor(probeX), y: Math.floor(probeY), layer: e.layer };
            const blockTile = this.world.getTile(blockCoord);
            if (isPlayerBuiltStructure(blockTile.object) && e.attackTimer <= 0) {
              e.attackTimer = e.attackCooldown;
              this.enemyAttackStructure(blockCoord, effDamage, e);
            } else if (!canX && !canY) {
              const sideX = (-my) * moveSpeed * dt * 0.7;
              const sideY = mx * moveSpeed * dt * 0.7;
              if (!this.overlapsSolid(e.x + sideX, e.y + sideY, e.radius, e.layer)) {
                e.x += sideX;
                e.y += sideY;
              }
            }
          }
          continue;
        }
        e.drainingNodeId = null;
      }

      const targetRocket = e.raidTarget && this.world.getTile(e.raidTarget).object !== TileObjectType.None ? e.raidTarget :
        e.kind === 'charger' &&
        this.rocketState &&
        (this.rocketState.status === 'charging' || this.rocketState.status === 'launching') &&
        e.id % 2 === 0
          ? this.rocketState.coord
          : null;
      let tx =
        e.kind === 'burrower'
          ? (this.findNearestInfraTarget(e.x, e.y, e.layer)?.x ?? (this.coreCoord?.x ?? Math.floor(this.player.x))) + 0.5
          : targetRocket
            ? targetRocket.x + 0.5
            : this.coreCoord
              ? this.coreCoord.x + 0.5
              : this.player.x;
      let ty =
        e.kind === 'burrower'
          ? (this.findNearestInfraTarget(e.x, e.y, e.layer)?.y ?? (this.coreCoord?.y ?? Math.floor(this.player.y))) + 0.5
          : targetRocket
            ? targetRocket.y + 0.5
            : this.coreCoord
              ? this.coreCoord.y + 0.5
              : this.player.y;
      let targetPlayer: PlayerState | null = null;
      if (e.kind === 'charger' || e.kind === 'attracted') {
        let bestAggroSq = (BALANCE.CHARGER_PLAYER_AGGRO_RANGE * sight) ** 2;
        for (const pl of alivePlayers) {
          if (pl.layer !== e.layer) continue;
          const pdx = pl.x - e.x;
          const pdy = pl.y - e.y;
          // 시선 끌기를 배운 사람은 더 가까이 있는 것처럼 보인다.
          const pDistSq = (pdx * pdx + pdy * pdy) * (this.hasUnlock('defense', GUARD_FX.TAUNT_AT, pl.id) ? GUARD_FX.TAUNT_WEIGHT : 1);
          if (pDistSq <= bestAggroSq) {
            bestAggroSq = pDistSq;
            targetPlayer = pl;
            tx = pl.x;
            ty = pl.y;
          }
        }
      }

      let lured = false;
      if (!targetPlayer && e.kind === 'charger' && this.hasCard('decoy')) {
        let near: number = BALANCE.DECOY_BEACON_LURE_RADIUS;
        for (const dc of this.decoyBeacons.values()) {
          const d = dc.layer === e.layer ? Math.hypot(dc.x + 0.5 - e.x, dc.y + 0.5 - e.y) : Infinity;
          if (d < near) { near = d; tx = dc.x + 0.5; ty = dc.y + 0.5; lured = true; }
        }
      }

      const dx = tx - e.x;
      const dy = ty - e.y;
      const dist = Math.hypot(dx, dy);
      if (dx !== 0) e.facingX = dx > 0 ? 1 : -1;

      if (!targetPlayer && !lured && targetRocket && dist <= 1.1) {
        if (e.attackTimer <= 0) { e.attackTimer = e.attackCooldown; this.enemyAttackStructure(targetRocket, effDamage, e); }
        continue;
      }

      if (targetPlayer && dist <= BALANCE.CHARGER_ATTACK_RANGE) {
        if (e.attackTimer <= 0) {
          e.attackTimer = e.attackCooldown;
          this.damagePlayer(effDamage, targetPlayer.id);
        }
        continue;
      }

      if (dist > 0.05) {
        const [mx, my] = targetPlayer || lured ? [dx / dist, dy / dist] : this.raidHeading(e, tx, ty);
        const stepX = mx * moveSpeed * dt;
        const stepY = my * moveSpeed * dt;
        const canX = !this.overlapsSolid(e.x + stepX, e.y, e.radius, e.layer);
        const canY = !this.overlapsSolid(e.x, e.y + stepY, e.radius, e.layer);

        if (canX) e.x += stepX;
        if (canY) e.y += stepY;

        if (!canX || !canY) {
          const probeX = e.x + mx * (e.radius + 0.35);
          const probeY = e.y + my * (e.radius + 0.35);
          const blockCoord = { x: Math.floor(probeX), y: Math.floor(probeY), layer: e.layer };
          const blockTile = this.world.getTile(blockCoord);

          if (isPlayerBuiltStructure(blockTile.object) && e.attackTimer <= 0) {
            e.attackTimer = e.attackCooldown;
            this.enemyAttackStructure(blockCoord, effDamage, e);
          } else if (!canX && !canY) {
            const sideX = -my * moveSpeed * dt * 0.7;
            const sideY = mx * moveSpeed * dt * 0.7;
            if (!this.overlapsSolid(e.x + sideX, e.y + sideY, e.radius, e.layer)) {
              e.x += sideX;
              e.y += sideY;
            }
          }
        }
      }
    }
  }

  /** 좀비 새·중장갑·버섯 좀비. 습격·둥지·배회·원정지 어디서든 같은 규칙으로 움직인다. */
  protected tickSpecialEnemy(e: EnemyEntity, dt: number, speed: number, damage: number, alive: readonly PlayerState[]): void {
    const home = e.guardAt ?? (e.isNestGuard ? this.nests.find((n) => n.id === e.homeNestId) : undefined);
    const outside = (p: PlayerState): boolean => this.world.getTile(p.currentTileCoord).biome !== BiomeType.LandingPlains;
    const coreTile = this.coreCoord;
    const raidTile = e.raidTarget && this.world.getTile(e.raidTarget).object !== TileObjectType.None ? e.raidTarget : coreTile;
    const goal = home || e.nightRoamer ? null : e.kind === 'flyer' ? this.findNearestPerch(e) ?? coreTile : raidTile;
    let sight = (home ? 10 : e.kind === 'spore' || e.nightRoamer ? 8 : 4.5) * (this.hasCard('dim') ? CARD_FX.DIM_SIGHT : 1);
    let prey: PlayerState | null = null;
    for (const p of alive) {
      if (p.layer !== e.layer || (e.nightRoamer && !outside(p)) || (home && Math.hypot(p.x - home.x, p.y - home.y) > 14)) continue;
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d <= sight) { sight = d; prey = p; }
    }

    const wander = this.threat.elapsedActiveTime * 0.38 + e.id;
    const tx = prey ? prey.x : goal ? goal.x + 0.5 : home ? home.x : e.x + Math.cos(wander) * 3;
    const ty = prey ? prey.y : goal ? goal.y + 0.5 : home ? home.y : e.y + Math.sin(wander) * 3;
    const dist = Math.hypot(tx - e.x, ty - e.y);
    const [mx, my] = prey || !goal || e.kind === 'flyer' ? [tx - e.x, ty - e.y] : this.raidHeading(e, tx, ty);
    const angle = Math.atan2(my, mx);
    if (!prey && !goal && home && dist <= 2.5) return;
    if (!prey && e.nightRoamer) speed *= 0.4;
    const hit = (range: number): boolean => (!!prey || !!goal) && dist <= range;
    const strike = (amount: number): void => {
      e.attackTimer = e.attackCooldown;
      if (prey) this.damagePlayer(damage, prey.id);
      else if (goal) this.enemyAttackStructure(goal, amount, e);
    };
    if (e.kind !== 'tank' && Math.abs(tx - e.x) > 0.05) e.facingX = tx > e.x ? 1 : -1;

    if (e.kind === 'flyer') {
      // 쪼고 나서 비스듬히 물러났다가 다시 내려온다. 벽과 울타리는 넘어간다.
      const away = e.attackTimer > e.attackCooldown * 0.45;
      if (!away && hit(BALANCE.FLYER_ATTACK_RANGE)) { if (e.attackTimer <= 0) strike(damage); return; }
      const a = away ? angle + Math.PI + (e.id % 2 ? 0.7 : -0.7) : angle;
      const step = Math.min(speed * dt, away ? Infinity : dist);
      const nx = e.x + Math.cos(a) * step, ny = e.y + Math.sin(a) * step;
      if (e.nightRoamer && this.world.getTile({ x: Math.floor(nx), y: Math.floor(ny), layer: e.layer }).biome === BiomeType.LandingPlains) return;
      e.x = nx;
      e.y = ny;
      return;
    }

    if (e.kind === 'tank') {
      // 천천히 돌기 때문에 뒤로 돌아갈 틈이 있다.
      e.heading ??= angle;
      const turn = angleDiff(angle, e.heading);
      e.heading += Math.max(-BALANCE.TANK_TURN_PER_SEC * dt, Math.min(BALANCE.TANK_TURN_PER_SEC * dt, turn));
      e.facingX = Math.cos(e.heading) >= 0 ? 1 : -1;
      if (Math.abs(turn) > 0.6) return;
      if (hit(BALANCE.TANK_ATTACK_RANGE)) { if (e.attackTimer <= 0) strike(damage); return; }
      this.stepGround(e, e.heading, speed * dt, damage * BALANCE.TANK_WALL_DAMAGE_MULT);
      return;
    }

    // 자리를 지키는 나머지(돌격 벌레)는 다가가 문다.
    if (e.kind !== 'spore') {
      if (hit(BALANCE.CHARGER_ATTACK_RANGE)) { if (e.attackTimer <= 0) strike(damage); return; }
      this.stepGround(e, angle, speed * dt, damage);
      return;
    }

    if (prey) {
      if (e.attackTimer <= 0 && dist <= BALANCE.SPORE_THROW_RANGE) {
        e.attackTimer = e.attackCooldown;
        this.addSporeCloud(e, prey.x, prey.y, BALANCE.SPORE_FLY_SECONDS, BALANCE.SPORE_CLOUD_SECONDS);
      }
      if (dist < 3.5) this.stepGround(e, angle + Math.PI, speed * dt, 0);
      else if (dist > 5.5) this.stepGround(e, angle, speed * dt, damage);
      return;
    }
    if (hit(1.4)) {
      if (e.attackTimer <= 0) { strike(damage); e.attackTimer = 1.2; }
      return;
    }
    this.stepGround(e, angle, speed * dt, damage);
  }

  /** 땅으로 걷는다. 사람이 지은 것에 막히면 부수고, 지형에 막히면 옆으로 비켜 간다. */
  protected stepGround(e: EnemyEntity, angle: number, step: number, structureDamage: number): void {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const free = (x: number, y: number): boolean => !this.overlapsSolid(x, y, e.radius, e.layer) &&
      (!e.nightRoamer || this.world.getTile({ x: Math.floor(x), y: Math.floor(y), layer: e.layer }).biome !== BiomeType.LandingPlains);
    const canX = free(e.x + dx * step, e.y);
    const canY = free(e.x, e.y + dy * step);
    if (canX) e.x += dx * step;
    if (canY && free(e.x, e.y + dy * step)) e.y += dy * step;
    if (canX && canY) return;
    const block = { x: Math.floor(e.x + dx * (e.radius + 0.35)), y: Math.floor(e.y + dy * (e.radius + 0.35)), layer: e.layer };
    if (structureDamage > 0 && isPlayerBuiltStructure(this.world.getTile(block).object)) {
      if (e.attackTimer <= 0) { e.attackTimer = Math.min(e.attackCooldown, 1.6); this.enemyAttackStructure(block, structureDamage, e); }
      return;
    }
    const side = (e.id % 2 ? 1 : -1) * step * 0.8;
    if (free(e.x - dy * side, e.y + dx * side)) { e.x -= dy * side; e.y += dx * side; }
    else if (free(e.x + dy * side, e.y - dx * side)) { e.x += dy * side; e.y -= dx * side; }
  }

  /** 좀비 새가 노리는 포탑과 발전 설비 중 가장 가까운 것. */
  protected findNearestPerch(e: EnemyEntity): TileCoord | null {
    let best: TileCoord | null = null;
    let bestDist = Infinity;
    const consider = (c: TileCoord): void => {
      const d = Math.hypot(c.x + 0.5 - e.x, c.y + 0.5 - e.y);
      if (c.layer === e.layer && d < bestDist) { bestDist = d; best = c; }
    };
    for (const t of this.turrets.values()) consider(t.coord);
    for (const g of this.generators.values()) consider(g.coord);
    for (const c of this.solarPanels.values()) consider(c);
    for (const c of this.geothermalGenerators.values()) consider(c);
    return best;
  }

  protected addSporeCloud(e: EnemyEntity, x: number, y: number, fly: number, life: number, damage?: number): void {
    if (this.sporeClouds.length >= 24) this.sporeClouds.shift();
    this.sporeClouds.push({ id: this.nextEntityId++, x, y, layer: e.layer, fromX: e.x, fromY: e.y, fly, life, ...(damage ? { damage } : {}) });
  }

  protected tickSporeClouds(dt: number): void {
    for (let i = this.sporeClouds.length - 1; i >= 0; i--) {
      const c = this.sporeClouds[i]!;
      if (c.fly > 0) { c.fly = Math.max(0, c.fly - dt); continue; }
      // 산소 발생기 곁에서는 금세 걷힌다.
      c.life -= dt * (this.isInPoweredOxygenZone(c.x, c.y, c.layer) ? 5 : 1);
      if (c.life <= 0) this.sporeClouds.splice(i, 1);
    }
    this.sporeDamageTimer -= dt;
    if (this.sporeDamageTimer > 0) return;
    this.sporeDamageTimer = BALANCE.SPORE_CLOUD_TICK;
    for (const p of this.getConnectedPlayers()) {
      if (p.isAlive && p.inventory.countOf(ItemId.SporeMask) === 0 && this.isInSporeCloud(p)) this.damagePlayer(Math.max(...this.sporeCloudsOn(p).map((c) => c.damage ?? BALANCE.SPORE_CLOUD_DAMAGE)), p.id, true);
    }
  }

  protected enemyAttackStructure(at: TileCoord, damage: number, by?: EnemyEntity): void {
    const coord = this.world.anchorOf(at);
    const tile = this.world.getTile(coord);
    const isWall = WALLS.has(tile.object);
    if (by && isWall && this.hasCard('thorns')) this.damageEnemy(by, CARD_FX.THORNS_DAMAGE, 0, 0, true);
    if (by && isWall && by.hp > 0 && this.hasCard('shockwall')) {
      by.shockSeconds = Math.max(by.shockSeconds ?? 0, CARD_FX.SHOCK_WALL_SECONDS);
      by.shockStun = false;
      this.damageEnemy(by, CARD_FX.SHOCK_WALL_DAMAGE, 0, 0, true);
    }
    if (isWall && this.hasCard('glass')) damage *= CARD_FX.GLASS_WALL_HURT;
    if (this.shieldBlocks(coord)) return;
    const core = this.coreState;

    // Core Emergency Shield makes the Core completely invulnerable for 10s
    if (tile.object === TileObjectType.Core && core && core.emergencyShieldActiveTimer > 0) {
      core.lastDamagedTimer = 0.4;
      for (const l of this.coreDamagedListeners) {
        l({ coord, remainingHp: core.hp, maxHp: core.maxHp, shielded: true });
      }
      return;
    }

    // Barrier Field module absorbs damage on Core and player structures within 12 tiles
    let remainingDamage = damage;
    if (core && this.coreCoord && this.hasPoweredModule('barrier') && core.barrierHp > 0 && coord.layer === this.coreCoord.layer) {
      const dist = Math.hypot(coord.x - this.coreCoord.x, coord.y - this.coreCoord.y);
      if (tile.object === TileObjectType.Core || dist <= BALANCE.BARRIER_MODULE_RADIUS) {
        const absorbed = Math.min(core.barrierHp, remainingDamage);
        core.barrierHp = Math.max(0, core.barrierHp - absorbed);
        core.barrierRegenDelayTimer = BALANCE.BARRIER_REGEN_DELAY;
        remainingDamage -= absorbed;
        if (remainingDamage <= 0) {
          return;
        }
      }
    }

    if (tile.object === TileObjectType.OutpostCore && this.nights && !this.workSeconds.has(`alarm:${this.nights.night}`)) {
      this.workSeconds.set(`alarm:${this.nights.night}`, 1);
      this.emitToast('비상 호출! 전초기지가 공격받고 있어요. 코어에서 순간이동하세요.');
    }
    if (this.nights?.started) this.nights.damaged = true;
    if (tile.object === TileObjectType.Core && core) {
      core.hp = Math.max(0, core.hp - remainingDamage);
      core.lastDamagedTimer = 1.0;
      for (const l of this.coreDamagedListeners) {
        l({ coord, remainingHp: core.hp, maxHp: core.maxHp, shielded: false });
      }
      if (core.hp <= 0 && this.nights && !this.hardcore) {
        this.coreFell = true;
      } else if (core.hp <= 0) {
        this.phase = GamePhase.GameOver;
        this.emitToast(
          this.hardcore
            ? '기지 코어가 파괴되었습니다! (하드코어 영구 종료)'
            : '기지 코어가 파괴되었습니다! (게임 오버)',
        );
      }
      return;
    }

    if (tile.object === TileObjectType.RocketPad && this.rocketState) {
      this.rocketState.hp = Math.max(0, this.rocketState.hp - remainingDamage);
      tile.objectHp = this.rocketState.hp;
      if (this.rocketState.hp <= 0) {
        const rocket = this.rocketState;
        const defending = rocket.status !== 'assembling';
        if (!defending) rocket.stage = Math.max(0, rocket.stage - 1);
        this.abortLaunch();
        Object.assign(rocket, { hp: rocket.maxHp, filling: false, paid: {} });
        tile.objectHp = rocket.maxHp;
        this.world.setTile(coord, tile);
        this.emitTileDamaged({ coord, hp: tile.objectHp, maxHp: tile.objectMaxHp });
        this.emitRocketEvent({ kind: 'regressed', stage: rocket.stage });
        this.emitToast(defending ? '⚠ 로켓이 부서졌어요! 부품은 남았어요. 정비하고 발사를 다시 시작해요.' : `⚠ 로켓이 부서졌어요! 부품이 ${rocket.stage}/5로 줄었어요.`);
      } else {
        this.world.setTile(coord, tile);
        this.emitTileDamaged({ coord, hp: tile.objectHp, maxHp: tile.objectMaxHp });
      }
      return;
    }

    tile.objectHp -= remainingDamage;
    if (tile.objectHp <= 0 && isWall && this.hasCard('double') && !this.nights!.braced?.includes(tileKey(coord))) {
      (this.nights!.braced ??= []).push(tileKey(coord));
      tile.objectHp = Math.ceil(tile.objectMaxHp / 2);
    }
    if (tile.objectHp <= 0) {
      this.destroyTileObject(coord, null);
    } else {
      this.world.setTile(coord, tile);
      this.emitTileDamaged({ coord, hp: tile.objectHp, maxHp: tile.objectMaxHp });
    }
  }
}
