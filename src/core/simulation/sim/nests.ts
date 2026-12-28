import { raidSize, raidTypeFor } from '../namedRaids';
import { withLevel } from '../../items/materialLevel';
import { BALANCE } from '../../config/balance';
import { ItemId, type ItemStack } from '../../items/itemTypes';
import { tileKey, type TileCoord } from '../../world/coords';
import { BiomeType, GroundType, TileObjectType } from '../../world/types';
import { createTileWithObject } from '../../world/worldGenerator';
import type { NestEntity } from '../entities';
import {
  ALL_NEST_MODIFIER_IDS,
  NEST_ARCHETYPES,
  NEST_SIZE_CONFIGS,
  resolveArchetypeForBiome,
  type NestArchetypeId,
  type NestModifierId,
  type NestSizeTier,
} from '../nestCatalog';
import { PlayerState } from '../playerState';
import { type ExplosionEvent } from './shared';
import { SimNights } from './nights';

/** 둥지와 활동 신호. */
export abstract class SimNests extends SimNights {
  // 뒤 묶음이 채우는 것
  protected abstract tickCarcasses(dt: number): void;

  protected tickActivitySignal(dt: number, night: boolean): { warningStarted: boolean; waveTriggered: boolean } {
    const t = this.threat;
    const none = { warningStarted: false, waveTriggered: false };
    if (!this.coreCoord || !this.coreState || !t.isActive) {
      t.signalSources = [];
      return none;
    }
    t.elapsedActiveTime += dt;
    const core = this.coreCoord;
    const anchors: Array<{ coord: TileCoord; radius: number; noise: number }> = [{ coord: core, radius: BALANCE.SIGNAL_CORE_RADIUS[this.coreState.level - 1], noise: 0 }];
    for (const n of this.power.nodes.values()) {
      if (n.kind !== 'relay' || this.power.satisfactionOf(n.id) < BALANCE.POWER_MIN_OPERATING_SATISFACTION) continue;
      const coord = { x: Math.floor(n.x), y: Math.floor(n.y), layer: core.layer };
      if (Math.hypot(coord.x - core.x, coord.y - core.y) > this.coreBuildRadius &&
          anchors.slice(1).every((a) => Math.hypot(a.coord.x - coord.x, a.coord.y - coord.y) >= BALANCE.RELAY_BUILD_RADIUS)) {
        anchors.push({ coord, radius: BALANCE.SIGNAL_OUTPOST_RADIUS, noise: 0 });
      }
    }
    const closest = (x: number, y: number) => anchors.reduce((best, a) =>
      Math.hypot(a.coord.x + .5 - x, a.coord.y + .5 - y) < Math.hypot(best.coord.x + .5 - x, best.coord.y + .5 - y) ? a : best);
    const sources = new Map<string, { coord: TileCoord; anchor: typeof anchors[number]; power: number; machinery: number; noise: number }>();
    const addSource = (x: number, y: number, kind: 'power' | 'machinery' | 'noise', amount: number) => {
      if (amount <= 0) return;
      const coord = { x: Math.floor(x), y: Math.floor(y), layer: core.layer };
      const key = tileKey(coord);
      let source = sources.get(key);
      if (!source) {
        source = { coord, anchor: closest(x, y), power: 0, machinery: 0, noise: 0 };
        sources.set(key, source);
      }
      source[kind] += amount;
      if (kind === 'noise') source.anchor.noise += amount;
      else source.anchor.radius += amount;
    };
    for (const n of this.power.nodes.values()) {
      const sat = this.power.satisfactionOf(n.id);
      if (sat < BALANCE.POWER_MIN_OPERATING_SATISFACTION) continue;
      addSource(n.x, n.y, 'power', n.demandWatts * sat * BALANCE.SIGNAL_RADIUS_PER_WATT);
    }
    for (const f of this.furnaces.values()) {
      if (f.fuel > 0 && f.inputCount > 0 && f.progress > 0) addSource(f.coord.x + .5, f.coord.y + .5, 'machinery', BALANCE.SIGNAL_MACHINE_RADIUS);
    }
    for (const a of this.assemblers.values()) {
      if (a.status === 'working') addSource(a.coord.x + .5, a.coord.y + .5, 'machinery', BALANCE.SIGNAL_MACHINE_RADIUS);
    }
    for (const [key, seconds] of this.recentResearch) {
      if (seconds <= dt) { this.recentResearch.delete(key); continue; }
      this.recentResearch.set(key, seconds - dt);
      const n = this.power.nodes.get(key);
      if (n && this.power.satisfactionOf(key) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION) addSource(n.x, n.y, 'machinery', BALANCE.SIGNAL_MACHINE_RADIUS);
    }
    for (const [key, amount] of this.signalNoise) {
      const next = amount - BALANCE.SIGNAL_NOISE_DECAY * dt;
      if (next <= 0) { this.signalNoise.delete(key); continue; }
      this.signalNoise.set(key, next);
      const [x, y, layer] = key.split(',').map(Number);
      if (layer !== core.layer) continue;
      addSource(x! + .5, y! + .5, 'noise', next);
    }
    const dayScale = night ? BALANCE.SIGNAL_NIGHT_MULTIPLIER : 1;
    t.signalCircles = anchors.map(({ coord, radius, noise }) => ({
      x: coord.x + .5, y: coord.y + .5, layer: coord.layer,
      radius: (radius + Math.min(BALANCE.SIGNAL_NOISE_LIMIT, noise)) * dayScale,
    }));
    t.signalSources = Array.from(sources.values(), ({ coord, anchor, power, machinery, noise }) => ({
      coord, anchor: anchor.coord,
      power: power * dayScale,
      machinery: machinery * dayScale,
      // When noise hits its cap, divide its effective radius among the contributing tiles.
      noise: noise * (anchor.noise > BALANCE.SIGNAL_NOISE_LIMIT ? BALANCE.SIGNAL_NOISE_LIMIT / anchor.noise : 1) * dayScale,
    }));
    this.tickCarcasses(dt);
    this.tickWildlife(dt);
    this.tickDeep(dt);
    this.tickPets(dt);
    if (this.nights) {
      // 소음은 습격을 부르지 않고 그 밤의 적 수만 늘린다.
      const extra = t.signalSources.reduce((sum, s) => sum + s.power + s.machinery + s.noise, 0) / dayScale;
      this.tickNights(this.nights, dt, extra);
      return none;
    }
    const previousId = t.isWarningActive ? t.upcomingNestId : null;
    let pending: NestEntity | undefined;
    let triggered: NestEntity | undefined;
    if (t.debugWaveDelay !== null) {
      t.debugWaveDelay -= dt;
      const target = this.nests.find((n) => n.id === t.upcomingNestId) ?? this.nests[0];
      if (target) { target.signalWarning = Math.max(0, t.debugWaveDelay + dt); target.signalCooldown = 0; target.signalTarget = core; }
      if (t.debugWaveDelay <= 0 || !target) t.debugWaveDelay = null;
    }
    for (const n of this.nests) {
      if ((n.signalCooldown ?? 0) > 0) { n.signalCooldown = Math.max(0, n.signalCooldown! - dt); continue; }
      if (n.signalWarning !== undefined) {
        n.signalWarning = Math.max(0, n.signalWarning - dt);
        if (n.signalWarning === 0 && !triggered) triggered = n;
        if (!pending || n.signalWarning < pending.signalWarning!) pending = n;
        continue;
      }
      let depth = 0, target: TileCoord | undefined;
      for (const circle of t.signalCircles) {
        if (n.layer !== circle.layer) continue;
        const overlap = 1 - Math.hypot(n.x - circle.x, n.y - circle.y) / circle.radius;
        if (overlap <= depth) continue;
        depth = overlap; target = { x: Math.floor(circle.x), y: Math.floor(circle.y), layer: circle.layer };
      }
      n.agitation = Math.max(0, Math.min(100, (n.agitation ?? 0) + dt * (target
        ? BALANCE.SIGNAL_NEST_GAIN * (1 + depth) * t.getThreatRateMultiplier() * (this.weather === 'rain' ? BALANCE.WEATHER_RAIN_NEST_GAIN_MULTIPLIER : 1)
        : -BALANCE.SIGNAL_NEST_DECAY)));
      if (n.agitation >= 100 && target) {
        n.signalTarget = target; n.signalWarning = t.warningSeconds;
        if (!pending || n.signalWarning < pending.signalWarning!) pending = n;
      }
    }
    t.threatLevel = Math.max(0, ...this.nests.map((n) => n.agitation ?? 0));
    const next = triggered ?? pending;
    t.isWarningActive = !!pending && !triggered;
    t.timeUntilNextWave = next?.signalWarning ?? 0;
    t.upcomingNestId = next?.id ?? null;
    if (next) {
      t.setUpcomingFromNest(next, next.signalTarget ?? core, t.waveNumber);
      t.upcomingRaid = raidTypeFor(next, this.coreState?.level ?? 1, t.waveNumber);
      if (t.upcomingRaid) t.upcomingEnemyCount = raidSize(t.upcomingRaid, t.upcomingEnemyCount, !this.guideFlags.has(`raid-seen:${t.upcomingRaid}`));
    } else t.upcomingRaid = null;
    if (triggered) {
      triggered.signalWarning = undefined; triggered.agitation = 0; triggered.signalCooldown = BALANCE.SIGNAL_NEST_COOLDOWN;
      t.waveNumber += 1;
    }
    return { warningStarted: !!pending && !triggered && previousId !== pending.id, waveTriggered: !!triggered };
  }

