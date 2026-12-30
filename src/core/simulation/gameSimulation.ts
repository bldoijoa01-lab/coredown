import { isPlot } from './farming';
import { SURVIVAL_FX } from './skills';
import { NAMED_RAIDS } from './namedRaids';
import { BALANCE } from '../config/balance';
import { ItemCategory, ItemId, ToolKind, getItemDefinition } from '../items/itemTypes';
import { offsetTile, tileKey, type TileCoord } from '../world/coords';
import { cabinThingAt } from '../world/cabin';
import { TileObjectType } from '../world/types';
import { isFirstDay } from './firstDay';
import { nextPrologueWave } from './prologue';
import { createTileWithObject } from '../world/worldGenerator';
import { NEST_MODIFIERS } from './nestCatalog';
import { HOTBAR_SLOT_COUNT, PlayerState, createEmptyInput, stillInput, type PlayerInputState } from './playerState';
import { GLOVES_COOLDOWN_MULT } from './relics';
import { GamePhase, type WaveWarningEvent, isStorageObject, isPlayerBuiltStructure, TRAPS } from './sim/shared';
import { SimEnemies } from './sim/enemies';

export {
  CHEST_INVENTORY_SLOTS,
  GamePhase,
  type GameSimulationOptions,
  type TileBrokenEvent,
  type TileDamagedEvent,
  type MeleeSwingEvent,
  type ExplosionEvent,
  type CorePulseEvent,
  type WaveWarningEvent,
  type RaidReportEntry,
  type RaidReport,
  type ShotEvent,
  isStorageObject,
  CHAT_MAX_LENGTH,
  SIZED_FLAG,
  HELP,
  DODGE,
  type RemovedModules,
} from './sim/shared';

/**
 * 게임 규칙의 겉모습. 한 틱의 순서와 우클릭 나누기만 여기에 두고, 나머지는 `sim/`의 묶음이 차례로 물려받는다.
 * 새 규칙은 알맞은 묶음에 넣는다. 앞 묶음이 뒤 묶음의 것을 부를 때만 `abstract`로 적는다.
 */
export class GameSimulation extends SimEnemies {
  protected get whole(): GameSimulation { return this; }

  public tick(dt: number, input: PlayerInputState, isNight = false): void {
    const inputs = new Map<string, PlayerInputState>();
    inputs.set(this.localPlayerId, input);
    this.tickMultiplayer(dt, inputs, isNight);
  }

  /** 접속한 모두가 쓰러져 아침을 기다리는 중인지. */
  public get fastForward(): boolean {
    if (!this.coreCoord || !this.nights || isFirstDay(this.guideFlags)) return false;
    const connected = this.surfaceCrew();
    return connected.length > 0 && connected.every((p) => !p.isAlive);
  }

