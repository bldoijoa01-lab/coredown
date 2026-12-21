import { BALANCE, type Difficulty } from '../config/balance';
import { Inventory } from '../items/inventory';
import type { ItemStack } from '../items/itemTypes';
import type { TechId } from '../items/researchCatalog';
import type {
  AssemblerState,
  CoreProposalState,
  CoreState,
  DeathDropBag,
  EscapeRocketState,
  FurnaceState,
  GameStats,
  GeneratorState,
  MineEntity,
  NestEntity,
  TurretState,
  VictorySummary,
} from '../simulation/entities';
import type { NestModifierId } from '../simulation/nestCatalog';
import type { PowerSnapshot } from '../simulation/powerSystem';
import { CHEST_INVENTORY_SLOTS, GamePhase, GameSimulation } from '../simulation/gameSimulation';
import { PlayerState, type PlayerLifeState } from '../simulation/playerState';
import type { TileCoord } from '../world/coords';
import { tileKey } from '../world/coords';
import { TileObjectType, type TileDelta } from '../world/types';
import type { WorldLayout } from '../world/worldGenerator';

export const SAVE_FORMAT_VERSION = 1;

export type SaveReason = 'auto' | 'wave_clear' | 'pre_wave' | 'manual' | 'exit';

export interface SerializedPlayerState {
  readonly visorColor?: string;
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
  readonly layer: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly oxygen?: number;
  readonly maxOxygen?: number;
  readonly inLowOxygenZone?: boolean;
  readonly lifeState: PlayerLifeState;
  readonly downedTimer: number;
  readonly respawnTimer: number;
  readonly activeHotbarSet: 0 | 1;
  readonly selectedHotbarIndex: number;
  readonly respawnCoord: TileCoord;
  readonly inventorySlots: readonly ItemStack[];
}

export interface SerializedChest {
  readonly key: string;
  readonly slots: readonly ItemStack[];
}

export interface SerializedThreatState {
  readonly isActive: boolean;
  readonly threatLevel: number;
  readonly elapsedActiveTime: number;
  readonly timeUntilNextWave: number;
  readonly waveNumber: number;
  readonly activityScore: number;
  readonly isWarningActive: boolean;
  readonly upcomingDirectionRad: number;
  readonly upcomingDirectionLabel: string;
  readonly upcomingEnemyCount: number;
  readonly coreLevel?: 1 | 2 | 3;
  readonly upcomingNestId?: number | null;
  readonly upcomingNestModifiers?: readonly NestModifierId[];
}

export interface WorldSaveSnapshot {
  readonly guideFlags?: readonly string[];
  readonly version: number;
  readonly worldId: string;
  readonly worldName: string;
  readonly savedAt: string;
  readonly reason: SaveReason;
  readonly seed: number;
  /** Version 1 saves written before layouts existed omit this and use legacy terrain. */
  readonly worldLayout?: WorldLayout;
  readonly worldRadius: number;
  readonly difficulty: Difficulty;
  readonly hardcore: boolean;
  readonly phase: GamePhase;
  readonly coreCoord: TileCoord | null;
  readonly coreState: CoreState | null;
  readonly coreBuildRadius?: number;
  readonly coreProposal: CoreProposalState | null;
  readonly rocketState?: EscapeRocketState | null;
  readonly victorySummary?: VictorySummary | null;
  readonly threat: SerializedThreatState;
  readonly stats: GameStats;
  readonly modifiedTiles: readonly TileDelta[];
  readonly exploredCells: readonly string[];
  readonly chests: readonly SerializedChest[];
  readonly furnaces: readonly FurnaceState[];
  readonly assemblers?: readonly AssemblerState[];
  readonly researchStations?: readonly TileCoord[];
  readonly electricLamps?: readonly TileCoord[];
  readonly vibrationSensors?: readonly TileCoord[];
  readonly decoyBeacons?: readonly TileCoord[];
  readonly unlockedTechs?: readonly TechId[];
  readonly mines?: readonly MineEntity[];
  readonly turrets: readonly TurretState[];
  /** 4단계에서 추가. 이전 세이브에는 없을 수 있다. */
  readonly generators?: readonly GeneratorState[];
  readonly solarPanels?: readonly TileCoord[];
  readonly oxygenGenerators?: readonly TileCoord[];
  readonly geothermalGenerators?: readonly TileCoord[];
  readonly nests?: readonly NestEntity[];
  readonly timeOfDay?: number;
  readonly power?: PowerSnapshot;
  readonly dropBags: readonly DeathDropBag[];
  readonly players: readonly SerializedPlayerState[];
}