  protected nestRand(seedA: number, seedB: number): number {
    let h = (this.world.seed ^ Math.imul(seedA + 1, 374761393) ^ Math.imul(seedB + 1, 668265263)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  public spawnNest(
    archetypeId: NestArchetypeId,
    sizeTier: NestSizeTier,
    coord: TileCoord,
    modifiers?: readonly NestModifierId[],
  ): NestEntity {
    const sizeCfg = NEST_SIZE_CONFIGS[sizeTier];
    const tile = this.world.getTile(coord);
    if (tile.object !== TileObjectType.None || tile.ground === GroundType.Lava) {
      const ground = tile.ground === GroundType.Lava ? GroundType.VolcanicFloor : tile.ground;
      this.world.setTile(coord, createTileWithObject(ground, tile.biome, TileObjectType.None));
    }
    const id = this.nextEntityId++;
    const mods: NestModifierId[] = modifiers ? [...new Set(modifiers)] : [];
    const nest: NestEntity = {
      id,
      archetypeId,
      sizeTier,
      coord: { ...coord },
      x: coord.x + 0.5,
      y: coord.y + 0.5,
      layer: coord.layer,
      hp: sizeCfg.maxHp,
      maxHp: sizeCfg.maxHp,
      radius: sizeCfg.radius,
      modifiers: mods,
      wavesDispatched: 0,
      breedTimer: BALANCE.NEST_BREED_INTERVAL_SECONDS,
      alarmWavesTriggered: 0,
      alarmCooldownTimer: 0,
      patrolSpawned: false,
      discovered: false,
      lastDamagedTimer: 0,
      hurtFlashTimer: 0,
    };
    this.nests.push(nest);
    return nest;
  }

  protected pickNestModifiers(sizeTier: NestSizeTier, salt: number): NestModifierId[] {
    const cfg = NEST_SIZE_CONFIGS[sizeTier];
    const span = cfg.maxModifiers - cfg.minModifiers;
    const count = cfg.minModifiers + (span > 0 ? Math.floor(this.nestRand(salt, 77) * (span + 1)) : 0);
    if (count <= 0) return [];
    const out: NestModifierId[] = [];
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(this.nestRand(salt + i * 19, 131 + i) * ALL_NEST_MODIFIER_IDS.length);
      const m = ALL_NEST_MODIFIER_IDS[idx % ALL_NEST_MODIFIER_IDS.length];
      if (!out.includes(m)) out.push(m);
    }
    return out;
  }

  protected isValidNestCoord(cand: TileCoord, minSpacing = 12): boolean {
    if (!this.world.isInBounds(cand)) return false;
    if (this.coreCoord) {
      if (cand.layer !== this.coreCoord.layer) return false;
      const d = Math.hypot(cand.x - this.coreCoord.x, cand.y - this.coreCoord.y);
      if (d < BALANCE.NEST_SAFE_RADIUS_FROM_CORE) return false;
    }
    if (this.isInBuildArea(cand)) return false;
    if (this.world.getTile(cand).ground === GroundType.Lava) return false;
    for (const existing of this.nests) {
      if (existing.layer !== cand.layer) continue;
      if (Math.hypot(existing.coord.x - cand.x, existing.coord.y - cand.y) < minSpacing) return false;
    }
    return true;
  }

  protected initInitialNests(): void {
    if (!this.coreCoord || this.nests.length > 0) return;
    const sizes: NestSizeTier[] = ['small', 'small', 'small', 'medium', 'medium', 'large'];
    const dists = [33, 39, 56, 70, 82, 98];
    const baseAngle = this.nestRand(this.coreCoord.x, this.coreCoord.y) * Math.PI * 2;
    // 첫 두 둥지는 착륙 평원에 둔다. 코어를 멀리 들고 가 세웠으면 그 기지 둘레에 둔다.
    const landing = Math.hypot(this.coreCoord.x, this.coreCoord.y) < 25;

    for (let i = 0; i < BALANCE.NEST_INITIAL_COUNT; i++) {
      const size = sizes[i % sizes.length];
      let placedCoord: TileCoord | null = null;
      for (let attempt = 0; attempt < 18; attempt++) {
        const ang = baseAngle + (i * Math.PI * 2) / BALANCE.NEST_INITIAL_COUNT + attempt * 0.25;
        const dist = dists[i % dists.length] + (i < 2 ? attempt % 3 : attempt * 2);
        const cand: TileCoord = {
          x: Math.round((i < 2 && landing ? 0 : this.coreCoord.x) + Math.cos(ang) * dist),
          y: Math.round((i < 2 && landing ? 0 : this.coreCoord.y) + Math.sin(ang) * dist),
          layer: this.coreCoord.layer,
        };
        if (this.isValidNestCoord(cand, 14) && (i >= 2 || !landing || this.world.getTile(cand).biome === BiomeType.LandingPlains)) {
          placedCoord = cand;
          break;
        }
      }
      if (!placedCoord) continue;
      const tile = this.world.getTile(placedCoord);
      // 네 번째는 늘 협곡, 다섯 번째는 숲이면 포자·아니면 중장갑이라 어느 월드든 새 종을 만난다.
      const archetype =
        i < 2
          ? 'plains_nest'
          : i === 3
          ? 'canyon_nest'
          : i === 4
          ? (tile.biome === BiomeType.GlowingForest || this.nestRand(placedCoord.x, placedCoord.y) < 0.5 ? 'spore_nest' : 'armored_nest')
          : resolveArchetypeForBiome(
              tile.biome,
              i % 3 === 1 ? 'burrow_nest' : i % 3 === 2 ? 'thermal_nest' : 'plains_nest',
            );
      // Keep Nest #0 modifier-free so Wave 1 stays predictable (exact 3 chargers).
      const mods = i === 0 ? [] : this.pickNestModifiers(size, i + 10);
      this.spawnNest(archetype, size, placedCoord, mods);
    }
  }

  public tryBreedFromNest(parent: NestEntity): NestEntity | null {
    if (!this.coreCoord) return null;
    if (parent.sizeTier !== 'large') return null;
    if (this.threat.threatLevel < BALANCE.NEST_BREED_MIN_THREAT) return null;
    if (this.nests.length >= BALANCE.NEST_MAX_COUNT) return null;

    const toCoreAngle = Math.atan2(this.coreCoord.y - parent.coord.y, this.coreCoord.x - parent.coord.x);
    const parentDist = Math.hypot(parent.coord.x - this.coreCoord.x, parent.coord.y - this.coreCoord.y);
    const breedR = NEST_ARCHETYPES[parent.archetypeId].breedRadius;

    for (let attempt = 0; attempt < 24; attempt++) {
      const spread = ((attempt % 9) - 4) * 0.28;
      const stepDist = Math.min(breedR, 14 + (attempt % 4) * 4);
      const ang = toCoreAngle + spread;
      const cand: TileCoord = {
        x: Math.round(parent.coord.x + Math.cos(ang) * stepDist),
        y: Math.round(parent.coord.y + Math.sin(ang) * stepDist),
        layer: parent.layer,
      };
      const candDist = Math.hypot(cand.x - this.coreCoord.x, cand.y - this.coreCoord.y);
      if (candDist >= parentDist) continue;
      if (!this.isValidNestCoord(cand, 12)) continue;
      const tile = this.world.getTile(cand);
      const childArch = resolveArchetypeForBiome(tile.biome, parent.archetypeId);
      const childMods = parent.modifiers.slice(0, 1);
      const child = this.spawnNest(childArch, 'small', cand, childMods);
      this.emitToast(`⚠ 대형 둥지가 코어 방향으로 ${NEST_ARCHETYPES[childArch].displayName}(소형)를 번식시켰습니다!`);
      return child;
    }
    return null;
  }

  protected spawnNestGuards(nest: NestEntity, baseCount: number): void {
    const pool = NEST_ARCHETYPES[nest.archetypeId].enemyPool;
    const count = nest.modifiers.includes('swarm')
      ? Math.max(baseCount + 1, Math.round(baseCount * BALANCE.NEST_MOD_SWARM_COUNT_MULT))
      : baseCount;
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2;
      const sx = nest.x + Math.cos(ang) * (nest.radius + 1.4);
      const sy = nest.y + Math.sin(ang) * (nest.radius + 1.4);
      const kind = pool[i % pool.length];
      this.spawnEnemy(kind, sx, sy, nest.layer, {
        modifiers: nest.modifiers,
        homeNestId: nest.id,
        isNestGuard: true,
      });
    }
  }

