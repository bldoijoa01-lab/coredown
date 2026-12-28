import { type BuildingMod } from '../build';
import { type ElevatorState } from '../underground';
import { type MinerState } from '../industry';
import { type PlanterState, type PotState } from '../farming';
import { Stock } from '../../items/materialLevel';
import { BALANCE, type Difficulty } from '../../config/balance';
import { CraftingSystem } from '../../items/craftingSystem';
import { Inventory } from '../../items/inventory';
import { ItemId } from '../../items/itemTypes';
import { type TechId } from '../../items/researchCatalog';
import type { SimEventPacket } from '../../net/protocol';
import { type TileCoord } from '../../world/coords';
import { TileObjectType, footprint, footprintCenter, type TileSize } from '../../world/types';
import { WILD } from '../wildlife';
import { type PetEntity } from '../pets';
import { type Carcass, type GotCount } from '../gathering';
import { isCrashLayout, getLandmarkSites } from '../../world/worldGenerator';
import { PowerGrid } from '../powerSystem';
import { WorldMap } from '../../world/worldMap';
import type {
  AssemblerState,
  CoreDamagedEvent,
  CoreProposalState,
  CoreState,
  DeathDropBag,
  EnemyDamagedEvent,
  EnemyEntity,
  EscapeRocketState,
  FurnaceState,
  GeneratorState,
  GameStats,
  GrenadeEntity,
  MineEntity,
  SporeCloud,
  NestEntity,
  PingEvent,
  ChatEvent,
  PlayerDamagedEvent,
  PlayerRevivedEvent,
  PowerAlertEvent,
  ProjectileEntity,
  RocketEvent,
  StructureRepairedEvent,
  TurretState,
  VictorySummary,
} from '../entities';
import { PLAYER_COLORS, PlayerState } from '../playerState';
import { ThreatSystem, directionLabel } from '../threatSystem';
import { CARD_FX, type CardId } from '../dawnCards';
import { FOCUS_FX, focusSlots, type FocusKind } from '../focus';
import { STOCK_CAP } from '../build';
import { carryGrowth, hasGrowth, createNights, type NightState } from '../nightRaids';
import { SEEN_TRACKING } from '../../items/recipeReveal';
import {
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
  CHAT_MAX_LENGTH,
  SIZED_FLAG,
} from './shared';
import type { GameSimulation } from '../gameSimulation';

/** 월드의 상태와 알림. 모든 묶음의 바탕이라 값(필드)은 전부 여기에 둔다. */
export abstract class SimState {
  public readonly world: WorldMap;
  public readonly players = new Map<string, PlayerState>();
  public localPlayerId: string;
  public difficulty: Difficulty;
  public hardcore: boolean;

