import { STARTING_STOCK } from '../build';
import { GATHER_REACH, MINER_WATTS } from '../industry';
import { TRAY_WATTS } from '../farming';
import { BALANCE, CORE_LEVELS } from '../../config/balance';
import { Inventory } from '../../items/inventory';
import { ItemId, getItemDefinition } from '../../items/itemTypes';
import { offsetTile, tileKey, type TileCoord } from '../../world/coords';
import { GroundType, TileObjectType, type TileSize } from '../../world/types';
import { FIRST_DAY_START } from '../firstDay';
import { isCrashLayout, createTileWithObject } from '../../world/worldGenerator';
import { PlayerState } from '../playerState';
import { CORE_OUT, surveySite, type SiteView } from '../baseSite';
import { CHEST_INVENTORY_SLOTS, GamePhase, NATURE, RIDGE } from './shared';
import { SimIndustry } from './industry';

/** 함선에서 이만큼 안에 있어야 코어를 켜거나 꺼낸다(칸). 선체가 7칸이라 넉넉히 둔다. */
const SHIP_REACH = 7;

/** 물건 놓기와 기지 세우기. */
export abstract class SimPlacing extends SimIndustry {
  // 뒤 묶음이 채우는 것
  public abstract canPlaceObjectAt(target: TileCoord, objType: TileObjectType, playerId?: string, size?: TileSize): boolean;