  public damageNest(nest: NestEntity, rawDamage: number, attacker: PlayerState | null = null): void {
    const dmg = nest.modifiers.includes('armored')
      ? Math.max(1, Math.round(rawDamage * BALANCE.NEST_MOD_ARMORED_DAMAGE_MULT))
      : rawDamage;
    nest.hp -= dmg;
    nest.hurtFlashTimer = 0.16;
    nest.lastDamagedTimer = BALANCE.NEST_REGEN_DELAY_SECONDS;
    nest.discovered = true;

    const cfg = NEST_SIZE_CONFIGS[nest.sizeTier];
    if (
      nest.hp > 0 &&
      nest.alarmWavesTriggered < cfg.alarmWaves &&
      nest.alarmCooldownTimer <= 0 &&
      (nest.alarmWavesTriggered === 0 || nest.hp <= nest.maxHp * 0.45)
    ) {
      nest.alarmWavesTriggered += 1;
      nest.alarmCooldownTimer = 12;
      this.spawnNestGuards(nest, cfg.alarmPerWave);
      this.emitToast(`⚠ ${NEST_ARCHETYPES[nest.archetypeId].displayName} 경보! 수호 개체 증원!`);
    }

    if (nest.hp <= 0) {
      const idx = this.nests.indexOf(nest);
      if (idx !== -1) this.nests.splice(idx, 1);
      this.stats.nestsDestroyed = (this.stats.nestsDestroyed ?? 0) + 1;
      this.addChips(1);

      const lv = this.levelAt(nest.x, nest.y);
      const dropItems: ItemStack[] = [];
      const give = (itemId: ItemId, count: number): void => {
        if (count <= 0) return;
        if (attacker) {
          const left = attacker.inventory.addItem(itemId, count, lv);
          if (left > 0) dropItems.push(withLevel(itemId, left, lv));
        } else {
          dropItems.push(withLevel(itemId, count, lv));
        }
      };
      give(ItemId.NestCrystal, cfg.crystalDrops);
      give(ItemId.RareOre, cfg.rareOreDrops);
      if (nest.sizeTier === 'large') {
        const relic = this.takeRelic('nest', nest.coord.x, nest.coord.y);
        give(relic.id, relic.count);
      }
      if (dropItems.length > 0) {
        this.dropBags.push({
          id: this.nextEntityId++,
          x: nest.x,
          y: nest.y,
          layer: nest.layer,
          items: dropItems,
        });
      }

      const expEv: ExplosionEvent = { x: nest.x, y: nest.y, radius: nest.radius + 1.8 };
      for (const l of this.explosionListeners) l(expEv);
      this.emitToast(
        `${cfg.label} ${NEST_ARCHETYPES[nest.archetypeId].displayName} 영구 제거 · 괴수 핵 ×${cfg.crystalDrops}`,
      );

      if (this.threat.upcomingNestId === nest.id) {
        this.threat.upcomingNestId = null;
        this.threat.isWarningActive = false;
        this.threat.timeUntilNextWave = 0;
      }
      for (const listener of this.milestoneListeners) listener();
    }
  }