export interface WorldSlotRecord {
  readonly worldId: string;
  readonly worldName: string;
  readonly updatedAt: string;
  readonly latest: WorldSaveSnapshot;
  readonly backups: readonly WorldSaveSnapshot[];
}

export interface WorldSlotMeta {
  readonly worldId: string;
  readonly worldName: string;
  readonly seed: number;
  readonly difficulty: Difficulty;
  readonly hardcore: boolean;
  readonly waveNumber: number;
  readonly phase: GamePhase;
  readonly updatedAt: string;
  readonly backupCount: number;
  readonly modifiedTileCount: number;
}

export function serializeSimulation(
  sim: GameSimulation,
  meta: { worldId: string; worldName: string; reason: SaveReason; includeLockerFixtures?: boolean },
): WorldSaveSnapshot {
  const chests: SerializedChest[] = [];
  for (const [key, inv] of sim.chests.entries()) {
    chests.push({ key, slots: inv.getSlotsSnapshot() });
  }

  const players: SerializedPlayerState[] = [];
  for (const p of sim.players.values()) {
    players.push({
      id: p.id,
      name: p.name,
      color: p.color,
      visorColor: p.visorColor,
      x: p.x,
      y: p.y,
      layer: p.layer,
      hp: p.hp,
      maxHp: p.maxHp,
      oxygen: p.oxygen,
      maxOxygen: p.maxOxygen,
      inLowOxygenZone: p.inLowOxygenZone,
      lifeState: p.lifeState,
      downedTimer: p.downedTimer,
      respawnTimer: p.respawnTimer,
      activeHotbarSet: p.activeHotbarSet,
      selectedHotbarIndex: p.selectedHotbarIndex,
      respawnCoord: { ...p.respawnCoord },
      inventorySlots: p.inventory.getSlotsSnapshot(),
    });
  }

  return {
    version: SAVE_FORMAT_VERSION,
    worldId: meta.worldId,
    worldName: meta.worldName,
    savedAt: new Date().toISOString(),
    reason: meta.reason,
    seed: sim.world.seed,
    worldLayout: sim.world.generator.layout,
    worldRadius: sim.world.worldRadius,
    difficulty: sim.difficulty,
    hardcore: sim.hardcore,
    phase: sim.phase,
    coreCoord: sim.coreCoord ? { ...sim.coreCoord } : null,
    coreState: sim.coreState
      ? {
          ...sim.coreState,
          coord: { ...sim.coreState.coord },
          modules: [...(sim.coreState.modules ?? [])],
          repairDrones: sim.coreState.repairDrones?.map((d) => ({
            x: d.x,
            y: d.y,
            targetCoord: d.targetCoord ? { ...d.targetCoord } : null,
          })),
        }
      : null,
    coreBuildRadius: sim.coreBuildRadius,
    coreProposal: sim.coreProposal
      ? {
          ...sim.coreProposal,
          coord: { ...sim.coreProposal.coord },
          approvals: [...sim.coreProposal.approvals],
        }
      : null,
    threat: {
      isActive: sim.threat.isActive,
      threatLevel: sim.threat.threatLevel,
      elapsedActiveTime: sim.threat.elapsedActiveTime,
      timeUntilNextWave: sim.threat.timeUntilNextWave,
      waveNumber: sim.threat.waveNumber,
      activityScore: sim.threat.activityScore,
      isWarningActive: sim.threat.isWarningActive,
      upcomingDirectionRad: sim.threat.upcomingDirectionRad,
      upcomingDirectionLabel: sim.threat.upcomingDirectionLabel,
      upcomingEnemyCount: sim.threat.upcomingEnemyCount,
      coreLevel: sim.threat.coreLevel,
      upcomingNestId: sim.threat.upcomingNestId,
      upcomingNestModifiers: [...sim.threat.upcomingNestModifiers],
    },
    stats: { ...sim.stats },
    guideFlags: [...sim.guideFlags],
    modifiedTiles: portableTiles(sim.world.getModifiedTiles(), meta.includeLockerFixtures),
    exploredCells: Array.from(sim.exploredCells),
    chests,
    furnaces: Array.from(sim.furnaces.values()).map((f) => ({ ...f, coord: { ...f.coord } })),
    assemblers: Array.from(sim.assemblers.values()).map((a) => ({ ...a, coord: { ...a.coord } })),
    researchStations: Array.from(sim.researchStations.values()).map((c) => ({ ...c })),
    electricLamps: Array.from(sim.electricLamps.values()).map((c) => ({ ...c })),
    vibrationSensors: Array.from(sim.vibrationSensors.values()).map((c) => ({ ...c })),
    decoyBeacons: Array.from(sim.decoyBeacons.values()).map((c) => ({ ...c })),
    unlockedTechs: Array.from(sim.unlockedTechs),
    mines: sim.mines.map((m) => ({ ...m })),
    turrets: Array.from(sim.turrets.values()).map((t) => ({ ...t, coord: { ...t.coord } })),
    timeOfDay: sim.timeOfDay,
    generators: Array.from(sim.generators.values()).map((g) => ({ ...g, coord: { ...g.coord } })),
    solarPanels: Array.from(sim.solarPanels.values()).map((c) => ({ ...c })),
    oxygenGenerators: Array.from(sim.oxygenGenerators.values()).map((c) => ({ ...c })),
    geothermalGenerators: Array.from(sim.geothermalGenerators.values()).map((c) => ({ ...c })),
    nests: sim.nests.map((n) => ({
      ...n,
      coord: { ...n.coord },
      modifiers: [...n.modifiers],
    })),
    rocketState: sim.rocketState
      ? {
          ...sim.rocketState,
          coord: { ...sim.rocketState.coord },
          boardedPlayerIds: [...sim.rocketState.boardedPlayerIds],
        }
      : null,
    victorySummary: sim.victorySummary
      ? {
          ...sim.victorySummary,
          escapedPlayerIds: [...sim.victorySummary.escapedPlayerIds],
          escapedPlayerNames: [...sim.victorySummary.escapedPlayerNames],
          leftBehindPlayerIds: [...sim.victorySummary.leftBehindPlayerIds],
          leftBehindPlayerNames: [...sim.victorySummary.leftBehindPlayerNames],
        }
      : null,
    power: sim.power.exportSnapshot(),
    dropBags: sim.dropBags.map((b) => ({
      ...b,
      items: b.items.map((it) => ({ ...it })),
    })),
    players,
  };
}