  public readonly threat: ThreatSystem;
  protected readonly signalNoise = new Map<string, number>();
  protected readonly recentResearch = new Map<string, number>();
  public readonly guideFlags = new Set<string>([SIZED_FLAG]);
  public readonly planters = new Map<string, PlanterState>();
  /** 지금 동료 대신 맞는 중. */
  protected covering = false;
  public readonly pots = new Map<string, PotState>();
  public readonly miners = new Map<string, MinerState>();
  /** 팀 공용 창고. 코어에서 가방의 재료를 넣고, 채굴기가 바로 채운다. */
  public readonly stock = new Stock();
  public elevator: ElevatorState | null = null;
  public readonly elevatorContributions = new Map<ItemId, number>();
  protected caveNoise = 0;
  public readonly landmarkSites: ReturnType<typeof getLandmarkSites>;
  protected nextSurvey = 0;
  protected nightRoamerTimer: number = BALANCE.NIGHT_ROAMER_INTERVAL;
  protected wildTimer: number = WILD.FIRST_SPAWN_SECONDS;
  protected deepTimer = 0;
  protected throwers: TileCoord[] = [];
  protected lessonTimer = 0;
  /** 배우는 사람이 구조선에서 마지막으로 인사한 사람. */
  protected readonly greeted = new Map<string, string>();
  protected treeTimer = 0;
  /** 하루에 몇 번으로 막는 것은 월드 시간이 아니라 이 시계로 잰다. */
  public clock: () => number = Date.now;
  public clockSkew = 0;
  protected wildRolls = 0;
  /** 지금 처리하는 타격이 사람이 쏜 화살인지(스킬 경험을 원거리에 쌓는다). */
  protected shooting = false;
  public readonly crafting: CraftingSystem;
  public readonly chests = new Map<string, Inventory>();
  /** 함선 복원 1단계에 넣은 재료(아이템 id → 수량). 팀 공용이며 저장된다. */
  public readonly shipContributions = new Map<ItemId, number>();
  public readonly furnaces = new Map<string, FurnaceState>();
  public readonly assemblers = new Map<string, AssemblerState>();
  public readonly researchStations = new Map<string, TileCoord>();
  public readonly electricLamps = new Map<string, TileCoord>();
  public readonly vibrationSensors = new Map<string, TileCoord>();
  public readonly decoyBeacons = new Map<string, TileCoord>();
  public readonly unlockedTechs = new Set<TechId>();
  public readonly turrets = new Map<string, TurretState>();
  public readonly generators = new Map<string, GeneratorState>();
  public readonly solarPanels = new Map<string, TileCoord>();
  public readonly oxygenGenerators = new Map<string, TileCoord>();
  public readonly geothermalGenerators = new Map<string, TileCoord>();
  public readonly nests: NestEntity[] = [];
  protected readonly nodeDrainMap = new Map<string, number>();
  protected repairDroneTickAccum = 0;
  /** 0~1 하루 시각. 0.22~0.80 낮, 그 외 밤. 시뮬레이션이 시계의 주인이다. */
  public timeOfDay = 0.3;
  /** 착륙 후 며칠째인지(1부터). */
  public day = 1;
  public readonly power = new PowerGrid();

  public readonly enemies: EnemyEntity[] = [];
  public readonly projectiles: ProjectileEntity[] = [];
  public readonly grenades: GrenadeEntity[] = [];
  /** 길들인 동물의 몸. 저장하지 않고 `nights.pets`에서 다시 만든다. */
  public readonly pets: PetEntity[] = [];
  public readonly sporeClouds: SporeCloud[] = [];
  protected sporeDamageTimer = 0;
  /** 파수꾼이 이미 깨어난 원정지. 모두 쓰러지면 guideFlags에 남는다. */
  protected readonly wokenSites = new Set<string>();
  /** 풍부한 광맥이 없는 땅 칸. 다시 살펴보지 않으려고 적어 둔다. */
  protected readonly barrenCells = new Set<string>();
  /** 도담이 길이 막힌 초와 다음에 고칠 때까지의 초. */
  protected dodamStuck = 0;
  protected dodamRepair = 0;
  public readonly mines: MineEntity[] = [];
  public readonly dropBags: DeathDropBag[] = [];
  /** 사람이 잡은 적의 사체. 저장하지 않는다. */
  public readonly carcasses: Carcass[] = [];
  protected gatherRolls = 0;
  /** 일부만 챙긴 나무·바위. 저장하지 않는다. */
  protected readonly gatherGot = new Map<string, { readonly object: TileObjectType; readonly got: GotCount }>();

  public readonly exploredCells = new Set<string>();
  public readonly stats: GameStats = {
    survivedSeconds: 0,
    enemiesKilled: 0,
    wavesCleared: 0,
    structuresBuilt: 0,
    nestsDestroyed: 0,
  };

  public phase = GamePhase.BaseSelection;
  public coreCoord: TileCoord | null = null;
  public coreState: CoreState | null = null;
  public coreProposal: CoreProposalState | null = null;
  public coreBuildRadius: number = BALANCE.CORE_LV1_BUILD_RADIUS;
  public rocketState: EscapeRocketState | null = null;
  public victorySummary: VictorySummary | null = null;
  protected lastRocketCountdownSec = -1;