  public isNestVisibleOnMap(nest: NestEntity): boolean {
    if (this.hasPoweredModule('scanner') && this.coreCoord) {
      const dist = Math.hypot(nest.x - (this.coreCoord.x + 0.5), nest.y - (this.coreCoord.y + 0.5));
      if (dist <= BALANCE.SCANNER_MODULE_RADIUS) return true;
    }
    const connected = this.getConnectedPlayers();
    for (const pl of connected) {
      if (pl.layer !== nest.layer) continue;
      if (Math.hypot(pl.x - nest.x, pl.y - nest.y) <= 10) return true;
    }
    if (nest.modifiers.includes('cloaked')) return false;
    return nest.discovered;
  }

  protected tickNests(dt: number): void {
    if (!this.coreCoord) return;
    const connected = this.getConnectedPlayers();

    for (let i = 0; i < this.nests.length; i++) {
      const n = this.nests[i];
      if (n.hurtFlashTimer > 0) n.hurtFlashTimer = Math.max(0, n.hurtFlashTimer - dt);
      if (n.alarmCooldownTimer > 0) n.alarmCooldownTimer = Math.max(0, n.alarmCooldownTimer - dt);
      if (n.lastDamagedTimer > 0) n.lastDamagedTimer = Math.max(0, n.lastDamagedTimer - dt);

      if (n.modifiers.includes('regenerating') && n.lastDamagedTimer <= 0 && n.hp < n.maxHp) {
        n.hp = Math.min(n.maxHp, n.hp + n.maxHp * BALANCE.NEST_MOD_REGEN_PCT_PER_SEC * dt);
      }

      if (!n.discovered) {
        if (!n.modifiers.includes('cloaked') && this.isWorldExplored(n.coord.x, n.coord.y, n.layer)) {
          n.discovered = true;
        }
      }

      for (const pl of connected) {
        if (pl.layer !== n.layer) continue;
        const d = Math.hypot(pl.x - n.x, pl.y - n.y);
        if (d <= 10) n.discovered = true;
        if (!n.patrolSpawned && d <= BALANCE.NEST_PATROL_ACTIVATE_RADIUS) {
          n.patrolSpawned = true;
          this.spawnNestGuards(n, NEST_SIZE_CONFIGS[n.sizeTier].patrolCount);
        }
      }

    }
  }
}