  protected tryPlaceItemFor(p: PlayerState, target: TileCoord, objType: TileObjectType,
    pay: () => void = () => { p.inventory.removeAt(p.selectedHotbarSlot, 1); }, size?: TileSize): boolean {
    if (target.layer > 0) { this.emitToast('아직은 놓을 수 없어요. 본대에 닿은 뒤에 놓아요.', p.id); return false; }
    const existing = this.world.getTile(target);
    if (existing.ground === GroundType.Lava) {
      this.emitToast('용암 위에는 설치할 수 없습니다.', p.id);
      return false;
    }
    if (objType === TileObjectType.GeothermalGenerator && existing.ground !== GroundType.GeothermalVent) {
      this.emitToast('지열 발전기는 지열 분출구 위에만 설치할 수 있습니다.', p.id);
      return false;
    }
    if (target.layer < 0 && (objType === TileObjectType.SolarPanel || objType === TileObjectType.Core || objType === TileObjectType.RocketPad)) {
      this.emitToast('지하에는 설치할 수 없어요.', p.id);
      return false;
    }
    const vein = objType === TileObjectType.AutoMiner ? this.veinBeside(target) : undefined;
    if (objType === TileObjectType.AutoMiner && vein === undefined) {
      this.emitToast('채굴기는 일반 광맥 바로 옆에 지어요. 티타늄은 직접 캐야 해요.', p.id);
      return false;
    }
    if (objType === TileObjectType.Gatherer && !this.gatherSources(target).length) {
      this.emitToast(`채집기는 나무나 바위 ${GATHER_REACH}칸 안에 지어요.`, p.id);
      return false;
    }
    if (existing.object !== TileObjectType.None && existing.object !== TileObjectType.AlienGrass &&
        !(existing.object === TileObjectType.GeothermalVent && objType === TileObjectType.GeothermalGenerator)) {
      this.emitToast('빈 타일에만 설치할 수 있습니다.', p.id);
      return false;
    }
    if (objType !== TileObjectType.Core && objType !== TileObjectType.OutpostCore && !this.isInBuildArea(target)) {
      this.emitToast('건설 영역 밖입니다. F2로 영역을 확인하고 코어에 이어진 연결기로 넓히세요.', p.id);
      return false;
    }
    if (objType === TileObjectType.RocketPad) {
      if (!this.coreState || this.coreState.level < 3) {
        this.emitToast('탈출 로켓은 코어 Lv.3 달성 후 건설할 수 있습니다.', p.id);
        return false;
      }
      if (this.rocketState) {
        this.emitToast('탈출 로켓은 월드당 1기만 건설할 수 있습니다.', p.id);
        return false;
      }
    }
    if (!this.canPlaceObjectAt(target, objType, p.id)) {
      this.emitToast('캐릭터 위치나 설치 불가 지점입니다.', p.id);
      return false;
    }

    // Co-op consensus rule (v0.5 §4-1): with 2+ connected players, placing Core proposes a candidate
    if (objType === TileObjectType.Core && !this.hasShipBase && this.getConnectedPlayers().length >= 2) {
      this.coreProposal = {
        coord: { ...target },
        proposerId: p.id,
        approvals: [p.id],
        okRadius: BALANCE.CORE_PROPOSAL_OK_RADIUS,
      };
      this.emitToast(
        `${p.name}님이 기지 후보 (${target.x}, ${target.y})를 제안했습니다! 전원 반경 ${BALANCE.CORE_PROPOSAL_OK_RADIUS}타일 내 OK 필요`,
      );
      return true;
    }

    if (objType === TileObjectType.Core) {
      p.inventory.removeAt(p.selectedHotbarSlot, 1);
      this.commitCorePlacement(target);
      if (this.hasShipBase) {
        this.ensureCrystal(target);
        this.openBase(target);
        this.emitToast(`함선 AI · ${p.name}님이 고른 자리에 비상 기지를 세웠어요. 이제 이 둘레에서는 기계가 돌아가요.`);
      }
      return true;
    }

    const placed = createTileWithObject(existing.ground, existing.biome, objType);
    this.world.setTile(target, size ? { ...placed, size } : placed);
    pay();
    this.stats.structuresBuilt += 1;

    if (objType === TileObjectType.Chest) {
      this.chests.set(tileKey(target), new Inventory(CHEST_INVENTORY_SLOTS));
      this.emitToast('보관·보급 상자를 설치했습니다.', p.id);
    } else if (objType === TileObjectType.Workbench) {
      this.threat.addActivity(2);
      this.emitToast('제작대를 놓았어요. 곁에서 C를 눌러 건물과 장비를 만드세요.', p.id);
    } else if (objType === TileObjectType.Furnace) {
      this.furnaces.set(tileKey(target), {
        coord: { ...target },
        fuel: 0,
        inputOre: ItemId.None,
        inputCount: 0,
        outputIngot: ItemId.None,
        outputCount: 0,
        progress: 0,
      });
      this.threat.addActivity(2.5);
      this.emitToast('설치했어요. 연결기로 이어 두면 알아서 일해요.', p.id);
    } else if (objType === TileObjectType.Turret) {
      this.turrets.set(tileKey(target), {
        coord: { ...target },
        ammo: 0,
        maxAmmo: BALANCE.TURRET_MAX_AMMO,
        fireTimer: 0,
        aimAngleRad: 0,
        targetEnemyId: null,
      });
      this.threat.addActivity(4);
      this.addPowerNodeFor(target, 'consumer', this.turretWatts);
      this.power.autoLink(tileKey(target));
      this.emitToast(
        (this.isLinked(target) ? '포탑 설치 완료! 알아서 쏴요.' : '포탑 설치 완료. 연결기로 이어야 쏴요.'),
        p.id,
      );
    } else if (objType === TileObjectType.Relay) {
      this.addPowerNodeFor(target, 'relay', BALANCE.POWER_RELAY_WATTS);
      this.power.autoLink(tileKey(target));
      this.threat.addActivity(1);
      this.emitToast(
        (this.isLinked(target) ? `연결기 설치 완료! 둘레 ${this.connectRadius}칸의 설비가 이어져요.` : `코어나 이어진 연결기에서 ${this.connectRadius}칸 안에 놓아야 이어져요.`),
        p.id,
      );
    } else if (objType === TileObjectType.Generator) {
      this.generators.set(tileKey(target), { coord: { ...target }, fuelSeconds: 0 });
      this.addPowerNodeFor(target, 'generator', 0);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(3);
      this.emitPlaced(p.id, linked,
        linked ? '연료 발전기 설치 완료! (우클릭으로 나무 투입 · 나무 1개 = 20초 · 60W)' : '발전기 설치 완료. 중계기/코어 16타일 안에 두어야 연결됩니다.'
      );
    } else if (objType === TileObjectType.Battery) {
      this.addPowerNodeFor(target, 'battery', 0);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(1.5);
      this.emitPlaced(p.id, linked,
        linked ? '배터리 설치 완료! 남는 전력을 저장합니다.' : '배터리 설치 완료. 중계기/코어 16타일 안에 두어야 연결됩니다.'
      );
    } else if (objType === TileObjectType.SolarPanel) {
      this.solarPanels.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'generator', 0);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(1.5);
      this.emitPlaced(p.id, linked,
        linked ? `태양광 패널 설치 완료! (낮 최대 ${BALANCE.POWER_SOLAR_DAY_WATTS}W / 밤 0W)` : '태양광 패널 설치 완료. 중계기/코어 16타일 안에 두어야 연결됩니다.'
      );
    } else if (objType === TileObjectType.OxygenGenerator) {
      this.oxygenGenerators.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'consumer', BALANCE.POWER_OXYGEN_GENERATOR_WATTS);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(2);
      this.emitPlaced(p.id, linked,
        linked ? `산소 발생기 설치 완료! (반경 ${BALANCE.OXYGEN_GENERATOR_RADIUS}타일, 소비 ${BALANCE.POWER_OXYGEN_GENERATOR_WATTS}W)` : '산소 발생기 설치 완료. 중계기/코어 16타일 안에 두어야 연결됩니다.'
      );
    } else if (objType === TileObjectType.GeothermalGenerator) {
      this.geothermalGenerators.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'generator', 0);
      this.power.setSupply(tileKey(target), BALANCE.POWER_GEOTHERMAL_WATTS);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(4);
      this.emitPlaced(p.id, linked,
        linked ? `지열 발전기 설치 완료! (상시 ${BALANCE.POWER_GEOTHERMAL_WATTS}W 발전)` : '지열 발전기 설치 완료. 중계기/코어 16타일 안에 두어야 연결됩니다.'
      );
    } else if (objType === TileObjectType.RocketPad) {
      this.rocketState = {
        coord: { ...target },
        hp: BALANCE.ROCKET_MAX_HP,
        maxHp: BALANCE.ROCKET_MAX_HP,
        stage: 0,
        status: 'assembling',
        chargeSeconds: 0,
        chargeTargetSeconds: BALANCE.ROCKET_CHARGE_SECONDS,
        chargeWaveTimer: BALANCE.ROCKET_CHARGE_WAVE_INTERVAL,
        launchCountdown: BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS,
        boardedPlayerIds: [],
        powerPaused: false,
      };
      this.threat.addActivity(6);
      this.emitToast('🚀 탈출 로켓 자리를 잡았어요. 연결기로 잇고 우클릭해 동체부터 조립해요.', p.id);
    } else if (objType === TileObjectType.Assembler) {
      this.assemblers.set(tileKey(target), {
        coord: { ...target },
        recipeId: null,
        progress: 0,
        craftSeconds: 3.0,
        outputId: ItemId.None,
        outputCount: 0,
        outputMaxStack: BALANCE.ASSEMBLER_OUTPUT_MAX,
        status: 'idle',
      });
      this.addPowerNodeFor(target, 'consumer', BALANCE.POWER_ASSEMBLER_WATTS);
      this.power.autoLink(tileKey(target));
      this.threat.addActivity(2.5);
      this.emitToast('설치했어요. 연결기로 이어 두면 알아서 일해요.', p.id);
    } else if (objType === TileObjectType.ResearchStation) {
      this.researchStations.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'consumer', BALANCE.POWER_RESEARCH_STATION_WATTS);
      this.power.autoLink(tileKey(target));
      this.threat.addActivity(2.0);
      this.emitToast('연구소를 지었어요. 연결기로 잇고 우클릭해 연구를 골라 주세요.', p.id);
    } else if (objType === TileObjectType.Gatherer || objType === TileObjectType.AutoMiner) {
      this.miners.set(tileKey(target), { coord: { ...target }, vein: vein ?? TileObjectType.None, progress: 0, stored: 0, ...(vein === undefined ? {} : { face: true }) });
      this.addPowerNodeFor(target, 'consumer', MINER_WATTS);
      this.power.autoLink(tileKey(target));
      if (vein !== undefined) this.threat.addActivity(2.0);
      this.emitToast(this.isLinked(target) ? '설치했어요. 기본 자원을 모으기 시작해요.' : '설치했어요. 연결기로 기지까지 이어 주세요.', p.id);
    } else if (objType === TileObjectType.GrowTray) {
      this.addPowerNodeFor(target, 'consumer', TRAY_WATTS);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.emitToast(linked ? `재배판 설치! 씨앗을 들고 우클릭해 심어요 (${TRAY_WATTS}W)` : '재배판 설치. 중계기/코어 16타일 안에 두어야 자라요.', p.id);
    } else if (objType === TileObjectType.ElectricLamp) {
      this.electricLamps.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'consumer', BALANCE.POWER_ELECTRIC_LAMP_WATTS);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(0.5);
      this.emitToast(
        linked
          ? `전기 조명 설치 완료! (반경 ${BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS}타일 · ${BALANCE.POWER_ELECTRIC_LAMP_WATTS}W)`
          : '전기 조명 설치 완료. 중계기/코어 16타일 안에 두어야 점등됩니다.',
        p.id,
      );
    } else if (objType === TileObjectType.VibrationSensor) {
      this.vibrationSensors.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'consumer', BALANCE.POWER_VIBRATION_SENSOR_WATTS);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(1.0);
      this.emitToast(
        linked
          ? `진동 센서 설치 완료! (땅굴 좀비 감지 ${BALANCE.VIBRATION_SENSOR_RADIUS}타일 · ${BALANCE.POWER_VIBRATION_SENSOR_WATTS}W)`
          : '진동 센서 설치 완료. 중계기/코어 16타일 안에 두어야 작동합니다.',
        p.id,
      );
    } else if (objType === TileObjectType.DecoyBeacon) {
      this.decoyBeacons.set(tileKey(target), { ...target });
      this.addPowerNodeFor(target, 'consumer', BALANCE.POWER_DECOY_BEACON_WATTS);
      const linked = this.power.autoLink(tileKey(target)) !== null;
      this.threat.addActivity(1.5);
      this.emitToast(
        linked
          ? `미끼 설비 설치 완료! (불빛 좀비 유인 ${BALANCE.DECOY_BEACON_LURE_RADIUS}타일 · ${BALANCE.POWER_DECOY_BEACON_WATTS}W)`
          : '미끼 설비 설치 완료. 중계기/코어 16타일 안에 두어야 작동합니다.',
        p.id,
      );
    } else if (objType === TileObjectType.PowerSwitch || objType === TileObjectType.ElectricFence || objType === TileObjectType.DischargeCoil) {
      const kind = objType === TileObjectType.PowerSwitch ? 'switch' : objType === TileObjectType.ElectricFence ? 'fence' : 'coil';
      this.addPowerNodeFor(target, kind, kind === 'switch' ? 0 : kind === 'fence' ? BALANCE.POWER_FENCE_WATTS : BALANCE.POWER_COIL_WATTS);
      this.power.autoLink(tileKey(target));
      if (kind === 'switch') this.emitToast('전력 스위치 설치 · 우클릭으로 하위 가지를 켜거나 꺼요. 다음 설비를 스위치 가까이 배치하세요.', p.id);
      if (kind === 'coil') this.emitToast('방전 코일 설치 · 적 감지 시 자동 방전해요. 4타일 안의 팀원도 피해를 입어요.', p.id);
    } else if (objType === TileObjectType.ReinforcedWall || objType === TileObjectType.SteelWall) {
      this.threat.addActivity(0.4);
    } else {
      this.threat.addActivity(0.25);
    }

    this.guideFlags.add(`placed:${objType}`);
    if (objType === TileObjectType.Workbench) this.guideFlags.add('built:workbench');
    if (objType === TileObjectType.Furnace) this.guideFlags.add('built:furnace');
    if (objType === TileObjectType.Torch || objType === TileObjectType.ElectricLamp) this.guideFlags.add('light-built');
    return true;
  }

  protected commitCorePlacement(target: TileCoord): void {
    const existing = this.world.getTile(target);
    const placed = createTileWithObject(existing.ground, existing.biome, TileObjectType.Core);
    this.world.setTile(target, placed);
    this.stats.structuresBuilt += 1;

    // 코어는 하나뿐이다. 접속을 끊은 사람의 가방에 남은 것까지 치운다.
    this.dropCoreKits();

    this.coreCoord = { ...target };
    for (const [id, count] of STARTING_STOCK) this.addStock(id, count);
    this.coreProposal = null;
    this.coreBuildRadius = CORE_LEVELS[1].buildRadius;
    this.coreState = {
      coord: { ...target },
      hp: CORE_LEVELS[1].maxHp,
      maxHp: CORE_LEVELS[1].maxHp,
      pulseTimer: 0,
      pulseInterval: BALANCE.CORE_PULSE_INTERVAL,
      lastDamagedTimer: 0,
      level: 1,
      modules: [],
      barrierHp: 0,
      barrierMaxHp: 0,
      barrierRegenDelayTimer: 0,
      emergencyShieldCooldown: 0,
      emergencyShieldActiveTimer: 0,
      repairDrones: [],
    };
    this.phase = GamePhase.ActiveDefense;
    this.addPowerNodeFor(target, 'core', 0);
    this.relinkOrphanPowerNodes();
    const respawn = offsetTile(target, 0, 1);
    for (const pl of this.players.values()) {
      pl.respawnCoord = respawn;
    }
    this.revealFogAround(target.x + 0.5, target.y + 0.5, target.layer, BALANCE.CORE_FOG_REVEAL_RADIUS_TILES);
    this.threat.coreLevel = 1;
    this.threat.setScaling(this.surfaceCrew().length, this.difficulty);
    this.threat.activate();
    this.initInitialNests();
    this.threat.timeUntilNextWave = 0;
    this.emitToast('기지 코어를 설치했어요. 설비를 가동하면 활동 신호가 넓어져요.');
    for (const listener of this.corePlacedListeners) {
      listener(target);
    }
  }

  public approveCoreProposal(playerId = this.localPlayerId): { ok: boolean; reason?: string } {
    if (this.phase !== GamePhase.BaseSelection || !this.coreProposal) {
      return { ok: false, reason: 'no_proposal' };
    }
    const p = this.players.get(playerId);
    if (!p || !p.connected) {
      return { ok: false, reason: 'not_connected' };
    }
    const dx = p.x - (this.coreProposal.coord.x + 0.5);
    const dy = p.y - (this.coreProposal.coord.y + 0.5);
    if (dx * dx + dy * dy > this.coreProposal.okRadius * this.coreProposal.okRadius) {
      this.emitToast(`후보 위치 반경 ${this.coreProposal.okRadius}타일 안으로 이동해야 OK할 수 있습니다!`, playerId);
      return { ok: false, reason: 'too_far' };
    }
    if (!this.coreProposal.approvals.includes(playerId)) {
      this.coreProposal.approvals.push(playerId);
    }
    const connected = this.getConnectedPlayers();
    if (connected.every((cp) => this.coreProposal!.approvals.includes(cp.id))) {
      this.commitCorePlacement(this.coreProposal.coord);
    } else {
      this.emitToast(`${p.name}님 OK! (${this.coreProposal.approvals.length}/${connected.length})`);
    }
    return { ok: true };
  }

  public rejectCoreProposal(playerId = this.localPlayerId): void {
    if (!this.coreProposal) return;
    const p = this.players.get(playerId);
    this.coreProposal = null;
    this.emitToast(`${p?.name ?? '팀원'}님이 다른 위치를 보자고 제안했습니다. 후보 초기화`);
  }

  /** 추락한 함선에 코어가 있는 월드. 그 자리에 켜거나, 코어를 들고 가 다른 곳에 세운다. */
  public get hasShipBase(): boolean {
    return isCrashLayout(this.world.generator.layout);
  }

  protected wreckRewards(): { id: ItemId; count: number }[] {
    return [{ id: ItemId.MechanicalPart, count: 2 }, { id: ItemId.IronOre, count: 5 }, this.world.generator.scoutRoute.bonus];
  }

  protected grantRewards(p: PlayerState, rewards: readonly { id: ItemId; count: number }[]): void {
    const leftovers = rewards.flatMap(({ id, count }) => { const left = p.inventory.addItem(id, count); return left ? [{ id, count: left }] : []; });
    if (leftovers.length) this.dropBags.push({ id: this.nextEntityId++, x: p.x, y: p.y, layer: p.layer, items: leftovers });
  }

  /** 함선이 접혀 기지가 된다. 선체 자리는 비우고 해치 자리에 코어가 선다. */
  protected activateShipBase(p: PlayerState): void {
    const [x, y] = this.world.generator.scoutRoute.wreck;
    for (let dy = -2; dy <= 0; dy++) for (let dx = -3; dx <= 3; dx++) {
      const coord = { x: x + dx, y: y + dy, layer: 0 };
      const tile = this.world.getTile(coord);
      if (tile.object === TileObjectType.WreckHull) this.world.setTile(coord, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
    }
    this.salvageShip(p);
    this.commitCorePlacement({ x, y, layer: 0 });
    this.openBase({ x, y, layer: 0 });
    this.emitToast('함선 AI · 철컥, 철컥. 함선을 비상 기지로 전환했어요. 쓸 만한 부품도 회수했어요.');
  }

  /** 함선의 부품은 코어를 처음 꺼내거나 켤 때 한 번만 준다. */
  private salvageShip(p: PlayerState): void {
    if (this.guideFlags.has(CORE_OUT)) return;
    this.guideFlags.add('found:wreck');
    this.grantRewards(p, this.wreckRewards());
  }

  private openBase(at: TileCoord): void {
    this.raiseRidges(at);
    this.guideFlags.add(FIRST_DAY_START);
    for (const listener of this.milestoneListeners) listener();
  }

  private dropCoreKits(): void {
    for (const p of this.players.values()) {
      const held = p.inventory.countOf(ItemId.CoreKit);
      if (held) p.inventory.removeItem(ItemId.CoreKit, held);
    }
  }

  /** 함선 곁에서 고른다: 여기에 기지를 켜거나(here), 코어를 꺼내 들고 간다(carry). */
  public tryShipBase(choice: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p?.isAlive || p.layer !== 0 || !this.hasShipBase || this.coreCoord || (choice !== 'here' && choice !== 'carry')) return false;
    const [x, y] = this.world.generator.scoutRoute.wreck;
    if (Math.hypot(p.x - x - 0.5, p.y - y - 0.5) > SHIP_REACH) { this.emitToast('함선 곁에서 고를 수 있어요.', playerId); return false; }
    if (choice === 'here') { this.activateShipBase(p); return true; }
    const holder = [...this.players.values()].find((o) => o.connected && o.inventory.countOf(ItemId.CoreKit) > 0);
    if (holder) { this.emitToast(holder === p ? '코어는 이미 가방에 있어요. 손에 들고 빈 땅을 눌러 세워요.' : `코어는 ${holder.name}님이 들고 있어요.`, playerId); return false; }
    // 들고 나간 사람이 접속을 끊었으면 그 코어는 함선으로 돌아온 것으로 본다.
    this.dropCoreKits();
    if (p.inventory.addItem(ItemId.CoreKit, 1) > 0) { this.emitToast('가방이 가득 찼어요. 한 칸을 비우고 다시 꺼내요.', playerId); return false; }
    // 꺼내자마자 손에 들려 있게 한다.
    const at = Array.from({ length: p.inventory.slotCount }, (_, i) => i).find((i) => p.inventory.getSlot(i).id === ItemId.CoreKit)!, hand = p.selectedHotbarSlot;
    if (at !== hand) p.inventory.swapSlots(at, hand);
    this.salvageShip(p);
    this.guideFlags.add(CORE_OUT);
    this.emitToast(`함선 AI · ${p.name}님이 코어를 꺼냈어요. 손에 들고 마음에 드는 빈 땅을 누르면 그곳이 기지가 돼요.`);
    return true;
  }

  /** 이 자리에 기지를 세우면 둘레에 무엇이 있는지. */
  public baseSite(at: { x: number; y: number }): SiteView { return surveySite(this.world, at); }

  /** 기지를 올리려면 크리스탈이 있어야 한다. 가까이에 광맥이 없는 자리에는 하나가 드러난다. */
  private ensureCrystal(core: TileCoord): void {
    if (this.baseSite(core).crystal !== null) return;
    for (let r = 5; r <= 9; r++) for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + this.nestRand(core.x, core.y) * 6;
      const at = { x: core.x + Math.round(Math.cos(a) * r), y: core.y + Math.round(Math.sin(a) * r), layer: core.layer }, tile = this.world.getTile(at);
      if (tile.ground === GroundType.Lava || (tile.object !== TileObjectType.None && tile.object !== TileObjectType.AlienGrass && !NATURE.has(tile.object))) continue;
      if ([...this.players.values()].some((p) => p.layer === at.layer && Math.hypot(p.x - at.x - 0.5, p.y - at.y - 0.5) < 1.5)) continue;
      this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.CopperOreWall));
      return;
    }
  }

  /**
   * 기지 둘레에 바위 능선 셋을 세워 길목을 만든다. 적은 돌아서 오고, 사람은 캐서 뚫을 수 있다.
   * 기지를 켤 때 한 번만 하므로 이미 켠 월드의 지형은 바뀌지 않는다.
   */
  protected raiseRidges(core: TileCoord): void {
    const first = this.nestRand(8801, 1) * Math.PI * 2;
    for (let i = 0; i < RIDGE.COUNT; i++) {
      const mid = first + (i / RIDGE.COUNT) * Math.PI * 2 + (this.nestRand(8803 + i, 1) - 0.5) * 0.5;
      for (let a = -RIDGE.HALF; a <= RIDGE.HALF; a += 1 / RIDGE.RADIUS / 1.5) {
        for (const r of [RIDGE.RADIUS, RIDGE.RADIUS + 1]) {
          const at = { x: Math.floor(core.x + 0.5 + Math.cos(mid + a) * r), y: Math.floor(core.y + 0.5 + Math.sin(mid + a) * r), layer: core.layer };
          if (!this.world.isInBounds(at)) continue;
          const tile = this.world.getTile(at);
          if (tile.ground === GroundType.Lava || (tile.object !== TileObjectType.None && tile.object !== TileObjectType.AlienGrass)) continue;
          if ([...this.players.values()].some((p) => Math.hypot(p.x - at.x - 0.5, p.y - at.y - 0.5) < 1.5)) continue;
          this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.StoneWall));
        }
      }
    }
  }

  /** 함선 복원 1단계: 가방과 창고의 재료를 필요한 만큼만 넣는다. */
  protected contributeToShip(p: PlayerState, coord: TileCoord): void {
    const needs = [
      { id: ItemId.Wood, need: BALANCE.SHIP_POWER_WOOD },
      { id: ItemId.Stone, need: BALANCE.SHIP_POWER_STONE },
      { id: ItemId.CopperOre, need: BALANCE.SHIP_POWER_COPPER_ORE },
    ];
    const given = (id: ItemId): number => this.shipContributions.get(id) ?? 0;
    const progress = (): string =>
      needs.map(({ id, need }) => `${getItemDefinition(id).displayName} ${given(id)}/${need}`).join(' · ');

    // 창고가 있는 규칙에서는 손에 들지 않아도 창고 재료를 차례로 넣는다.
    const wanted = needs.find(({ id, need: total }) => given(id) < total && this.teamCount(id, p.id) > 0);
    const amount = wanted ? Math.min(wanted.need - given(wanted.id), this.teamCount(wanted.id, p.id) - (0)) : 0;
    if (!wanted || amount <= 0 || !this.takeMaterial(p, wanted.id, amount)) {
      this.emitToast(`함선 AI · 비상 전원 복원 ${progress()} (${'창고에 재료를 모아 우클릭'})`, p.id);
      return;
    }
    this.shipContributions.set(wanted.id, given(wanted.id) + amount);

    if (needs.every(({ id, need }) => given(id) >= need)) {
      const tile = this.world.getTile(coord);
      this.world.setTile(coord, createTileWithObject(tile.ground, tile.biome, TileObjectType.RestoredWreck));
      this.emitToast(`함선 AI · ${p.name}님이 마지막 재료를 넣어 비상 전원이 돌아왔어요! 이제 우클릭으로 함선 창고를 열 수 있어요.`);
      for (const listener of this.milestoneListeners) listener();
      return;
    }
    this.emitToast(`${p.name}님이 함선에 ${getItemDefinition(wanted.id).displayName} ${amount}개를 넣었어요. ${progress()}`);
  }
}