  protected nextEntityId = 1;
  protected activeWaveInProgress = false;
  /** 밤마다 오는 습격과 보상 카드. 예전 저장 월드는 null이고 둥지 신호 규칙을 쓴다. */
  public nights: NightState | null = null;
  /** 이번 밤에 부서진 구조물. 새벽 결산과 자가 수리에 쓴다. */
  protected raidFieldCache: { core: TileCoord; at: number; x0: number; y0: number; steps: Int16Array } | null = null;
  protected readonly raidWaypoints = new WeakMap<EnemyEntity, { x: number; y: number; direct: boolean; until: number }>();
  protected nightLosses: Array<{ coord: TileCoord; object: TileObjectType; vein?: TileObjectType; mod?: BuildingMod; size?: TileSize; maxHp: number; tuned?: true }> = [];
  /** 이번 틱에 코어가 깨졌다. 적을 도는 중에는 치우지 않는다. */
  protected coreFell = false;
  /** 사람이 스스로 때린 건물의 피해. */
  protected readonly selfHurt = new Map<string, number>();
  protected readonly repairTimers = new Map<string, number>();
  /** 자동 용광로·조립기가 이번 산물에 들인 초. 저장하지 않는다. */
  protected readonly workSeconds = new Map<string, number>();
  /** 투표가 동점일 때 정하는 사람. 없으면 월드를 만든 사람. */
  public captainId: string | null = null;
  /** 첫 습격까지 남은 시간. 저장을 불러오면 처음부터 다시 센다. */
  protected prologueTimer: number | null = null;
  protected prologueFight = 0;
  protected raidEntries: RaidReportEntry[] = [];
  public latestRaidReport: RaidReport | null = null; // Session only; mirrored by StatePacket, not stored in saves.
  protected readonly lastFogByPlayer = new Map<string, string>();
  protected readonly pendingExploredCells: string[] = [];
  protected backupOn = false;

  protected readonly toastListeners = new Set<(message: string, targetPlayerId?: string) => void>();
  protected readonly tileDamagedListeners = new Set<(event: TileDamagedEvent) => void>();
  /** '비어 있는 것 같아요'를 이미 알린 숨은 방. */
  protected readonly hollowHints = new Set<string>();
  protected readonly tileBrokenListeners = new Set<(event: TileBrokenEvent) => void>();
  protected readonly corePlacedListeners = new Set<(coord: TileCoord) => void>();
  /** 자리를 비운 사람에게 전할 소식. 서버 일지가 받는다. */
  protected readonly newsListeners = new Set<(text: string) => void>();
  protected readonly waveReachedListeners = new Set<(waveNumber: number) => void>();
  protected readonly waveWarningListeners = new Set<(event: WaveWarningEvent) => void>();
  protected readonly waveClearedListeners = new Set<(waveNumber: number) => void>();
  protected readonly meleeSwingListeners = new Set<(event: MeleeSwingEvent) => void>();
  protected readonly explosionListeners = new Set<(event: ExplosionEvent) => void>();
  protected readonly corePulseListeners = new Set<(event: CorePulseEvent) => void>();
  protected readonly shotListeners = new Set<(event: ShotEvent) => void>();
  protected readonly enemyDamagedListeners = new Set<(event: EnemyDamagedEvent) => void>();
  protected readonly playerDamagedListeners = new Set<(event: PlayerDamagedEvent) => void>();
  protected readonly structureRepairedListeners = new Set<(event: StructureRepairedEvent) => void>();
  protected readonly playerRevivedListeners = new Set<(event: PlayerRevivedEvent) => void>();
  protected readonly pingListeners = new Set<(event: PingEvent) => void>();
  protected duskMemo: { stamp: string; lines: string[] } | null = null;
  protected readonly chatListeners = new Set<(event: ChatEvent) => void>();
  protected readonly lastChatAt = new Map<string, number>();
  protected readonly powerEventListeners = new Set<(event: PowerAlertEvent) => void>();
  protected readonly rocketEventListeners = new Set<(event: RocketEvent) => void>();
  protected readonly coreDamagedListeners = new Set<(event: CoreDamagedEvent) => void>();
  protected readonly milestoneListeners = new Set<() => void>();
  protected readonly surveyedTerminalListeners = new Set<(coord: TileCoord, playerId: string) => void>();

  /** 감시탑이 하나라도 이어져 있는지. 방어 건물 틱에서 갱신한다. */
  protected watching = false;
  protected shielding = false;

  // 뒤 묶음이 채우는 것
  public abstract revealFogAround(worldX: number, worldY: number, layer: number, radiusTiles: number): void;
  public abstract get hasShipBase(): boolean;
  public abstract hasCard(id: CardId): boolean;
  /** 코어가 스스로 쏘기까지 남은 시간(방어 특화). */
  protected coreGunTimer = 0;