  protected stepWorld(
    dt: number,
    inputs: ReadonlyMap<string, PlayerInputState>,
    isNight = false,
  ): void {
    const safeDt = dt < 0 ? 0 : dt;
    if (this.phase === GamePhase.GameOver || this.phase === GamePhase.Victory) {
      return;
    }
    const nextTime = this.timeOfDay + (safeDt * this.nightPace) / BALANCE.DAY_CYCLE_SECONDS;
    if (!this.holdsFirstDay(nextTime)) {
      this.day += Math.floor(nextTime);
      this.timeOfDay = nextTime % 1;
    }
    isNight = this.isNight();

    if (this.phase === GamePhase.ActiveDefense) {
      this.stats.survivedSeconds += safeDt;
    }

    const connected = this.getConnectedPlayers();
    const beingRevivedBy = new Map<string, PlayerState>();

    // Co-op revive pass: alive player holding E/interact within REVIVE_RADIUS pauses bleedout & revives
    for (const reviver of connected) {
      if (!reviver.isAlive) continue;
      const inp = inputs.get(reviver.id);
      if (!inp?.interactHeld) continue;
      for (const target of connected) {
        if (target.id === reviver.id || target.lifeState !== 'downed' || target.layer !== reviver.layer) {
          continue;
        }
        const dx = target.x - reviver.x;
        const dy = target.y - reviver.y;
        if (dx * dx + dy * dy <= BALANCE.REVIVE_RADIUS * BALANCE.REVIVE_RADIUS) {
          if (!beingRevivedBy.has(target.id)) {
            beingRevivedBy.set(target.id, reviver);
          }
        }
      }
    }

    for (const p of connected) {
      const raw = inputs.get(p.id) ?? createEmptyInput(p.selectedHotbarIndex), inp = this.making(p.id) ? stillInput(raw) : raw;
      if (inp.moveX || inp.moveY) this.guideFlags.add('move');
      if (inp.dashPressed && p.dashCooldownTimer <= 0 && p.isAlive) {
        this.guideFlags.add('dash');
        if (!p.isDashing && this.hasCard('bombbag')) this.dropBomb(p);
      }
      if (typeof inp.suitColor === 'string' && /^#[a-f0-9]{6}$/i.test(inp.suitColor)) p.color = inp.suitColor;
      if (typeof inp.visorColor === 'string' && /^#[a-f0-9]{6}$/i.test(inp.visorColor)) p.visorColor = inp.visorColor;
      if (inp.toggleHotbarSetPressed) {
        p.toggleHotbarSet();
      } else if (inp.selectedHotbarSlot >= 0 && inp.selectedHotbarSlot < HOTBAR_SLOT_COUNT) {
        p.selectedHotbarIndex = inp.selectedHotbarSlot;
      }

      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - safeDt);
      if (p.perfectSeconds > 0) p.perfectSeconds = Math.max(0, p.perfectSeconds - safeDt);
      if (p.hurtFlashTimer > 0) p.hurtFlashTimer = Math.max(0, p.hurtFlashTimer - safeDt);
      if (p.swingCooldownTimer > 0) p.swingCooldownTimer = Math.max(0, p.swingCooldownTimer - safeDt);
      if (p.attackCooldownTimer > 0) p.attackCooldownTimer = Math.max(0, p.attackCooldownTimer - safeDt);

      const reviver = beingRevivedBy.get(p.id);
      this.updatePlayerLifecycleFor(p, safeDt, inp, reviver);

      if (p.isAlive) {
        const aimDx = inp.aimWorldX - p.x;
        const aimDy = inp.aimWorldY - p.y;
        if (aimDx * aimDx + aimDy * aimDy > 0.0001) {
          p.aimAngleRad = Math.atan2(aimDy, aimDx);
        }

        if (inp.skillPressed) this.trySkill(p, inp.skillPressed);
        this.updateMovementAndDashFor(p, safeDt, inp);
        this.acceptClaimedPosition(p, inp, safeDt);
        this.tickRush(p, safeDt);
        this.tickWhirl(p, safeDt);
        this.tickStar(p, safeDt);
        const curKey = tileKey(p.currentTileCoord);
        if (curKey !== this.lastFogByPlayer.get(p.id)) {
          this.lastFogByPlayer.set(p.id, curKey);
          this.revealFogAround(p.x, p.y, p.layer, BALANCE.FOG_REVEAL_RADIUS_TILES * (this.hasUnlock('survival', SURVIVAL_FX.SIGHT_AT, p.id) ? SURVIVAL_FX.SIGHT : 1));
        }

        this.tryPickupDropBagsFor(p);
        this.validateOpenModalsFor(p);

        if (inp.interactPressed) {
          this.handleInteractFor(p, inp.aimWorldX, inp.aimWorldY);
        }
        if (inp.primaryPressed) p.gather = null;
        this.tickGather(p, safeDt);
        this.handRepair(p, safeDt, inp, beingRevivedBy);

        // 설치에 쓴 클릭은 버튼을 뗄 때까지 채굴로 이어지지 않는다.
        if (!inp.primaryHeld || inp.primaryPressed) p.primaryLocked = false;

        if (inp.primaryHeld || inp.primaryPressed) {
          const wasReady = p.attackCooldownTimer <= 0;
          const couldSwing = p.swingCooldownTimer <= 0;
          this.handlePrimaryActionFor(p, inp);
          if (p.inventory.countOf(ItemId.SwiftGloves) > 0) {
            if (wasReady) p.attackCooldownTimer *= GLOVES_COOLDOWN_MULT;
            if (couldSwing) p.swingCooldownTimer *= GLOVES_COOLDOWN_MULT;
          }
        }
      } else {
        p.rush = null;
        p.rushTimer = 0;
        p.whirlTimer = 0;
        p.starTimer = 0;
        p.riding = false;
        p.isMoving = false;
        p.gather = null;
        p.openChestCoord = null;
        p.openFurnaceCoord = null;
        p.openCoreConsole = false;
        p.openRocketConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
        if (this.rocketState) {
          this.rocketState.boardedPlayerIds = this.rocketState.boardedPlayerIds.filter((bid) => bid !== p.id);
        }
      }
    }

    this.world.tickRegrowth(safeDt);
    this.tickPlanters(safeDt, isNight);
    this.tickMiners(safeDt);
    this.tickWorkshops(safeDt);
    this.tickCave(safeDt);
    for (const p of this.getConnectedPlayers()) this.tickFood(p, safeDt, inputs.get(p.id));
    this.tickFurnaces(safeDt);
    this.tickPower(safeDt);
    this.tickAssemblers(safeDt);
    this.tickFirstDay();
    this.tickLessons(safeDt);
    this.tickBooks(safeDt);
    this.tickResearch(safeDt);
    this.tickOutposts(safeDt);
    this.tickDayEvents(safeDt);
    for (const p of this.getConnectedPlayers()) {
      if (!p.isAlive) continue;
      this.updateOxygenFor(p, safeDt);
      this.tickClimate(p, safeDt);
      if (!p.isAlive) {
        p.isMoving = false;
        p.gather = null;
        p.openChestCoord = null;
        p.openFurnaceCoord = null;
        p.openCoreConsole = false;
        p.openRocketConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
        if (this.rocketState) {
          this.rocketState.boardedPlayerIds = this.rocketState.boardedPlayerIds.filter((bid) => bid !== p.id);
        }
      }
    }
    this.tickTurrets(safeDt);
    this.tickCoreGun(safeDt);
    this.tickCore(safeDt);
    this.tickRocket(safeDt);
    if ((this.phase as GamePhase) === GamePhase.Victory) {
      return;
    }
    this.tickProjectiles(safeDt);
    this.tickGrenades(safeDt);
    this.tickMines(safeDt);
    this.tickSporeClouds(safeDt);
    this.tickNightRoamers(safeDt, isNight);
    this.tickElectricalDefenses(safeDt);
    this.tickDefenseBuildings(safeDt);
    this.tickEnemies(safeDt);
    this.syncAttractedPowerDrain();
    this.tickNests(safeDt);

    const threatTick = this.tickPrologue(safeDt) ?? this.tickActivitySignal(safeDt, isNight);
    this.tickSurvey(safeDt);
    if (threatTick.warningStarted) {
      if (nextPrologueWave(this.guideFlags) === null) this.guideOnce('raid-warning', '둥지가 출격을 준비해요. 방향을 확인하고 설비를 끄거나 방어선을 준비하세요.');
      const ev: WaveWarningEvent = {
        waveNumber: this.threat.waveNumber,
        directionRad: this.threat.upcomingDirectionRad,
        directionLabel: this.threat.upcomingDirectionLabel,
        enemyCount: this.threat.upcomingEnemyCount,
      };
      const kindDesc = ev.waveNumber >= 3 ? '혼합 군단' : ev.waveNumber === 2 ? '달리는 좀비·땅굴 좀비' : '달리는 좀비';
      const modText =
        this.hasPoweredModule('scanner') && this.threat.upcomingNestModifiers.length > 0
          ? ` [${this.threat.upcomingNestModifiers.map((m) => NEST_MODIFIERS[m].displayName).join('·')}]`
          : '';
      const raid = this.threat.upcomingRaid && NAMED_RAIDS[this.threat.upcomingRaid];
      this.emitToast(nextPrologueWave(this.guideFlags) !== null
        ? `⚠ 놈들이 함선 신호를 잡았어! ${ev.directionLabel}에서 ${ev.enemyCount}마리, ${Math.ceil(this.threat.timeUntilNextWave)}초 뒤 도착`
        : raid
        ? `⚠ ${raid.name}, ${ev.directionLabel}.${modText} ${raid.hint}`
        : `⚠ 웨이브 ${ev.waveNumber} 예고! ${ev.directionLabel}에서 ${kindDesc}${modText} ${ev.enemyCount}마리 접근`);
      for (const listener of this.waveWarningListeners) {
        listener(ev);
      }
    }

    if (threatTick.waveTriggered) {
      const triggeredWave = this.threat.waveNumber - 1;
      const count = this.threat.upcomingEnemyCount;
      const dir = this.threat.upcomingDirectionRad;
      const label = this.threat.upcomingDirectionLabel;
      const sourceNest =
        this.threat.upcomingNestId !== null
          ? this.nests.find((n) => n.id === this.threat.upcomingNestId) ?? null
          : null;
      const raidType = this.threat.upcomingRaid;
      this.spawnWave(count, dir, triggeredWave, sourceNest, sourceNest?.signalTarget, raidType);
      if (raidType) this.guideFlags.add(`raid-seen:${raidType}`);
      if (sourceNest) {
        sourceNest.wavesDispatched += 1;
      }
      if (!this.activeWaveInProgress) this.raidEntries = [];
      this.activeWaveInProgress = true;
      const kindDesc = triggeredWave >= 3 ? '혼합 군단' : triggeredWave === 2 ? '달리는 좀비·땅굴 좀비' : '달리는 좀비';
      this.emitToast(`웨이브 ${triggeredWave} 습격 시작! (${label} ${raidType ? NAMED_RAIDS[raidType].name : kindDesc} ×${count})`);
      for (const listener of this.waveReachedListeners) {
        listener(triggeredWave);
      }
    }

    // 밤 습격은 마지막 차수까지 막아야 한 번을 막은 것이다.
    const moreWaves = !!this.nights?.started && this.nights.attacks.length > 0 && this.nights.sent < this.nights.waves;
    if (this.activeWaveInProgress && !moreWaves && !this.enemies.some((e) => !e.isNestGuard && !e.nightRoamer)) {
      this.activeWaveInProgress = false;
      this.stats.wavesCleared += 1;
      const clearedWave = Math.max(1, this.threat.waveNumber - 1);
      
      this.latestRaidReport = { wave: clearedWave, entries: this.raidEntries };
      this.raidEntries = [];
      this.emitToast('습격을 막았어요. 피해 보고에서 거점을 점검하세요.');
      for (const listener of this.waveClearedListeners) {
        listener(clearedWave);
      }
    }
  }

  protected handleInteractFor(p: PlayerState, aimWorldX: number, aimWorldY: number): void {
    const held = p.inventory.getSlot(p.selectedHotbarSlot);
    const heldDef = getItemDefinition(held.id);
    const aimed = this.getAimedTile(aimWorldX, aimWorldY, p.id);

    // 구조선에서는 보고 듣는 것을 화면이 맡고, 건네받는 물건과 배우기의 인사만 여기서 다룬다. 물건은 모자란 만큼만 채운다.
    if (this.inCabin(p.id)) {
      const thing = aimed && this.isWithinReach(aimed, p.id) ? cabinThingAt(aimed.x, aimed.y) : null, gift = thing?.gift, lack = gift ? gift.count - p.inventory.countOf(gift.id) : 0;
      if (gift && lack > 0) p.inventory.addItem(gift.id, lack);
      if (thing?.person) this.learnTalk(p, thing.id);
      return;
    }

    const mark = p.layer === 0 ? this.siteMarks.find((m) => m.kind !== 'trap' && Math.hypot(m.x - aimWorldX, m.y - aimWorldY) < 0.9 && Math.hypot(m.x - p.x, m.y - p.y) <= 2.5) : undefined;
    if (mark) {
      this.useSiteMark(p, mark);
      return;
    }

    if (aimed && TRAPS.has(this.world.getTile(aimed).object) && this.tryTune(aimed.x, aimed.y, p.id)) return;

    if (this.tryTame(p, aimWorldX, aimWorldY)) return;

    // 특성을 넣은 무기를 든 채 동료를 우클릭하면 건넨다.
    const friend = held.forge ? this.getConnectedPlayers().find((o) => o.id !== p.id && o.isAlive && o.layer === p.layer && Math.hypot(o.x - aimWorldX, o.y - aimWorldY) < 0.9 && Math.hypot(o.x - p.x, o.y - p.y) <= 2.5) : undefined;
    if (friend) {
      const gift = { ...held };
      if (friend.inventory.addStack(gift) > 0) { this.emitToast(`${friend.name}님의 가방이 가득해요.`, p.id); return; }
      p.inventory.removeAt(p.selectedHotbarSlot, 1);
      const label = gift.forge?.name ?? getItemDefinition(gift.id).displayName;
      this.emitToast(`${p.name}님이 ${friend.name}님에게 ‘${label}’을 선물했어요 🎁`);
      return;
    }

    const event = this.dayEvents.find((e) => p.layer === 0 && Math.hypot(e.x - aimWorldX, e.y - aimWorldY) < 1.2 && Math.hypot(e.x - p.x, e.y - p.y) <= 3.5);
    if (event) {
      this.useDayEvent(p, event);
      return;
    }

    if (this.startCarcassGather(p, aimWorldX, aimWorldY)) return;
    if (heldDef.toolKind !== ToolKind.Wrench && this.startTileGather(p, aimed)) return;

    if (heldDef.category === ItemCategory.Tool && heldDef.toolKind === ToolKind.Wrench && this.isWithinReach(aimed, p.id)) {
      const tile = this.world.getTile(aimed);
      if (isPlayerBuiltStructure(tile.object) && tile.object !== TileObjectType.Core) {
        if (tile.object === TileObjectType.Chest) {
          const c = this.chests.get(tileKey(aimed));
          if (c && !c.isEmpty) {
            this.emitToast('비어 있지 않은 상자는 회수할 수 없습니다.', p.id);
            return;
          }
        }
        if (
          tile.object === TileObjectType.RocketPad &&
          this.rocketState &&
          (this.rocketState.stage > 0 || this.rocketState.status !== 'assembling' || Object.keys(this.rocketState.paid ?? {}).length > 0)
        ) {
          this.emitToast('조립이 시작된 탈출 로켓은 철거할 수 없습니다.', p.id);
          return;
        }
        this.destroyTileObject(aimed, p);
        return;
      }
    }

    if (this.isWithinReach(aimed, p.id)) {
      const aimedObj = this.world.getTile(aimed).object;
      // 알아서 돌아가는 설비는 화면의 건물 창만 쓴다. 옛 창을 열면 보이지 않는 창이 조작을 막는다.
      if (aimedObj === TileObjectType.Furnace || aimedObj === TileObjectType.Assembler || aimedObj === TileObjectType.ResearchStation) {
        this.closeModals(p.id);
        return;
      }
      if (this.hasShipBase && !this.coreCoord && (aimedObj === TileObjectType.ShipWreck || aimedObj === TileObjectType.WreckHull)) {
        this.closeModals(p.id);
        this.activateShipBase(p); return;
      }
      if (this.hasShipBase && (aimedObj === TileObjectType.ShipWreck || aimedObj === TileObjectType.WreckHull)) {
        this.closeModals(p.id);
        this.emitToast('함선 AI · 코어를 옮겨 간 빈 함선이에요. 이제 아무것도 남아 있지 않아요.', p.id); return;
      }
      if (aimedObj === TileObjectType.ShipWreck || aimedObj === TileObjectType.AncientTerminal || aimedObj === TileObjectType.SurveyedWreck || aimedObj === TileObjectType.SurveyedTerminal) {
        this.closeModals(p.id);
        this.interactLandmark(p, aimed, aimedObj); return;
      }
      if (aimedObj === TileObjectType.ElevatorBroken) {
        this.closeModals(p.id);
        this.repairElevator(p, aimed); return;
      }
      if (aimedObj === TileObjectType.Elevator) {
        this.closeModals(p.id);
        this.rideElevator(p); return;
      }
      if (aimedObj === TileObjectType.DeepShaft) {
        this.closeModals(p.id);
        this.rideShaft(p, aimed); return;
      }
      if (aimedObj === TileObjectType.AutoMiner || aimedObj === TileObjectType.Gatherer) {
        this.closeModals(p.id);
        this.useMiner(p, aimed); return;
      }
      if (aimedObj === TileObjectType.HeartyPot) {
        this.closeModals(p.id);
        this.usePot(p, aimed); return;
      }
      if (aimedObj === TileObjectType.GrowTray) {
        this.tryRelinkPowerNode(aimed, p);
      }
      if (isPlot(aimedObj) || aimedObj === TileObjectType.GrowTray) {
        this.closeModals(p.id);
        this.usePlanter(p, aimed); return;
      }
      if (aimedObj === TileObjectType.PowerSwitch) {
        const node = this.power.nodes.get(tileKey(aimed));
        if (!node) return;
        this.tryRelinkPowerNode(aimed, p);
        node.switchOff = !node.switchOff; this.power.tick(0);
        this.guideFlags.add('switch-used');
        this.emitToast(node.switchOff ? '전력 스위치 꺼짐 · 하위 가지 차단' : '전력 스위치 켜짐 · 하위 가지 공급', p.id); return;
      }
      if (aimedObj === TileObjectType.ElectricFence || aimedObj === TileObjectType.DischargeCoil) {
        this.tryRelinkPowerNode(aimed, p);
        this.emitToast(aimedObj === TileObjectType.ElectricFence ? '전기 울타리 · 연결되어 있으면 닿은 적을 감전·둔화' : '방전 코일 · 연결되어 있으면 둘레를 감전. 4칸 안 팀원도 맞아요', p.id); return;
      }
      if (aimedObj === TileObjectType.Core) {
        p.openChestCoord = null;
        p.openFurnaceCoord = null;
        p.openRocketConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
        p.openCoreConsole = !p.openCoreConsole;
        return;
      }
      if (aimedObj === TileObjectType.RocketPad) {
        p.openChestCoord = null;
        p.openFurnaceCoord = null;
        p.openCoreConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
        p.openRocketConsole = !p.openRocketConsole;
        return;
      }
      if (isStorageObject(aimedObj)) {
        p.openFurnaceCoord = null;
        p.openCoreConsole = false;
        p.openRocketConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
        this.toggleChestFor(p, aimed);
        return;
      }
      if (aimedObj === TileObjectType.Turret) {
        this.tryRelinkPowerNode(aimed, p);
        return;
      }
      if (aimedObj === TileObjectType.Generator) {
        this.interactGeneratorFor(p, aimed);
        return;
      }
      if (
        aimedObj === TileObjectType.Relay ||
        aimedObj === TileObjectType.Battery ||
        aimedObj === TileObjectType.SolarPanel ||
        aimedObj === TileObjectType.OxygenGenerator ||
        aimedObj === TileObjectType.GeothermalGenerator ||
        aimedObj === TileObjectType.ElectricLamp ||
        aimedObj === TileObjectType.VibrationSensor ||
        aimedObj === TileObjectType.DecoyBeacon
      ) {
        this.interactPowerNodeFor(p, aimed);
        return;
      }
    }

    const center = p.currentTileCoord;
    let bestChest: TileCoord | null = null;
    let bestChestSq = 2.5 * 2.5;

    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const tc = offsetTile(center, dx, dy);
        const obj = this.world.getTile(tc).object;
        const ddx = tc.x + 0.5 - p.x;
        const ddy = tc.y + 0.5 - p.y;
        const dSq = ddx * ddx + ddy * ddy;
        if (isStorageObject(obj) && dSq <= bestChestSq) {
          bestChestSq = dSq;
          bestChest = tc;
        }
      }
    }