function portableTiles(tiles: readonly TileDelta[], includeLockerFixtures?: boolean): readonly TileDelta[] {
  return includeLockerFixtures ? tiles : tiles.map(delta => delta.newTile.object !== TileObjectType.PersonalLocker ? delta : {
    ...delta, newTile: { ...delta.newTile, object: TileObjectType.None, objectHp: 0, objectMaxHp: 0 },
  });
}

export function deserializeSimulation(
  snapshot: WorldSaveSnapshot,
  localPlayerId?: string,
  localPlayerName?: string,
  includeLockerFixtures = false,
): GameSimulation {
  const targetLocalId =
    localPlayerId ?? snapshot.players[0]?.id ?? 'player-1';

  const sim = new GameSimulation(snapshot.seed, snapshot.worldRadius, {
    worldLayout: readWorldLayout(snapshot.worldLayout),
    difficulty: snapshot.difficulty,
    hardcore: snapshot.hardcore,
    localPlayerId: targetLocalId,
    localPlayerName: localPlayerName ?? snapshot.players.find((p) => p.id === targetLocalId)?.name,
  });

  sim.world.applyModifiedTiles(portableTiles(snapshot.modifiedTiles, includeLockerFixtures), false);
  sim.exploredCells.clear();
  sim.applyExploredCells(snapshot.exploredCells);

  sim.phase = snapshot.phase;
  sim.coreCoord = snapshot.coreCoord ? { ...snapshot.coreCoord } : null;
  sim.coreState = snapshot.coreState
    ? {
        ...snapshot.coreState,
        coord: { ...snapshot.coreState.coord },
        level: snapshot.coreState.level ?? 1,
        modules: [...(snapshot.coreState.modules ?? [])],
        barrierHp: snapshot.coreState.barrierHp ?? 0,
        barrierMaxHp: snapshot.coreState.barrierMaxHp ?? 0,
        barrierRegenDelayTimer: snapshot.coreState.barrierRegenDelayTimer ?? 0,
        emergencyShieldCooldown: snapshot.coreState.emergencyShieldCooldown ?? 0,
        emergencyShieldActiveTimer: snapshot.coreState.emergencyShieldActiveTimer ?? 0,
        repairDrones: snapshot.coreState.repairDrones?.map((d) => ({
          x: d.x,
          y: d.y,
          targetCoord: d.targetCoord ? { ...d.targetCoord } : null,
        })),
      }
    : null;
  if (snapshot.coreBuildRadius !== undefined) {
    sim.coreBuildRadius = snapshot.coreBuildRadius;
  } else if (sim.coreState) {
    sim.coreBuildRadius = sim.coreState.level === 3 ? 36 : sim.coreState.level === 2 ? 26 : 18;
  }
  sim.coreProposal = snapshot.coreProposal
    ? {
        ...snapshot.coreProposal,
        coord: { ...snapshot.coreProposal.coord },
        approvals: [...snapshot.coreProposal.approvals],
      }
    : null;
  sim.rocketState = snapshot.rocketState
    ? {
        ...snapshot.rocketState,
        coord: { ...snapshot.rocketState.coord },
        boardedPlayerIds: [...(snapshot.rocketState.boardedPlayerIds ?? [])],
      }
    : null;
  if (sim.rocketState) {
    const rt = sim.world.getTile(sim.rocketState.coord);
    if (rt.object !== 0) {
      rt.objectHp = sim.rocketState.hp;
      rt.objectMaxHp = sim.rocketState.maxHp;
      sim.world.setTile(sim.rocketState.coord, rt);
    }
  }
  sim.victorySummary = snapshot.victorySummary
    ? {
        ...snapshot.victorySummary,
        escapedPlayerIds: [...(snapshot.victorySummary.escapedPlayerIds ?? [])],
        escapedPlayerNames: [...(snapshot.victorySummary.escapedPlayerNames ?? [])],
        leftBehindPlayerIds: [...(snapshot.victorySummary.leftBehindPlayerIds ?? [])],
        leftBehindPlayerNames: [...(snapshot.victorySummary.leftBehindPlayerNames ?? [])],
      }
    : null;

  sim.threat.isActive = snapshot.threat.isActive;
  sim.threat.threatLevel = snapshot.threat.threatLevel;
  sim.threat.elapsedActiveTime = snapshot.threat.elapsedActiveTime;
  sim.threat.timeUntilNextWave = snapshot.threat.timeUntilNextWave;
  sim.threat.waveNumber = snapshot.threat.waveNumber;
  sim.threat.activityScore = snapshot.threat.activityScore;
  sim.threat.isWarningActive = snapshot.threat.isWarningActive;
  sim.threat.upcomingDirectionRad = snapshot.threat.upcomingDirectionRad;
  sim.threat.upcomingDirectionLabel = snapshot.threat.upcomingDirectionLabel;
  sim.threat.upcomingEnemyCount = snapshot.threat.upcomingEnemyCount;
  sim.threat.coreLevel = snapshot.threat.coreLevel ?? sim.coreState?.level ?? 1;
  sim.threat.upcomingNestId = snapshot.threat.upcomingNestId ?? null;
  sim.threat.upcomingNestModifiers = snapshot.threat.upcomingNestModifiers
    ? [...snapshot.threat.upcomingNestModifiers]
    : [];

  sim.stats.survivedSeconds = snapshot.stats.survivedSeconds;
  for (const flag of snapshot.guideFlags ?? []) sim.guideFlags.add(flag);
  sim.stats.enemiesKilled = snapshot.stats.enemiesKilled;
  sim.stats.wavesCleared = snapshot.stats.wavesCleared;
  sim.stats.structuresBuilt = snapshot.stats.structuresBuilt;
  sim.stats.nestsDestroyed = snapshot.stats.nestsDestroyed ?? 0;

  sim.chests.clear();
  for (const ch of snapshot.chests) {
    const inv = new Inventory(CHEST_INVENTORY_SLOTS);
    inv.replaceAllSlots(ch.slots);
    sim.chests.set(ch.key, inv);
  }

  sim.furnaces.clear();
  for (const f of snapshot.furnaces) {
    sim.furnaces.set(tileKey(f.coord), { ...f, coord: { ...f.coord } });
  }

  sim.assemblers.clear();
  for (const a of snapshot.assemblers ?? []) {
    sim.assemblers.set(tileKey(a.coord), { ...a, coord: { ...a.coord } });
  }

  sim.researchStations.clear();
  for (const c of snapshot.researchStations ?? []) {
    sim.researchStations.set(tileKey(c), { ...c });
  }

  sim.electricLamps.clear();
  for (const c of snapshot.electricLamps ?? []) {
    sim.electricLamps.set(tileKey(c), { ...c });
  }

  sim.vibrationSensors.clear();
  for (const c of snapshot.vibrationSensors ?? []) {
    sim.vibrationSensors.set(tileKey(c), { ...c });
  }

  sim.decoyBeacons.clear();
  for (const c of snapshot.decoyBeacons ?? []) {
    sim.decoyBeacons.set(tileKey(c), { ...c });
  }

  sim.unlockedTechs.clear();
  for (const t of snapshot.unlockedTechs ?? []) {
    sim.unlockedTechs.add(t);
  }

  sim.mines.length = 0;
  for (const m of snapshot.mines ?? []) {
    sim.mines.push({ ...m });
    sim.ensureNextEntityIdAbove(m.id);
  }

  sim.turrets.clear();
  for (const t of snapshot.turrets) {
    sim.turrets.set(tileKey(t.coord), { ...t, coord: { ...t.coord } });
  }

  sim.timeOfDay = snapshot.timeOfDay ?? 0.3;
  sim.generators.clear();
  for (const g of snapshot.generators ?? []) {
    sim.generators.set(tileKey(g.coord), { ...g, coord: { ...g.coord } });
  }
  sim.solarPanels.clear();
  for (const c of snapshot.solarPanels ?? []) {
    sim.solarPanels.set(tileKey(c), { ...c });
  }
  sim.oxygenGenerators.clear();
  for (const c of snapshot.oxygenGenerators ?? []) {
    sim.oxygenGenerators.set(tileKey(c), { ...c });
  }
  sim.geothermalGenerators.clear();
  for (const c of snapshot.geothermalGenerators ?? []) {
    sim.geothermalGenerators.set(tileKey(c), { ...c });
  }
  sim.nests.length = 0;
  for (const n of snapshot.nests ?? []) {
    sim.nests.push({ ...n, coord: { ...n.coord }, modifiers: [...n.modifiers] });
    sim.ensureNextEntityIdAbove(n.id);
  }
  if (snapshot.power) {
    sim.power.importSnapshot(snapshot.power);
  } else {
    sim.rebuildPowerNodesFromWorld(); // 4단계 이전 세이브
  }

  sim.dropBags.length = 0;
  for (const bag of snapshot.dropBags) {
    sim.dropBags.push({
      ...bag,
      items: bag.items.map((it) => ({ ...it })),
    });
    sim.ensureNextEntityIdAbove(bag.id);
  }

  sim.players.clear();
  for (const sp of snapshot.players) {
    const p = new PlayerState(sp.id, sp.name, sp.color, false);
    p.visorColor = sp.visorColor;
    p.x = sp.x;
    p.y = sp.y;
    p.layer = sp.layer;
    p.hp = sp.hp;
    p.maxHp = sp.maxHp;
    p.oxygen = sp.oxygen ?? p.maxOxygen;
    p.maxOxygen = sp.maxOxygen ?? p.maxOxygen;
    p.inLowOxygenZone = sp.inLowOxygenZone ?? false;
    p.lifeState = sp.lifeState;
    p.downedTimer = sp.downedTimer;
    p.respawnTimer = sp.respawnTimer;
    p.activeHotbarSet = sp.activeHotbarSet;
    p.selectedHotbarIndex = sp.selectedHotbarIndex;
    p.respawnCoord = { ...sp.respawnCoord };
    p.inventory.replaceAllSlots(sp.inventorySlots);
    p.connected = sp.id === targetLocalId;
    sim.players.set(p.id, p);
  }

  if (!sim.players.has(targetLocalId)) {
    sim.addOrReconnectPlayer(targetLocalId, localPlayerName);
  }
  const local = sim.players.get(targetLocalId)!;
  local.connected = true;
  sim.world.ensureChunksAround(local.currentTileCoord, 2);
  sim.threat.setScaling(sim.getConnectedPlayers().length, sim.difficulty);

  return sim;
}