  /** 지금 듣는 코어 특화. 코어 등급이 내려가면 마지막 것부터 듣지 않는다. */
  public get focusPicks(): readonly FocusKind[] { return (this.nights?.focus ?? []).slice(0, this.focusSlots); }
  /** 고를 수 있는 코어 특화의 수. */
  public get focusSlots(): number { return focusSlots(this.coreState?.level ?? 1, this.nights?.tier ?? 0); }
  /** 아직 고르지 않은 코어 특화의 수. */
  public get focusLeft(): number { return this.nights && this.coreState ? this.focusSlots - this.focusPicks.length : 0; }
  /** 그 갈래를 몇 번 골랐는지(0~4). */
  public focusRank(kind: FocusKind): number { return this.focusPicks.filter((k) => k === kind).length; }
  /** 팀 창고의 자원 한 종류당 상한. */
  public get stockCap(): number { return this.focusRank('industry') ? FOCUS_FX.STOCK : STOCK_CAP; }


  public onSurveyedTerminalUsed(listener: (coord: TileCoord, playerId: string) => void): () => void {
    this.surveyedTerminalListeners.add(listener);
    return () => this.surveyedTerminalListeners.delete(listener);
  }

  public onWorldMilestone(listener: () => void): () => void {
    this.milestoneListeners.add(listener);
    return () => this.milestoneListeners.delete(listener);
  }

  /** 다 이어 붙은 시뮬레이션. 바깥 함수에 `this`를 넘길 때 쓴다. */
  protected abstract get whole(): GameSimulation;