    // 용광로·조립기·연구소는 업그레이드 창(buildingPanel)이 맡는다.
    if (bestChest) {
      p.openCoreConsole = false;
      p.openRocketConsole = false;
      p.openFurnaceCoord = null;
      p.openAssemblerCoord = null;
      p.openResearchCoord = null;
      this.toggleChestFor(p, bestChest);
    } else if (this.rocketState && Math.hypot(this.rocketState.coord.x + 0.5 - p.x, this.rocketState.coord.y + 0.5 - p.y) <= 3.0) {
      p.openChestCoord = null;
      p.openFurnaceCoord = null;
      p.openCoreConsole = false;
      p.openAssemblerCoord = null;
      p.openResearchCoord = null;
      p.openRocketConsole = !p.openRocketConsole;
    } else if (this.coreCoord) {
      const cdx = this.coreCoord.x + 0.5 - p.x;
      const cdy = this.coreCoord.y + 0.5 - p.y;
      if (cdx * cdx + cdy * cdy <= 3.0 * 3.0) {
        p.openChestCoord = null;
        p.openFurnaceCoord = null;
        p.openRocketConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
        p.openCoreConsole = !p.openCoreConsole;
      } else {
        p.openChestCoord = null;
        p.openFurnaceCoord = null;
        p.openCoreConsole = false;
        p.openRocketConsole = false;
        p.openAssemblerCoord = null;
        p.openResearchCoord = null;
      }
    } else {
      p.openChestCoord = null;
      p.openFurnaceCoord = null;
      p.openCoreConsole = false;
      p.openRocketConsole = false;
      p.openAssemblerCoord = null;
      p.openResearchCoord = null;
    }
  }

  protected interactLandmark(p: PlayerState, coord: TileCoord, object: TileObjectType): void {
    const wreck = object === TileObjectType.ShipWreck || object === TileObjectType.SurveyedWreck;
    const surveyed = object === TileObjectType.SurveyedWreck || object === TileObjectType.SurveyedTerminal;
    const log = wreck ? '비행 기록: 궤도에서 알 수 없는 신호를 포착했어요. 지표 코어는 아직 복구 가능해요.' : '행성 기록: 오래된 설비가 내보낸 신호에 둥지가 반응했어요.';
    if (surveyed) {
      if (wreck) { this.contributeToShip(p, coord); return; }
      this.emitToast(`함선 AI · ${log}`, p.id);
      if (!wreck) for (const listener of this.surveyedTerminalListeners) listener(coord, p.id);
      return;
    }
    const tile = this.world.getTile(coord);
    this.world.setTile(coord, createTileWithObject(tile.ground, tile.biome, wreck ? TileObjectType.SurveyedWreck : TileObjectType.SurveyedTerminal));
    this.guideFlags.add(wreck ? 'found:wreck' : 'found:ruins');
    const bonus = this.world.generator.scoutRoute.bonus;
    this.grantRewards(p, wreck ? this.wreckRewards() : [{ id: ItemId.ScannerModuleItem, count: 1 }, { id: ItemId.RareIngot, count: 2 }]);
    if (!wreck) this.unlockedTechs.add('fortified_defense');
    this.emitToast(`함선 AI · ${wreck ? `기계 부품·철 광석·${getItemDefinition(bonus.id).displayName} ${bonus.count}개를 회수했어요.` : '스캐너와 방어 기술 설계도를 해독했어요.'} ${log}${wreck ? ` 목재·돌·붉은 크리스탈을 모아 다시 우클릭하면 함선을 복원해요.` : ''}`, p.id);
    for (const listener of this.milestoneListeners) listener();
  }
}
