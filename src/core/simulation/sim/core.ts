import { MAX_TIER } from '../research';
import { AMMO, CORE_LOSS, buildingFor, roundCount } from '../build';
import { MINER_WATTS } from '../industry';
import { BALANCE, CORE_LEVELS } from '../../config/balance';
import { Inventory } from '../../items/inventory';
import { ItemId } from '../../items/itemTypes';
import { tileKey, type TileCoord } from '../../world/coords';
import { TileObjectType } from '../../world/types';
import { FIRST_DAY, FIRST_DAY_DONE, isFirstDay } from '../firstDay';
import { BUILD_FX } from '../skills';
import { createTileWithObject } from '../../world/worldGenerator';
import { NIGHT, type NightState } from '../nightRaids';
import { CHEST_INVENTORY_SLOTS, GamePhase, type CorePulseEvent, isPlayerBuiltStructure, RARE_MATERIALS, WALLS } from './shared';
import { SimPlayers } from './players';

/** 코어와 대습격, 코어를 잃었을 때. */
export abstract class SimCore extends SimPlayers {
  protected tickCore(dt: number): void {
    const core = this.coreState;
    if (!core) return;

    if (core.lastDamagedTimer > 0) {
      core.lastDamagedTimer = Math.max(0, core.lastDamagedTimer - dt);
    }
    if (core.emergencyShieldCooldown > 0) {
      core.emergencyShieldCooldown = Math.max(0, core.emergencyShieldCooldown - dt);
    }
    if (core.emergencyShieldActiveTimer > 0) {
      core.emergencyShieldActiveTimer = Math.max(0, core.emergencyShieldActiveTimer - dt);
    }

    const coreId = tileKey(core.coord);
    const coreSat = this.power.satisfactionOf(coreId);

    // Barrier Field module (400 HP shield within 12 tiles, 15s regen delay, 20 HP/s)
    if (this.hasPoweredModule('barrier')) {
      core.barrierMaxHp = BALANCE.BARRIER_MAX_SHIELD;
      let regenDt = dt;
      if (core.barrierRegenDelayTimer > 0) {
        const consumed = Math.min(core.barrierRegenDelayTimer, regenDt);
        core.barrierRegenDelayTimer = Math.max(0, core.barrierRegenDelayTimer - consumed);
        regenDt -= consumed;
      }
      if (core.barrierRegenDelayTimer <= 0 && regenDt > 0 && core.barrierHp < core.barrierMaxHp) {
        core.barrierHp = Math.min(
          core.barrierMaxHp,
          core.barrierHp + BALANCE.BARRIER_REGEN_PER_SEC * Math.min(1, coreSat) * regenDt,
        );
      }
    } else if (!core.modules.includes('barrier')) {
      core.barrierMaxHp = 0;
      core.barrierHp = 0;
      core.barrierRegenDelayTimer = 0;
    }

    // Repair Drone module (up to 2 drones within 22 tiles, 15 HP/s each)
    if (this.hasPoweredModule('repair_drone')) {
      const cx = core.coord.x + 0.5;
      const cy = core.coord.y + 0.5;
      if (!core.repairDrones || core.repairDrones.length !== BALANCE.REPAIR_DRONE_COUNT) {
        core.repairDrones = Array.from({ length: BALANCE.REPAIR_DRONE_COUNT }, (_, i) => ({
          x: cx + Math.cos(i * Math.PI) * 1.4,
          y: cy + Math.sin(i * Math.PI) * 1.4,
          targetCoord: null,
        }));
      }

      const damagedTargets: Array<{ coord: TileCoord; isCore: boolean; distSq: number }> = [];
      if (core.hp < core.maxHp) {
        damagedTargets.push({ coord: core.coord, isCore: true, distSq: 0 });
      }
      const r = BALANCE.REPAIR_DRONE_RADIUS;
      const rSq = r * r;
      for (const delta of this.world.getModifiedTiles()) {
        if (delta.coord.layer !== core.coord.layer) continue;
        const t = delta.newTile;
        if (!isPlayerBuiltStructure(t.object) || t.object === TileObjectType.Core) continue;
        if (t.objectHp >= t.objectMaxHp) continue;
        const dx = delta.coord.x + 0.5 - cx;
        const dy = delta.coord.y + 0.5 - cy;
        const dSq = dx * dx + dy * dy;
        if (dSq <= rSq) {
          damagedTargets.push({ coord: delta.coord, isCore: false, distSq: dSq });
        }
      }
      damagedTargets.sort((a, b) => a.distSq - b.distSq);

      const healRate = BALANCE.REPAIR_DRONE_HP_PER_SEC * Math.min(1, coreSat);
      this.repairDroneTickAccum += dt;
      const doHeal = this.repairDroneTickAccum >= 0.2;
      const healStep = doHeal ? healRate * this.repairDroneTickAccum : 0;
      if (doHeal) this.repairDroneTickAccum = 0;

      for (let i = 0; i < core.repairDrones.length; i++) {
        const drone = core.repairDrones[i];
        const target = damagedTargets[i] ?? null;
        if (target) {
          drone.targetCoord = { ...target.coord };
          const tx = target.coord.x + 0.5;
          const ty = target.coord.y + 0.5;
          const lerp = Math.min(1, dt * 4.5);
          drone.x += (tx - drone.x) * lerp;
          drone.y += (ty - drone.y) * lerp;
          if (doHeal && healStep > 0) {
            if (target.isCore) {
              const nextHp = Math.min(core.maxHp, core.hp + healStep);
              const gained = nextHp - core.hp;
              if (gained > 0) {
                core.hp = nextHp;
                const prevInt = Math.floor(core.hp - gained);
                if (Math.floor(core.hp) !== prevInt || core.hp >= core.maxHp) {
                  for (const l of this.structureRepairedListeners) {
                    l({ coord: core.coord, amount: Math.max(1, Math.round(gained)), hp: Math.round(core.hp), maxHp: core.maxHp });
                  }
                }
              }
            } else {
              const liveTile = this.world.getTile(target.coord);
              if (isPlayerBuiltStructure(liveTile.object) && liveTile.objectHp < liveTile.objectMaxHp) {
                const prevInt = Math.floor(liveTile.objectHp);
                liveTile.objectHp = Math.min(liveTile.objectMaxHp, liveTile.objectHp + healStep);
                if (liveTile.object === TileObjectType.RocketPad && this.rocketState) {
                  this.rocketState.hp = liveTile.objectHp;
                }
                if (Math.floor(liveTile.objectHp) !== prevInt || liveTile.objectHp >= liveTile.objectMaxHp) {
                  this.world.setTile(target.coord, liveTile);
                  this.emitTileDamaged({
                    coord: target.coord,
                    hp: Math.round(liveTile.objectHp),
                    maxHp: liveTile.objectMaxHp,
                  });
                }
              }
            }
          }
        } else {
          drone.targetCoord = null;
          const ang = this.threat.elapsedActiveTime * 1.4 + i * Math.PI;
          const ox = cx + Math.cos(ang) * 1.6;
          const oy = cy + Math.sin(ang) * 1.6;
          drone.x += (ox - drone.x) * Math.min(1, dt * 4);
          drone.y += (oy - drone.y) * Math.min(1, dt * 4);
        }
      }
    }

    core.pulseTimer += dt;
    if (core.pulseTimer >= core.pulseInterval) {
      const cx = core.coord.x + 0.5;
      const cy = core.coord.y + 0.5;
      const rSq = BALANCE.CORE_PULSE_RADIUS * BALANCE.CORE_PULSE_RADIUS;
      let hitAny = false;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.burrowed) continue;
        const dx = e.x - cx;
        const dy = e.y - cy;
        if (dx * dx + dy * dy <= rSq) {
          hitAny = true;
          const dist = Math.max(0.01, Math.hypot(dx, dy));
          this.damageEnemy(
            e,
            BALANCE.CORE_PULSE_DAMAGE,
            (dx / dist) * BALANCE.CORE_PULSE_KNOCKBACK,
            (dy / dist) * BALANCE.CORE_PULSE_KNOCKBACK,
            true,
          );
        }
      }
      if (hitAny) {
        core.pulseTimer = 0;
        const ev: CorePulseEvent = { coord: core.coord, radius: BALANCE.CORE_PULSE_RADIUS };
        for (const listener of this.corePulseListeners) {
          listener(ev);
        }
      } else {
        core.pulseTimer = core.pulseInterval;
      }
    }
  }

  /** 적이 벽·문·포탑·채굴기를 부수면 방향을 알리고 자리를 짚어 준다. 밤마다 방향·종류별로 한 번. */
  protected alertBreach(at: TileCoord, broken: TileObjectType): void {
    if (!this.nights || !this.coreCoord || at.layer !== this.coreCoord.layer) return;
    const wall = WALLS.has(broken) || broken === TileObjectType.Gate;
    const what = wall ? '벽이 뚫렸어요' : broken === TileObjectType.Turret ? '포탑이 부서졌어요' : broken === TileObjectType.AutoMiner ? '채굴기가 부서졌어요' : null;
    if (!what) return;
    const side = this.sideOf(at);
    const key = `breach:${this.nights.night}:${side}:${wall ? 'wall' : broken}`;
    if (this.workSeconds.has(key)) return;
    this.workSeconds.set(key, 1);
    this.emitToast(`⚠ ${side}쪽 ${what}!`);
    for (const l of this.pingListeners) l({ playerId: '', x: at.x + 0.5, y: at.y + 0.5, color: '#ff5a4a' });
  }

  /** 해 지기 전에 챙길 것. 1초에 한 번만 다시 센다. */
  public duskCheck(): string[] {
    const stamp = `${this.day}:${Math.floor(this.timeOfDay * 600)}`;
    if (this.duskMemo?.stamp === stamp) return this.duskMemo.lines;
    const hubs = this.connectorHubs();
    const full = this.overloadedTurrets(hubs);
    const cut = [...this.turrets.values(), ...this.miners.values(), ...this.furnaces.values(), ...this.assemblers.values()]
      .filter((m) => !this.isLinked(m.coord, hubs) || full.has(tileKey(m.coord))).length;
    const hurt = this.world.getModifiedTiles().filter(({ newTile }) => isPlayerBuiltStructure(newTile.object) && newTile.objectHp < newTile.objectMaxHp).length;
    const dry = [...this.players.values()].some((p) => (p.inventory.countOf(ItemId.Bow) || p.inventory.countOf(ItemId.BurstRifle)) && !p.inventory.countOf(ItemId.Arrow));
    const supplied = new Map(this.ammoDepots().map((at) => [this.ammoArea(at), { at, hubs: this.ammoHubs(at), left: roundCount(this.buildingMod(at)) }]));
    const low = new Set<string>();
    for (const t of this.turrets.values()) {
      if (['laser', 'steam'].includes(this.buildingMod(t.coord)?.kind ?? '')) continue;
      const area = this.ammoArea(t.coord), depot = supplied.get(area);
      if (!depot || depot.left < AMMO.SHOTS || !this.isLinked(t.coord, depot.hubs) || !this.isLinked(depot.at, depot.hubs)) low.add(area);
    }
    const lines = [
      cut ? `멈춘 설비 ${cut}개(연결기)` : '',
      hurt ? `다친 건물 ${hurt}개(우클릭 꾹)` : '',
      dry ? '화살 없음(C에서 만들기)' : '',
      this.turrets.size ? `탄약고 ${this.ammoRemaining}발${low.size ? ` · 보급 필요 ${low.size}곳` : ''}` : '',
    ].filter(Boolean);
    this.duskMemo = { stamp, lines };
    return lines;
  }

  /** 코어가 깨졌다. 게임은 이어지고 아침에 함선에서 다시 켜진다. */
  protected loseCore(): void {
    this.coreFell = false;
    const n = this.nights!, core = this.coreState!;
    const first = !n.losses;
    n.losses = (n.losses ?? 0) + 1;
    // 코어를 잃어도 대습격은 치른 것이다. 다음 기한을 다시 센다.
    if (n.great && n.started) n.greatDue = n.night + NIGHT.GREAT_DEADLINE;
    this.news('코어가 깨졌다가 다시 켜졌어');
    this.clearRaid();
    // 발사 준비는 처음부터. 조립한 부품은 남는다.
    this.abortLaunch();
    if (first) {
      this.restoreLosses();
    } else {
      // 직접 가져온 희귀 재료는 남는다.
      for (const [id, count] of this.stock) if (!RARE_MATERIALS.has(id)) this.stock.set(id, Math.floor(count * (1 - CORE_LOSS.STOCK)));
      this.setCoreLevel(Math.max(1, core.level - 1) as 1 | 2 | 3);
      // 마지막에 고른 특화를 잃는다. 다시 올리면 새로 고른다.
      if (n.focus) n.focus = [...this.focusPicks];
      const buildings = this.world.getModifiedTiles().filter(({ coord, newTile }) => newTile.object !== TileObjectType.Chest && newTile.object !== TileObjectType.OutpostCore && newTile.object !== TileObjectType.RocketPad && !this.outpostAt(coord) && buildingFor(newTile.object, this.buildingMod(coord)?.kind));
      for (const { coord } of buildings) this.destroyTileObject(coord, null);
    }
    core.hp = core.maxHp;
    const tile = this.world.getTile(core.coord);
    if (tile.object === TileObjectType.Core) { tile.objectHp = tile.objectMaxHp; this.world.setTile(core.coord, tile); }
    this.nightLosses = [];
    Object.assign(n, { planned: false, started: false, sent: 0, remaining: 0, noise: 0, hold: 0, attacks: [], braced: [], phoenix: [], backupUsed: 0,
      great: false, forced: false, greatVotes: [], weak: CORE_LOSS.WEAK_NIGHTS, fell: true });
    if (this.timeOfDay >= 0.2) this.day += 1;
    this.timeOfDay = 0.2;
    for (const p of this.players.values()) if (p.layer <= 0) this.respawnPlayerAtCore(p, '코어가 다시 켜졌어요. 기지에서 일어났어요.');
    this.emitToast(first
      ? '코어가 깨졌지만 함선이 다시 켰어요. 부서진 건물까지 모두 되살렸어요.'
      : `코어가 깨졌어요. 창고 자원 ${CORE_LOSS.STOCK * 100}%와 코어 등급 1, 본진 건물을 잃었어요.`);
  }

  protected clearRaid(): void {
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.grenades.length = 0;
    this.sporeClouds.length = 0;
    this.wokenSites.clear();
    this.activeWaveInProgress = false;
    this.raidEntries = [];
    this.threat.isWarningActive = false;
    this.threat.timeUntilNextWave = 0;
  }

  /** 그 밤에 부서진 건물을 되세우고 다친 건물을 모두 고친다. */
  protected restoreLosses(losses = this.nightLosses, share = 1): void {
    for (const { coord, object, vein, mod, size, maxHp, tuned } of losses) {
      const tile = this.world.getTile(coord);
      if (tile.object !== TileObjectType.None || (object === TileObjectType.AutoMiner && vein === undefined)) continue;
      const key = tileKey(coord);
      this.world.setTile(coord, { ...createTileWithObject(tile.ground, tile.biome, object), size: this.sizeThatFits(coord, size, []), objectHp: Math.ceil(maxHp * share), objectMaxHp: maxHp, ...(tuned ? { tuned } : {}) });
      if (mod) this.setBuildingMod(coord, { ...mod });
      if (object === TileObjectType.Chest) this.chests.set(key, new Inventory(CHEST_INVENTORY_SLOTS));
      else if (object === TileObjectType.Assembler) this.assemblers.set(key, { coord: { ...coord }, recipeId: null, progress: 0, craftSeconds: 0, outputId: ItemId.None, outputCount: 0, outputMaxStack: BALANCE.ASSEMBLER_OUTPUT_MAX, status: 'idle' });
      else if (object === TileObjectType.ResearchStation) { this.researchStations.set(key, { ...coord }); this.addPowerNodeFor(coord, 'consumer', BALANCE.POWER_RESEARCH_STATION_WATTS); }
      else if (object === TileObjectType.Furnace) this.furnaces.set(key, { coord: { ...coord }, fuel: 0, inputOre: ItemId.None, inputCount: 0, outputIngot: ItemId.None, outputCount: 0, progress: 0 });
      else if (object === TileObjectType.Turret) {
        this.turrets.set(key, { coord: { ...coord }, ammo: 0, maxAmmo: BALANCE.TURRET_MAX_AMMO, fireTimer: 0, aimAngleRad: 0, targetEnemyId: null });
        this.addPowerNodeFor(coord, 'consumer', this.turretWatts);
      } else if (object === TileObjectType.Relay) this.addPowerNodeFor(coord, 'relay', BALANCE.POWER_RELAY_WATTS);
      else if (object === TileObjectType.Gatherer) {
        this.miners.set(key, { coord: { ...coord }, vein: TileObjectType.None, progress: 0, stored: 0 });
        this.addPowerNodeFor(coord, 'consumer', MINER_WATTS);
      } else if (object === TileObjectType.AutoMiner) {
        this.miners.set(key, { coord: { ...coord }, vein: vein!, progress: 0, stored: 0, face: true });
        this.addPowerNodeFor(coord, 'consumer', MINER_WATTS);
      }
    }
    if (share < 1) return;
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      if (!isPlayerBuiltStructure(newTile.object) || newTile.objectHp >= newTile.objectMaxHp) continue;
      const tile = this.world.getTile(coord);
      tile.objectHp = tile.objectMaxHp;
      this.world.setTile(coord, tile);
    }
  }

  /** 준비가 끝나기 전에는 첫날의 해가 오후에서 멈춘다. */
  protected holdsFirstDay(nextTime: number): boolean {
    if (!this.nights || this.timeOfDay >= FIRST_DAY.HOLD_AT || nextTime < FIRST_DAY.HOLD_AT) return false;
    return isFirstDay(this.guideFlags) || (this.hasShipBase && !this.coreCoord);
  }

  /** 이어진 채굴기가 하나라도 있는지. */
  public get minerLinked(): boolean {
    const hubs = this.connectorHubs();
    return [...this.miners.values()].some((m) => m.vein !== TileObjectType.None && this.isLinked(m.coord, hubs));
  }

  /** 누구든 창을 만들면 첫날 준비가 끝나고 해가 다시 움직인다. */
  protected tickFirstDay(): void {
    if (!isFirstDay(this.guideFlags)) return;
    // 이미 밤이면(늦게 켠 월드) 배우는 시간은 끝난 것이다.
    if (this.isNight()) { this.guideFlags.add(FIRST_DAY_DONE); return; }
    const armed = this.guideFlags.has('craft:wood_spear') || [...this.players.values()].some((p) => p.layer <= 0 && FIRST_DAY.WEAPONS.some((id) => p.inventory.countOf(id) > 0));
    if (!armed) return;
    this.guideFlags.add(FIRST_DAY_DONE);
    this.emitToast('창이 생겼어요! 해가 지면 첫 밤이 와요.');
    for (const listener of this.milestoneListeners) listener();
  }

  /** 대습격을 더 부를 일이 없는지. 엔진에 넣을 심장이 모자라면 5승 뒤에도 부를 수 있다. */
  public get greatRaidDone(): boolean {
    const needsHeart = !!this.rocketState && this.rocketState.stage < 2 && (this.stock.get(ItemId.BossHeart) ?? 0) < 2;
    return (this.nights?.tier ?? 0) >= MAX_TIER && !needsHeart;
  }

  /** 낮에 코어에서 대습격에 동의한다. 접속자의 과반이면 그날 밤에 온다. */
  public callGreatRaid(playerId = this.localPlayerId): boolean {
    const n = this.nights;
    const p = this.players.get(playerId);
    if (!n || !p?.isAlive || !this.coreCoord || n.great) return false;
    if (this.greatRaidDone) return false;
    if (this.practicing) {
      this.emitToast('첫 밤 준비를 먼저 마쳐 주세요.', playerId);
      return false;
    }
    if (n.started || this.isNight()) {
      this.emitToast('대습격은 낮에 부를 수 있어요.', playerId);
      return false;
    }
    const connected = this.surfaceCrew().map((other) => other.id);
    const votes = (n.greatVotes ?? []).filter((id) => connected.includes(id) && id !== playerId);
    if (!(n.greatVotes ?? []).includes(playerId)) votes.push(playerId);
    n.greatVotes = votes;
    if (votes.length * 2 <= connected.length) {
      this.emitToast(`${p.name}님이 대습격을 부르자고 해요 (${votes.length}/${Math.floor(connected.length / 2) + 1}). 코어에서 동의할 수 있어요.`);
      return true;
    }
    Object.assign(n, { great: true, greatVotes: [], planned: false });
    this.emitToast('대습격을 불렀어요! 오늘 밤 세 방향에서 몰려와요.');
    return true;
  }

  protected winGreatRaid(n: NightState): void {
    const before = this.era;
    n.tier = Math.min(MAX_TIER, (n.tier ?? 0) + 1);
    this.announceEra(before);
    this.addStock(ItemId.BossHeart, 1, this.dangerLevel);
    this.addStock(ItemId.NestCrystal, 3, this.dangerLevel);
    this.emitToast('대습격 대장에게서 보스의 심장 1개와 괴수 핵 3개를 얻었어요.');
    this.emitToast('대습격을 막아 냈어요! 밤이 더 거세지고, 다음 시대가 가까워졌어요.');
    if (this.focusLeft) this.emitToast('코어 특화를 하나 더 고를 수 있어요. 코어를 우클릭하세요.');
  }

  protected setCoreLevel(level: 1 | 2 | 3): void {
    const core = this.coreState!;
    const cfg = CORE_LEVELS[level];
    const maxHp = Math.round(cfg.maxHp * (this.nights?.fortified ? BUILD_FX.CORE : 1));
    const hpDelta = maxHp - core.maxHp;
    core.level = level;
    core.maxHp = maxHp;
    core.hp = Math.min(maxHp, core.hp + Math.max(0, hpDelta));
    this.coreBuildRadius = cfg.buildRadius;
    this.threat.coreLevel = level;
    const tile = this.world.getTile(core.coord);
    if (tile.object === TileObjectType.Core) {
      tile.objectMaxHp = maxHp;
      tile.objectHp = core.hp;
      this.world.setTile(core.coord, tile);
    }
    this.syncCorePowerNode();
  }

  public recoverFromGameOver(): boolean {
    if (this.hardcore) {
      this.emitToast('하드코어 모드에서는 복구할 수 없습니다.');
      return false;
    }
    if (!this.coreState) return false;
    this.coreState.hp = this.coreState.maxHp;
    this.coreState.pulseTimer = 0;
    this.coreState.emergencyShieldActiveTimer = 0;
    if (this.hasPoweredModule('barrier')) {
      this.coreState.barrierHp = this.coreState.barrierMaxHp;
      this.coreState.barrierRegenDelayTimer = 0;
    }
    if (this.rocketState && (this.rocketState.status === 'charging' || this.rocketState.status === 'launching')) {
      this.rocketState.status = 'assembling';
      this.rocketState.powerPaused = false;
      this.rocketState.boardedPlayerIds = [];
      this.rocketState.launchCountdown = BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS;
    }
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.grenades.length = 0;
    this.sporeClouds.length = 0;
    this.wokenSites.clear();
    this.activeWaveInProgress = false;
    this.raidEntries = [];
    this.threat.isWarningActive = false;
    this.threat.timeUntilNextWave = 0;
    for (const nest of this.nests) { nest.signalWarning = undefined; nest.agitation = 0; }
    // 코어를 잃은 밤은 여기서 끝나고, 다음 날 같은 밤을 다시 준비한다.
    if (this.nights?.started) Object.assign(this.nights, { lost: true, attacks: [], sent: this.nights.waves });
    for (const pl of this.players.values()) {
      this.respawnPlayerAtCore(pl);
    }
    this.phase = GamePhase.ActiveDefense;
    this.emitToast('직전 안전 백업으로 복구했습니다!');
    return true;
  }
}