  constructor(seed: number, worldRadius = 256, options: GameSimulationOptions = {}) {
    this.world = new WorldMap(seed, worldRadius, options.worldLayout);
    this.landmarkSites = getLandmarkSites(this.world.seed, this.world.generator.layout);
    this.difficulty = options.difficulty ?? 'normal';
    this.hardcore = options.hardcore ?? false;
    this.localPlayerId = options.localPlayerId ?? 'player-1';

    const localPlayer = new PlayerState(
      this.localPlayerId,
      options.localPlayerName ?? '개척자 1',
      PLAYER_COLORS[0],
      !isCrashLayout(options.worldLayout),
    );
    this.players.set(localPlayer.id, localPlayer);

    this.threat = new ThreatSystem(seed, this.difficulty);
    this.threat.setScaling(1, this.difficulty);
    this.crafting = new CraftingSystem();
    this.guideFlags.add(SEEN_TRACKING);
    if (isCrashLayout(options.worldLayout)) this.nights = createNights();
    this.world.ensureChunksAround(localPlayer.currentTileCoord, 2);
    this.revealFogAround(localPlayer.x, localPlayer.y, localPlayer.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
  }

  public get player(): PlayerState {
    const existing = this.players.get(this.localPlayerId);
    if (existing) return existing;
    const first = this.players.values().next().value;
    if (first) return first;
    const fallback = new PlayerState(this.localPlayerId, '개척자 1', PLAYER_COLORS[0], this.coreCoord === null && !this.hasShipBase);
    this.players.set(fallback.id, fallback);
    return fallback;
  }

  public get openChestCoord(): TileCoord | null {
    return this.player.openChestCoord;
  }
  public set openChestCoord(v: TileCoord | null) {
    this.player.openChestCoord = v;
  }

  public get openFurnaceCoord(): TileCoord | null {
    return this.player.openFurnaceCoord;
  }
  public set openFurnaceCoord(v: TileCoord | null) {
    this.player.openFurnaceCoord = v;
  }

  public get isWaveInProgress(): boolean {
    return this.activeWaveInProgress;
  }

  public ensureNextEntityIdAbove(id: number): void {
    if (id >= this.nextEntityId) {
      this.nextEntityId = id + 1;
    }
  }

  public consumeNewExploredCells(): string[] {
    if (this.pendingExploredCells.length === 0) return [];
    const batch = this.pendingExploredCells.slice();
    this.pendingExploredCells.length = 0;
    return batch;
  }

  public applyExploredCells(cells: readonly string[]): void {
    for (const c of cells) {
      this.exploredCells.add(c);
    }
  }

  public getPlayer(playerId?: string): PlayerState | undefined {
    return this.players.get(playerId ?? this.localPlayerId);
  }

  /** 접속한 사람 가운데 훈련장에 있지 않은 사람. 습격의 크기와 투표는 이 수로 정한다. */
  public surfaceCrew(): PlayerState[] { return this.getConnectedPlayers().filter((p) => p.layer <= 0); }

  public getConnectedPlayers(): PlayerState[] {
    const list: PlayerState[] = [];
    for (const p of this.players.values()) {
      if (p.connected) list.push(p);
    }
    return list;
  }

  /** 접속 중인 다른 사람과 이름이 겹치면 뒤에 번호를 붙인다. 스탯과 트리가 이름마다 쌓이기 때문이다. */
  protected freeName(wanted: string, self?: PlayerState): string {
    const taken = new Set(this.getConnectedPlayers().filter((p) => p !== self).map((p) => p.name));
    if (!taken.has(wanted)) return wanted;
    for (let i = 2; ; i++) {
      const name = `${wanted.slice(0, 17)} ${i}`;
      if (!taken.has(name) && !(this.nights && hasGrowth(this.nights, name))) return name;
    }
  }

  /** 이름을 바꾸고 그 이름으로 쌓은 스탯·직업·트리를 함께 옮긴다. */
  public renamePlayer(p: PlayerState, name: string): void {
    const wanted = name.trim().slice(0, 20), from = p.name;
    // 번호를 붙여 준 사람이 다시 들어온 것이면 그 이름을 그대로 쓴다.
    if (!wanted || (from.startsWith(`${wanted.slice(0, 17)} `) && /^\d+$/.test(from.slice(wanted.slice(0, 17).length + 1)))) return;
    const to = this.freeName(wanted, p);
    if (to === from) return;
    if (this.nights && !hasGrowth(this.nights, to)) this.nights = carryGrowth(this.nights, from, to, [...this.players.values()].some((o) => o !== p && o.name === from));
    p.name = to;
  }

  public onToast(listener: (message: string, targetPlayerId?: string) => void): () => void {
    this.toastListeners.add(listener);
    return () => this.toastListeners.delete(listener);
  }
  public onTileDamaged(listener: (event: TileDamagedEvent) => void): () => void {
    this.tileDamagedListeners.add(listener);
    return () => this.tileDamagedListeners.delete(listener);
  }
  public onNews(listener: (text: string) => void): () => void {
    this.newsListeners.add(listener);
    return () => this.newsListeners.delete(listener);
  }

  protected news(text: string): void {
    for (const listener of this.newsListeners) listener(text);
  }

  public onTileBroken(listener: (event: TileBrokenEvent) => void): () => void {
    this.tileBrokenListeners.add(listener);
    return () => this.tileBrokenListeners.delete(listener);
  }
  public onCorePlaced(listener: (coord: TileCoord) => void): () => void {
    this.corePlacedListeners.add(listener);
    return () => this.corePlacedListeners.delete(listener);
  }
  public onWaveTimerReached(listener: (waveNumber: number) => void): () => void {
    this.waveReachedListeners.add(listener);
    return () => this.waveReachedListeners.delete(listener);
  }
  public onWaveWarningStarted(listener: (event: WaveWarningEvent) => void): () => void {
    this.waveWarningListeners.add(listener);
    return () => this.waveWarningListeners.delete(listener);
  }
  public onWaveCleared(listener: (waveNumber: number) => void): () => void {
    this.waveClearedListeners.add(listener);
    return () => this.waveClearedListeners.delete(listener);
  }
  public onMeleeSwing(listener: (event: MeleeSwingEvent) => void): () => void {
    this.meleeSwingListeners.add(listener);
    return () => this.meleeSwingListeners.delete(listener);
  }
  public onExplosion(listener: (event: ExplosionEvent) => void): () => void {
    this.explosionListeners.add(listener);
    return () => this.explosionListeners.delete(listener);
  }
  public onCorePulse(listener: (event: CorePulseEvent) => void): () => void {
    this.corePulseListeners.add(listener);
    return () => this.corePulseListeners.delete(listener);
  }
  public onShot(listener: (event: ShotEvent) => void): () => void {
    this.shotListeners.add(listener);
    return () => this.shotListeners.delete(listener);
  }
  public onEnemyDamaged(listener: (event: EnemyDamagedEvent) => void): () => void {
    this.enemyDamagedListeners.add(listener);
    return () => this.enemyDamagedListeners.delete(listener);
  }
  public onPlayerDamaged(listener: (event: PlayerDamagedEvent) => void): () => void {
    this.playerDamagedListeners.add(listener);
    return () => this.playerDamagedListeners.delete(listener);
  }
  public onStructureRepaired(listener: (event: StructureRepairedEvent) => void): () => void {
    this.structureRepairedListeners.add(listener);
    return () => this.structureRepairedListeners.delete(listener);
  }
  public onPlayerRevived(listener: (event: PlayerRevivedEvent) => void): () => void {
    this.playerRevivedListeners.add(listener);
    return () => this.playerRevivedListeners.delete(listener);
  }
  public onChat(listener: (event: ChatEvent) => void): () => void {
    this.chatListeners.add(listener);
    return () => this.chatListeners.delete(listener);
  }

  public onPing(listener: (event: PingEvent) => void): () => void {
    this.pingListeners.add(listener);
    return () => this.pingListeners.delete(listener);
  }
  public onPowerEvent(listener: (event: PowerAlertEvent) => void): () => void {
    this.powerEventListeners.add(listener);
    return () => this.powerEventListeners.delete(listener);
  }
  public onRocketEvent(listener: (event: RocketEvent) => void): () => void {
    this.rocketEventListeners.add(listener);
    return () => this.rocketEventListeners.delete(listener);
  }
  public onCoreDamaged(listener: (event: CoreDamagedEvent) => void): () => void {
    this.coreDamagedListeners.add(listener);
    return () => this.coreDamagedListeners.delete(listener);
  }

  public dispatchRemoteEvent(ev: SimEventPacket): void {
    switch (ev.type) {
      case 'toast':
        if (!ev.targetPlayerId || ev.targetPlayerId === this.localPlayerId) {
          this.emitToast(ev.message);
        }
        break;
      case 'tile_damaged':
        this.emitTileDamaged(ev.event);
        break;
      case 'tile_broken':
        for (const l of this.tileBrokenListeners) l(ev.event);
        break;
      case 'melee_swing':
        for (const l of this.meleeSwingListeners) l(ev.event);
        break;
      case 'shot':
        for (const l of this.shotListeners) l(ev.event);
        break;
      case 'explosion':
        for (const l of this.explosionListeners) l(ev.event);
        break;
      case 'core_pulse':
        for (const l of this.corePulseListeners) l(ev.event);
        break;
      case 'wave_warning':
        for (const l of this.waveWarningListeners) l(ev.event);
        break;
      case 'enemy_damaged':
        for (const l of this.enemyDamagedListeners) l(ev.event);
        break;
      case 'player_damaged':
        for (const l of this.playerDamagedListeners) l(ev.event);
        break;
      case 'structure_repaired':
        for (const l of this.structureRepairedListeners) l(ev.event);
        break;
      case 'player_revived':
        for (const l of this.playerRevivedListeners) l(ev.event);
        break;
      case 'chat':
        for (const l of this.chatListeners) l(ev.event);
        break;
      case 'ping':
        for (const l of this.pingListeners) l(ev.event);
        break;
      case 'wave_cleared':
        for (const l of this.waveClearedListeners) l(ev.waveNumber);
        break;
      case 'power_event':
        for (const l of this.powerEventListeners) l(ev.event);
        break;
      case 'rocket_event':
        for (const l of this.rocketEventListeners) l(ev.event);
        break;
      case 'core_damaged':
        for (const l of this.coreDamagedListeners) l(ev.event);
        break;
    }
  }

  /** 팀 채팅. 저장하지 않으며, 네트워크에서 온 값이라 길이와 속도를 제한한다. */
  public sendChat(raw: unknown, playerId = this.localPlayerId, now = Date.now()): boolean {
    const p = this.players.get(playerId);
    if (!p || typeof raw !== 'string') return false;
    const text = Array.from(raw.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim()).slice(0, CHAT_MAX_LENGTH).join('');
    if (!text || now - (this.lastChatAt.get(playerId) ?? -Infinity) < 500) return false;
    this.lastChatAt.set(playerId, now);
    for (const l of this.chatListeners) l({ playerId, name: p.name, color: p.color, text });
    return true;
  }

  public emitPing(x: number, y: number, playerId = this.localPlayerId, kind?: 'help'): void {
    const p = this.players.get(playerId);
    // 도와달라는 핑은 가리킨 곳이 아니라 내 자리를 알린다.
    if (kind === 'help' && p) {
      x = p.x;
      y = p.y;
      const where = this.coreCoord && p.layer === this.coreCoord.layer ? ` (${directionLabel(Math.atan2(y - this.coreCoord.y, x - this.coreCoord.x))}쪽)` : '';
      this.emitToast(`🆘 ${p.name}님이 도움을 청해요${where}`);
    }
    const ev: PingEvent = {
      ...(kind ? { kind } : {}),
      playerId,
      x,
      y,
      color: p?.color ?? '#ffe066',
    };
    if (this.hasCard('commander')) {
      for (const e of this.enemies) if (e.layer === (p?.layer ?? 0) && Math.hypot(e.x - x, e.y - y) <= CARD_FX.MARK_RADIUS) e.markSeconds = CARD_FX.MARK_SECONDS;
    }
    for (const l of this.pingListeners) l(ev);
  }

  public isWorldExplored(wx: number, wy: number, layer = 0): boolean {
    const cx = Math.floor(wx / BALANCE.FOG_CELL_SIZE);
    const cy = Math.floor(wy / BALANCE.FOG_CELL_SIZE);
    return this.exploredCells.has(`${cx},${cy},${layer}`);
  }

  public getAimedTile(aimWorldX: number, aimWorldY: number, playerId = this.localPlayerId): TileCoord {
    const p = this.players.get(playerId) ?? this.player;
    // 큰 건물은 어느 칸을 겨눠도 그 건물이다.
    return this.world.anchorOf({
      x: Math.floor(aimWorldX),
      y: Math.floor(aimWorldY),
      layer: p.layer,
    });
  }

  /** 건물 한가운데. 큰 포탑은 여기서 쏜다. */
  public buildingCenter(coord: TileCoord): { x: number; y: number } {
    const mid = footprintCenter(this.world.getTile(coord).size);
    return { x: coord.x + mid.x, y: coord.y + mid.y };
  }

  /** 건물에서 가장 가까운 칸까지의 거리. */
  public distanceTo(coord: TileCoord, playerId = this.localPlayerId): number {
    const p = this.players.get(playerId);
    if (!p) return Infinity;
    return Math.min(...footprint(this.world.getTile(coord).size).map(({ dx, dy }) => Math.hypot(coord.x + dx + 0.5 - p.x, coord.y + dy + 0.5 - p.y)));
  }

  public isWithinReach(target: TileCoord, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p || target.layer !== p.layer) {
      return false;
    }
    return this.distanceTo(target, playerId) <= p.reach;
  }

  protected emitRocketEvent(ev: RocketEvent): void {
    for (const l of this.rocketEventListeners) {
      l(ev);
    }
  }

  protected groundOf(e: EnemyEntity) { return this.world.getTile({ x: Math.floor(e.x), y: Math.floor(e.y), layer: e.layer }); }

  /** 설치 안내. 전력을 끈 규칙에서는 연결 조건이나 와트를 말하지 않는다. */
  protected emitPlaced(playerId: string, linked: boolean, message: string): void {
    this.emitToast((linked ? message : message.split(/[.!] /)[0]!).replace(/\s*\([^()]*(W|전력|소비)[^()]*\)/g, ''), playerId);
  }

  protected emitToast(message: string, targetPlayerId?: string): void {
    message = message.replace(/ (—|·) 전력 \d+%/g, '');
    for (const listener of this.toastListeners) {
      listener(message, targetPlayerId);
    }
  }

  protected emitTileDamaged(event: TileDamagedEvent): void {
    for (const listener of this.tileDamagedListeners) {
      listener(event);
    }
  }
}
