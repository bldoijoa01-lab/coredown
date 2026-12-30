import { NO_OUTFIT } from '../combat/outfit';
import { packStock, unpackStock } from '../items/materialLevel';
import { Inventory } from '../items/inventory';
import { ItemId } from '../items/itemTypes';
import { CHEST_INVENTORY_SLOTS, type GameSimulation } from '../simulation/gameSimulation';
import { HOTBAR_SLOT_COUNT, PlayerState, type PlayerInputState } from '../simulation/playerState';
import { tileKey } from '../world/coords';
import { cloneNights } from '../simulation/nightRaids';
import type { PlayerAction, SerializedPlayerLiveState, StatePacket } from './protocol';

export function buildStatePacket(
  sim: GameSimulation,
  tick: number,
  recipientPlayerId: string,
): StatePacket {
  const players: SerializedPlayerLiveState[] = [];
  for (const p of sim.players.values()) {
    const base: SerializedPlayerLiveState = {
      id: p.id,
      name: p.name,
      color: p.color,
      visorColor: p.visorColor,
      connected: p.connected,
      x: p.x,
      y: p.y,
      moveEpoch: p.moveEpoch,
      layer: p.layer,
      hp: p.hp,
      maxHp: p.maxHp,
      oxygen: p.oxygen,
      satiety: p.satiety,
      foodBuff: p.foodBuff,
      tools: [...p.tools],
      ...(p.packForge ? { packForge: p.packForge } : {}),
      recallCooldown: p.recallCooldown,
      foodBuffTimer: p.foodBuffTimer,
      ...(p.climate ? { climate: p.climate } : {}),
      ...(p.exposure > 0 ? { exposure: Math.round(p.exposure * 10) / 10 } : {}),
      eatTimer: p.eatTimer,
      gather: p.gather && { ...p.gather },
      maxOxygen: p.maxOxygen,
      inLowOxygenZone: p.inLowOxygenZone,
      lifeState: p.lifeState,
      downedTimer: p.downedTimer,
      respawnTimer: p.respawnTimer,
      reviveProgress: p.reviveProgress,
      invulnTimer: p.invulnTimer,
      hurtFlashTimer: p.hurtFlashTimer,
      dashTimer: p.dashTimer,
      dashCooldownTimer: p.dashCooldownTimer,
      rushTimer: p.rushTimer,
      slamCooldown: p.slamCooldown,
      rushCooldown: p.rushCooldown,
      parryTimer: p.parryTimer,
      parryCooldown: p.parryCooldown,
      whirlTimer: p.whirlTimer,
      whirlCooldown: p.whirlCooldown,
      starTimer: p.starTimer,
      starCooldown: p.starCooldown,
      riding: p.riding,
      aimAngleRad: p.aimAngleRad,
      activeHotbarSet: p.activeHotbarSet,
      selectedHotbarIndex: p.selectedHotbarIndex,
      isMoving: p.isMoving,
      respawnCoord: { ...p.respawnCoord },
      openChestCoord: p.id === recipientPlayerId && p.openChestCoord ? { ...p.openChestCoord } : null,
      openFurnaceCoord: p.openFurnaceCoord ? { ...p.openFurnaceCoord } : null,
      openCoreConsole: p.openCoreConsole,
      openRocketConsole: p.openRocketConsole,
      openAssemblerCoord: p.openAssemblerCoord ? { ...p.openAssemblerCoord } : null,
      openResearchCoord: p.openResearchCoord ? { ...p.openResearchCoord } : null,
    };
    if (p.id === recipientPlayerId) {
      players.push({ ...base, inventorySlots: p.inventory.getSlotsSnapshot().map((s) => (s.count > 0 ? s : null)) });
    } else {
      players.push({ ...base, heldItem: p.heldItemId, outfit: p.outfit, swingTimer: p.swingCooldownTimer, attackTimer: p.attackCooldownTimer });
    }
  }

  const recipient = sim.players.get(recipientPlayerId);
  const openChestCoord = recipient?.openChestCoord ? { ...recipient.openChestCoord } : null;
  const openChestInv = openChestCoord ? sim.chests.get(tileKey(openChestCoord)) : undefined;

  return {
    tick,
    phase: sim.phase,
    hardcore: sim.hardcore,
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
    rocketState: sim.rocketState
      ? {
          ...sim.rocketState,
          coord: { ...sim.rocketState.coord },
          boardedPlayerIds: [...sim.rocketState.boardedPlayerIds],
          paid: { ...sim.rocketState.paid },
          votes: [...(sim.rocketState.votes ?? [])],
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
    threat: {
      signalCircles: sim.threat.signalCircles,
      signalSources: sim.threat.signalSources,
      isActive: sim.threat.isActive,
      threatLevel: sim.threat.threatLevel,
      elapsedActiveTime: sim.threat.elapsedActiveTime,
      timeUntilNextWave: sim.threat.timeUntilNextWave,
      waveNumber: sim.threat.waveNumber,
      activityScore: sim.threat.activityScore,
      playerCount: sim.threat.playerCount,
      difficulty: sim.threat.difficulty,
      isWarningActive: sim.threat.isWarningActive,
      upcomingDirectionRad: sim.threat.upcomingDirectionRad,
      upcomingDirectionLabel: sim.threat.upcomingDirectionLabel,
      upcomingEnemyCount: sim.threat.upcomingEnemyCount,
      upcomingNestId: sim.threat.upcomingNestId,
      upcomingNestModifiers: [...sim.threat.upcomingNestModifiers],
      upcomingRaid: sim.threat.upcomingRaid,
      warningSeconds: sim.threat.warningSeconds,
    },
    stats: { ...sim.stats },
    latestRaidReport: sim.latestRaidReport,
    guideFlags: [...sim.guideFlags],
    players,
    enemies: sim.enemies.map((e) => ({
      ...e,
      modifiers: e.modifiers ? [...e.modifiers] : undefined,
    })),
    nests: sim.nests.map((n) => ({
      ...n,
      coord: { ...n.coord },
      modifiers: [...n.modifiers],
    })),
    projectiles: sim.projectiles.map((p) => ({ ...p })),
    grenades: sim.grenades.map((g) => ({ ...g })),
    mines: sim.mines.map((m) => ({ ...m })),
    pets: sim.pets.map((o) => ({ ...o })),
    sporeClouds: sim.sporeClouds.map((c) => ({ ...c })),
    dropBags: sim.dropBags.map((b) => ({ ...b, items: b.items.map((it) => ({ ...it })) })),
    carcasses: sim.carcasses.map((c) => ({ ...c })),
    furnaces: Array.from(sim.furnaces.values()).map((f) => ({ ...f, coord: { ...f.coord } })),
    planters: Array.from(sim.planters.values()).map((c) => ({ ...c, coord: { ...c.coord } })),
    pots: Array.from(sim.pots.values()).map((c) => ({ coord: { ...c.coord }, eaters: [...c.eaters] })),
    miners: Array.from(sim.miners.values()).map((c) => ({ ...c, coord: { ...c.coord } })),
    elevator: sim.elevator ? { ...sim.elevator } : null,
    elevatorContributions: [...sim.elevatorContributions],
    assemblers: Array.from(sim.assemblers.values()).map((a) => ({ ...a, coord: { ...a.coord } })),
    researchStations: Array.from(sim.researchStations.values()).map((c) => ({ ...c })),
    electricLamps: Array.from(sim.electricLamps.values()).map((c) => ({ ...c })),
    vibrationSensors: Array.from(sim.vibrationSensors.values()).map((c) => ({ ...c })),
    decoyBeacons: Array.from(sim.decoyBeacons.values()).map((c) => ({ ...c })),
    unlockedTechs: Array.from(sim.unlockedTechs),
    stock: packStock(sim.stock),
    turrets: Array.from(sim.turrets.values()).map((t) => ({ ...t, coord: { ...t.coord } })),
    timeOfDay: sim.timeOfDay,
    day: sim.day,
    nights: sim.nights && cloneNights(sim.nights),
    clock: sim.wallNow(),
    captainId: sim.captain,
    generators: Array.from(sim.generators.values()).map((g) => ({ ...g, coord: { ...g.coord } })),
    solarPanels: Array.from(sim.solarPanels.values()).map((c) => ({ ...c })),
    oxygenGenerators: Array.from(sim.oxygenGenerators.values()).map((c) => ({ ...c })),
    geothermalGenerators: Array.from(sim.geothermalGenerators.values()).map((c) => ({ ...c })),
    power: sim.power.exportSnapshot(),
    openChestCoord,
    openChestSlots: openChestInv ? openChestInv.getSlotsSnapshot() : null,
  };
}

export function applyStatePacket(mirrorSim: GameSimulation, packet: StatePacket): void {
  mirrorSim.phase = packet.phase;
  mirrorSim.hardcore = packet.hardcore;
  mirrorSim.coreCoord = packet.coreCoord ? { ...packet.coreCoord } : null;
  mirrorSim.coreState = packet.coreState
    ? {
        ...packet.coreState,
        coord: { ...packet.coreState.coord },
        level: packet.coreState.level ?? 1,
        modules: [...(packet.coreState.modules ?? [])],
        barrierHp: packet.coreState.barrierHp ?? 0,
        barrierMaxHp: packet.coreState.barrierMaxHp ?? 0,
        barrierRegenDelayTimer: packet.coreState.barrierRegenDelayTimer ?? 0,
        emergencyShieldCooldown: packet.coreState.emergencyShieldCooldown ?? 0,
        emergencyShieldActiveTimer: packet.coreState.emergencyShieldActiveTimer ?? 0,
        repairDrones: packet.coreState.repairDrones?.map((d) => ({
          x: d.x,
          y: d.y,
          targetCoord: d.targetCoord ? { ...d.targetCoord } : null,
        })),
      }
    : null;
  if (packet.coreBuildRadius !== undefined) {
    mirrorSim.coreBuildRadius = packet.coreBuildRadius;
  }
  mirrorSim.coreProposal = packet.coreProposal
    ? {
        ...packet.coreProposal,
        coord: { ...packet.coreProposal.coord },
        approvals: [...packet.coreProposal.approvals],
      }
    : null;

  const th = packet.threat;
  mirrorSim.threat.isActive = th.isActive;
  mirrorSim.threat.signalCircles = th.signalCircles ? [...th.signalCircles] : [];
  mirrorSim.threat.signalSources = th.signalSources ?? [];
  mirrorSim.threat.threatLevel = th.threatLevel;
  mirrorSim.threat.elapsedActiveTime = th.elapsedActiveTime;
  mirrorSim.threat.timeUntilNextWave = th.timeUntilNextWave;
  mirrorSim.threat.waveNumber = th.waveNumber;
  mirrorSim.threat.activityScore = th.activityScore;
  mirrorSim.threat.playerCount = th.playerCount;
  mirrorSim.threat.difficulty = th.difficulty;
  mirrorSim.threat.isWarningActive = th.isWarningActive;
  mirrorSim.threat.upcomingDirectionRad = th.upcomingDirectionRad;
  mirrorSim.threat.upcomingDirectionLabel = th.upcomingDirectionLabel;
  mirrorSim.threat.upcomingEnemyCount = th.upcomingEnemyCount;
  mirrorSim.threat.upcomingNestId = th.upcomingNestId ?? null;
  mirrorSim.threat.upcomingNestModifiers = th.upcomingNestModifiers ? [...th.upcomingNestModifiers] : [];
  mirrorSim.threat.upcomingRaid = th.upcomingRaid ?? null;
  if (th.warningSeconds !== undefined) {
    mirrorSim.threat.warningSeconds = th.warningSeconds;
  }

  mirrorSim.stats.survivedSeconds = packet.stats.survivedSeconds;
  mirrorSim.latestRaidReport = packet.latestRaidReport ?? null;
  mirrorSim.guideFlags.clear();
  for (const flag of packet.guideFlags ?? []) mirrorSim.guideFlags.add(flag);
  mirrorSim.stats.enemiesKilled = packet.stats.enemiesKilled;
  mirrorSim.stats.wavesCleared = packet.stats.wavesCleared;
  mirrorSim.stats.structuresBuilt = packet.stats.structuresBuilt;
  mirrorSim.stats.nestsDestroyed = packet.stats.nestsDestroyed ?? 0;

  const seenPlayerIds = new Set<string>();
  for (const sp of packet.players) {
    seenPlayerIds.add(sp.id);
    let p = mirrorSim.players.get(sp.id);
    if (!p) {
      p = new PlayerState(sp.id, sp.name, sp.color, false);
      mirrorSim.players.set(sp.id, p);
    }
    p.name = sp.name;
    p.color = sp.color;
    p.visorColor = sp.visorColor;
    p.connected = sp.connected;
    p.x = sp.x;
    p.y = sp.y;
    p.moveEpoch = sp.moveEpoch ?? 0;
    p.layer = sp.layer;
    p.hp = sp.hp;
    p.maxHp = sp.maxHp;
    p.oxygen = sp.oxygen ?? p.maxOxygen;
    p.satiety = sp.satiety ?? p.satiety;
    p.foodBuff = sp.foodBuff ?? null;
    p.tools = [...(sp.tools ?? [])];
    p.packForge = sp.packForge;
    p.recallCooldown = sp.recallCooldown ?? 0;
    p.foodBuffTimer = sp.foodBuffTimer ?? 0;
    p.climate = sp.climate ?? null;
    p.exposure = sp.exposure ?? 0;
    p.eatTimer = sp.eatTimer ?? 0;
    p.gather = sp.gather ? { ...sp.gather } : null;
    p.maxOxygen = sp.maxOxygen ?? p.maxOxygen;
    p.inLowOxygenZone = sp.inLowOxygenZone ?? false;
    p.lifeState = sp.lifeState;
    p.downedTimer = sp.downedTimer;
    p.respawnTimer = sp.respawnTimer;
    p.reviveProgress = sp.reviveProgress;
    p.invulnTimer = sp.invulnTimer;
    p.hurtFlashTimer = sp.hurtFlashTimer;
    p.dashTimer = sp.dashTimer;
    p.dashCooldownTimer = sp.dashCooldownTimer;
    p.rushTimer = sp.rushTimer ?? 0;
    p.slamCooldown = sp.slamCooldown ?? 0;
    p.rushCooldown = sp.rushCooldown ?? 0;
    p.parryTimer = sp.parryTimer ?? 0;
    p.parryCooldown = sp.parryCooldown ?? 0;
    p.whirlTimer = sp.whirlTimer ?? 0;
    p.whirlCooldown = sp.whirlCooldown ?? 0;
    p.starTimer = sp.starTimer ?? 0;
    p.starCooldown = sp.starCooldown ?? 0;
    p.riding = sp.riding ?? false;
    p.aimAngleRad = sp.aimAngleRad;
    p.activeHotbarSet = sp.activeHotbarSet;
    p.selectedHotbarIndex = sp.selectedHotbarIndex;
    p.isMoving = sp.isMoving;
    p.respawnCoord = { ...sp.respawnCoord };
    p.openChestCoord = sp.openChestCoord ? { ...sp.openChestCoord } : null;
    p.openFurnaceCoord = sp.openFurnaceCoord ? { ...sp.openFurnaceCoord } : null;
    p.openCoreConsole = sp.openCoreConsole ?? false;
    p.openRocketConsole = sp.openRocketConsole ?? false;
    p.openAssemblerCoord = sp.openAssemblerCoord ? { ...sp.openAssemblerCoord } : null;
    p.openResearchCoord = sp.openResearchCoord ? { ...sp.openResearchCoord } : null;
    if (sp.inventorySlots) {
      p.inventory.replaceAllSlots(sp.inventorySlots);
      p.sharedHeldItem = null;
      p.sharedOutfit = null;
    } else {
      p.sharedHeldItem = sp.heldItem ?? ItemId.None;
      p.sharedOutfit = sp.outfit ?? NO_OUTFIT;
      p.swingCooldownTimer = sp.swingTimer ?? 0;
      p.attackCooldownTimer = sp.attackTimer ?? 0;
    }
  }
  for (const id of Array.from(mirrorSim.players.keys())) {
    if (!seenPlayerIds.has(id) && id !== mirrorSim.localPlayerId) {
      mirrorSim.players.delete(id);
    }
  }

  mirrorSim.rocketState = packet.rocketState
    ? {
        ...packet.rocketState,
        coord: { ...packet.rocketState.coord },
        boardedPlayerIds: [...packet.rocketState.boardedPlayerIds],
      }
    : null;
  mirrorSim.victorySummary = packet.victorySummary
    ? {
        ...packet.victorySummary,
        escapedPlayerIds: [...packet.victorySummary.escapedPlayerIds],
        escapedPlayerNames: [...packet.victorySummary.escapedPlayerNames],
        leftBehindPlayerIds: [...packet.victorySummary.leftBehindPlayerIds],
        leftBehindPlayerNames: [...packet.victorySummary.leftBehindPlayerNames],
      }
    : null;

  mirrorSim.enemies.length = 0;
  for (const e of packet.enemies) {
    mirrorSim.enemies.push({ ...e, modifiers: e.modifiers ? [...e.modifiers] : undefined });
  }

  mirrorSim.nests.length = 0;
  for (const n of packet.nests ?? []) {
    mirrorSim.nests.push({ ...n, coord: { ...n.coord }, modifiers: [...n.modifiers] });
  }

  mirrorSim.projectiles.length = 0;
  for (const p of packet.projectiles) {
    mirrorSim.projectiles.push({ ...p });
  }

  mirrorSim.grenades.length = 0;
  for (const g of packet.grenades) {
    mirrorSim.grenades.push({ ...g });
  }

  mirrorSim.pets.length = 0;
  for (const o of packet.pets ?? []) mirrorSim.pets.push({ ...o });

  mirrorSim.sporeClouds.length = 0;
  for (const c of packet.sporeClouds ?? []) mirrorSim.sporeClouds.push({ ...c });

  mirrorSim.mines.length = 0;
  for (const m of packet.mines ?? []) {
    mirrorSim.mines.push({ ...m });
  }

  mirrorSim.carcasses.length = 0;
  for (const c of packet.carcasses ?? []) mirrorSim.carcasses.push({ ...c });

  mirrorSim.dropBags.length = 0;
  for (const b of packet.dropBags) {
    mirrorSim.dropBags.push({ ...b, items: b.items.map((it) => ({ ...it })) });
  }

  mirrorSim.elevator = packet.elevator ? { ...packet.elevator } : null;
  mirrorSim.elevatorContributions.clear();
  for (const [id, count] of packet.elevatorContributions ?? []) mirrorSim.elevatorContributions.set(id, count);
  mirrorSim.miners.clear();
  for (const c of packet.miners ?? []) mirrorSim.miners.set(tileKey(c.coord), { ...c, coord: { ...c.coord } });
  mirrorSim.pots.clear();
  for (const c of packet.pots ?? []) mirrorSim.pots.set(tileKey(c.coord), { coord: { ...c.coord }, eaters: [...c.eaters] });
  mirrorSim.planters.clear();
  for (const c of packet.planters ?? []) mirrorSim.planters.set(tileKey(c.coord), { ...c, coord: { ...c.coord } });
  mirrorSim.furnaces.clear();
  for (const f of packet.furnaces) {
    mirrorSim.furnaces.set(tileKey(f.coord), { ...f, coord: { ...f.coord } });
  }

  mirrorSim.assemblers.clear();
  for (const a of packet.assemblers ?? []) {
    mirrorSim.assemblers.set(tileKey(a.coord), { ...a, coord: { ...a.coord } });
  }

  mirrorSim.researchStations.clear();
  for (const c of packet.researchStations ?? []) {
    mirrorSim.researchStations.set(tileKey(c), { ...c });
  }

  mirrorSim.electricLamps.clear();
  for (const c of packet.electricLamps ?? []) {
    mirrorSim.electricLamps.set(tileKey(c), { ...c });
  }

  mirrorSim.vibrationSensors.clear();
  for (const c of packet.vibrationSensors ?? []) {
    mirrorSim.vibrationSensors.set(tileKey(c), { ...c });
  }

  mirrorSim.decoyBeacons.clear();
  for (const c of packet.decoyBeacons ?? []) {
    mirrorSim.decoyBeacons.set(tileKey(c), { ...c });
  }

  unpackStock(mirrorSim.stock, packet.stock);
  mirrorSim.unlockedTechs.clear();
  for (const t of packet.unlockedTechs ?? []) {
    mirrorSim.unlockedTechs.add(t);
  }

  mirrorSim.turrets.clear();
  for (const t of packet.turrets) {
    mirrorSim.turrets.set(tileKey(t.coord), { ...t, coord: { ...t.coord } });
  }

  mirrorSim.timeOfDay = packet.timeOfDay ?? mirrorSim.timeOfDay;
  mirrorSim.day = packet.day ?? mirrorSim.day;
  mirrorSim.nights = packet.nights ? cloneNights(packet.nights) : null;
  if (packet.clock !== undefined) mirrorSim.clockSkew = packet.clock - mirrorSim.clock();
  mirrorSim.captainId = packet.captainId ?? null;
  mirrorSim.generators.clear();
  for (const g of packet.generators) {
    mirrorSim.generators.set(tileKey(g.coord), { ...g, coord: { ...g.coord } });
  }
  mirrorSim.solarPanels.clear();
  for (const c of packet.solarPanels ?? []) {
    mirrorSim.solarPanels.set(tileKey(c), { ...c });
  }
  mirrorSim.oxygenGenerators.clear();
  for (const c of packet.oxygenGenerators ?? []) {
    mirrorSim.oxygenGenerators.set(tileKey(c), { ...c });
  }
  mirrorSim.geothermalGenerators.clear();
  for (const c of packet.geothermalGenerators ?? []) {
    mirrorSim.geothermalGenerators.set(tileKey(c), { ...c });
  }
  mirrorSim.power.importSnapshot(packet.power);

  if (packet.openChestCoord && packet.openChestSlots) {
    const key = tileKey(packet.openChestCoord);
    let inv = mirrorSim.chests.get(key);
    if (!inv) {
      inv = new Inventory(CHEST_INVENTORY_SLOTS);
      mirrorSim.chests.set(key, inv);
    }
    inv.replaceAllSlots(packet.openChestSlots);
  }
}

/** 아직 처리하지 않은 누름은 유지한 채 새 입력으로 바꾼다. 모양이 잘못된 입력은 버린다. */
export function mergePlayerInput(previous: PlayerInputState, next: PlayerInputState): PlayerInputState {
  if (!next || ![next.moveX, next.moveY, next.aimWorldX, next.aimWorldY].every(Number.isFinite) ||
    !Number.isInteger(next.selectedHotbarSlot)) return previous;
  return {
    ...next,
    dashPressed: previous.dashPressed || next.dashPressed,
    skillPressed: next.skillPressed ?? previous.skillPressed,
    primaryPressed: previous.primaryPressed || next.primaryPressed,
    interactPressed: previous.interactPressed || next.interactPressed,
    toggleHotbarSetPressed: Boolean(previous.toggleHotbarSetPressed || next.toggleHotbarSetPressed),
    skipBleedoutPressed: Boolean(previous.skipBleedoutPressed || next.skipBleedoutPressed),
  };
}

const NUMBERS = new Set(['slot', 'playerSlotIndex', 'chestSlotIndex', 'indexA', 'indexB', 'slotIndex', 'woodCount', 'count', 'x', 'y', 'index', 'event', 'itemId', 'oreId', 'lv', 'times']);
const fine = (v: unknown): boolean => typeof v === 'number' ? Number.isFinite(v) : typeof v !== 'string' || !(v in Object.prototype);
/** 방으로 들어온 동작의 모양을 확인한다. 이상한 숫자나 이름 하나가 가방과 위치를 망가뜨리면 방 전체가 멈추기 때문이다. */
function wellFormed(action: PlayerAction): boolean {
  if (typeof action !== 'object' || typeof action.type !== 'string') return false;
  for (const [key, v] of Object.entries(action) as [string, unknown][]) {
    if (key === 'text' || key === 'name') continue;
    if (NUMBERS.has(key) && v !== undefined && typeof v !== 'number') return false;
    if (!(Array.isArray(v) ? v : [v]).every(fine)) return false;
  }
  if (action.type === 'process' && typeof action.from !== 'number') return false;
  if (action.type === 'assemble' && !(Array.isArray(action.mats) && Array.isArray(action.lvs) && [...action.mats, ...action.lvs].every((n) => typeof n === 'number'))) return false;
  return action.type !== 'travel_outpost' || action.to === null || Number.isInteger(action.to);
}

export function applyClientAction(
  sim: GameSimulation,
  playerId: string,
  action: PlayerAction,
): void {
  const player = sim.players.get(playerId);
  if (!player || !action || !wellFormed(action)) return;

  switch (action.type) {
    case 'assemble':
      sim.tryAssemble(action.weapon, action.mats, action.lvs, playerId, action.name, action.extra);
      break;
    case 'process':
      sim.tryProcess(action.process, action.from, action.lv, action.times, playerId);
      break;
    case 'enter_training':
      sim.enterTraining(playerId);
      break;
    case 'skip_lesson':
      sim.skipLesson(playerId);
      break;
    case 'book':
      sim.tryBook(action.act, action.id, playerId);
      break;
    case 'ability':
      sim.tryAbility(action.act, action.id, playerId);
      break;
    case 'focus':
      sim.tryFocus(action.kind, action.slot, playerId);
      break;
    case 'ship_base':
      sim.tryShipBase(action.choice, playerId);
      break;
    case 'choose_job':
      sim.tryChooseJob(action.job, playerId);
      break;
    case 'modify':
      sim.tryModify(action.slot, action.mod, action.lv, playerId);
      break;
    case 'repair_weapon':
      sim.tryRepairWeapon(action.slot, playerId);
      break;
    case 'craft':
      sim.tryCraft(action.recipeId, playerId);
      break;
    case 'transfer_to_chest':
      sim.tryTransferPlayerToChest(action.playerSlotIndex, playerId);
      break;
    case 'transfer_to_player':
      sim.tryTransferChestToPlayer(action.chestSlotIndex, playerId);
      break;
    case 'move_slot':
      sim.tryMoveSlot(action.from, action.to, action.amount, playerId);
      break;
    case 'sort_bag':
      player.inventory.sortBag();
      break;
    case 'swap_slots':
      player.inventory.swapSlots(action.indexA, action.indexB);
      break;
    case 'select_hotbar':
      if (Number.isInteger(action.slotIndex) && action.slotIndex >= 0 && action.slotIndex < HOTBAR_SLOT_COUNT) {
        player.selectedHotbarIndex = action.slotIndex;
      }
      break;
    case 'toggle_hotbar_set':
      player.toggleHotbarSet();
      break;
    case 'skip_bleedout':
      sim.skipBleedout(playerId);
      break;
    case 'trigger_wave_soon':
      sim.threat.triggerWaveSoon(3);
      break;
    case 'practice_raid':
      sim.startPracticeRaid(playerId);
      break;
    case 'recover_game_over':
      sim.recoverFromGameOver();
      break;
    case 'load_furnace_fuel':
      sim.tryLoadFurnaceFuel(action.woodCount, playerId, action.coal === true);
      break;
    case 'load_furnace_ore':
      sim.tryLoadFurnaceOre(action.oreId, action.count, playerId);
      break;
    case 'collect_furnace_output':
      sim.tryCollectFurnaceOutput(playerId);
      break;
    case 'close_chest':
      sim.closeChest(playerId);
      break;
    case 'close_modals':
      sim.closeModals(playerId);
      break;
    case 'approve_core_proposal':
      sim.approveCoreProposal(playerId);
      break;
    case 'reject_core_proposal':
      sim.rejectCoreProposal(playerId);
      break;
    case 'chat':
      sim.sendChat(action.text, playerId);
      break;
    case 'ping':
      sim.emitPing(action.x, action.y, playerId, action.kind === 'help' ? 'help' : undefined);
      break;
    case 'vote_card':
      sim.voteCard(action.index, playerId);
      break;
    case 'reroll_cards':
      sim.rerollCards(playerId);
      break;
    case 'build':
      sim.tryBuild(action.buildingId, action.x, action.y, playerId);
      break;
    case 'trade':
      sim.trade(action.event, action.index, playerId);
      break;
    case 'travel_outpost':
      sim.travelOutpost(action.to, playerId);
      break;
    case 'take_off':
      sim.takeOffTool(action.index, playerId);
      break;
    case 'recall':
      sim.recallBase(playerId);
      break;
    case 'manage_outpost':
      sim.manageOutpost(action.x, action.y, action.op, playerId);
      break;
    case 'tune_building':
      sim.tryTune(action.x, action.y, playerId);
      break;
    case 'specialize_turret':
      sim.trySpecialize(action.x, action.y, action.special, playerId);
      break;
    case 'ride':
      sim.tryRide(playerId);
      break;
    case 'fortify_core':
      sim.tryFortifyCore(playerId);
      break;
    case 'upgrade_building':
      sim.upgradeBuilding(action.x, action.y, playerId);
      break;
    case 'deposit_ammo':
      sim.depositAmmo(action.x, action.y, playerId);
      break;
    case 'pick_research':
      sim.pickResearch(action.id as Parameters<typeof sim.pickResearch>[0]);
      break;
    case 'call_great_raid':
      sim.callGreatRaid(playerId);
      break;
    case 'deposit_stock':
      sim.depositStock(playerId);
      break;
    case 'withdraw_stock':
      sim.withdrawStock(action.itemId, action.count, playerId, action.lv);
      break;
    case 'order_building':
      sim.orderBuilding(action.buildingId, action.count, playerId);
      break;
    case 'cancel_order':
      sim.cancelOrder(action.buildingId, playerId);
      break;
    case 'pick_gather':
      sim.pickGather(action.itemId, playerId, action.how);
      break;
    case 'upgrade_core':
      sim.tryUpgradeCore(playerId);
      break;
    case 'install_core_module':
      sim.tryInstallCoreModule(action.moduleId, playerId);
      break;
    case 'uninstall_core_module':
      sim.tryUninstallCoreModule(action.moduleId, playerId);
      break;
    case 'activate_emergency_shield':
      sim.tryActivateEmergencyShield(playerId);
      break;
    case 'advance_rocket_stage':
      sim.tryAdvanceRocketStage(playerId);
      break;
    case 'start_rocket_charging':
      sim.tryStartRocketCharging(playerId);
      break;
    case 'start_rocket_launch':
      sim.tryStartRocketLaunch(playerId);
      break;
    case 'toggle_board_rocket':
      sim.tryToggleBoardRocket(playerId);
      break;
    case 'set_assembler_recipe':
      sim.trySetAssemblerRecipe(action.recipeId, playerId);
      break;
    case 'collect_assembler_output':
      sim.tryCollectAssemblerOutput(playerId);
      break;
    case 'unlock_tech':
      sim.tryUnlockTech(action.techId, playerId);
      break;
  }
}