export function pushSafeBackup(record: WorldSlotRecord, snapshot: WorldSaveSnapshot): WorldSlotRecord {
  const backups = [snapshot, ...record.backups].slice(0, BALANCE.MAX_SAFE_BACKUPS);
  return {
    ...record,
    worldName: snapshot.worldName,
    updatedAt: snapshot.savedAt,
    latest: snapshot,
    backups,
  };
}

export function toWorldSlotMeta(record: WorldSlotRecord): WorldSlotMeta {
  return {
    worldId: record.worldId,
    worldName: record.worldName,
    seed: record.latest.seed,
    difficulty: record.latest.difficulty,
    hardcore: record.latest.hardcore,
    waveNumber: record.latest.threat.waveNumber,
    phase: record.latest.phase,
    updatedAt: record.updatedAt,
    backupCount: record.backups.length,
    modifiedTileCount: record.latest.modifiedTiles.length,
  };
}

export function encodeSaveFile(snapshot: WorldSaveSnapshot): string {
  return JSON.stringify(snapshot);
}

function readWorldLayout(layout: unknown): WorldLayout {
  if (layout === undefined || layout === 'legacy') return 'legacy';
  if (layout === 'seeded_scout') return layout;
  throw new Error('지원하지 않는 월드 배치예요. 저장한 버전에서 열어 주세요.');
}

export function decodeSaveFile(raw: string): WorldSaveSnapshot {
  const parsed = JSON.parse(raw) as Partial<WorldSaveSnapshot>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('올바른 세이브 파일(JSON)이 아닙니다.');
  }
  if (parsed.version !== SAVE_FORMAT_VERSION) {
    throw new Error(`지원하지 않는 세이브 버전입니다: ${String(parsed.version)}`);
  }
  readWorldLayout(parsed.worldLayout);
  if (typeof parsed.seed !== 'number' || !Number.isFinite(parsed.seed)) {
    throw new Error('세이브 파일에 유효한 시드가 없습니다.');
  }
  if (!Array.isArray(parsed.players) || !Array.isArray(parsed.modifiedTiles)) {
    throw new Error('세이브 파일의 플레이어/월드 델타 데이터가 손상되었습니다.');
  }
  if (typeof parsed.worldId !== 'string' || typeof parsed.worldName !== 'string') {
    throw new Error('세이브 파일의 월드 메타데이터가 누락되었습니다.');
  }
  return parsed as WorldSaveSnapshot;
}
