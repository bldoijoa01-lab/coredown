import { DAY_EVENTS } from '../../core';
import { ELEVATOR_COST } from '../../core/simulation/underground';
import { VEIN_ORES } from '../../core/simulation/industry';
import { tileKey } from '../../core/world/coords';
import { ANTENNA_COST } from '../../core/simulation/antenna';
import { DRONE_COST, DRONE_GOODS, droneTotal } from '../../core/simulation/droneHangar';
import { CROPS, GREENHOUSE_COST, HARVEST_YIELD, POT_SERVINGS } from '../../core/simulation/farming';
import {
  BALANCE, CARGO_LOOT, ItemId, ToolTier, TileObjectType, getCargoCrates, getItemDefinition, getObjectDefinition,
  ToolKind, isStorageObject, type GameSimulation, type TileCoord,
  FEATURES, buildingFor } from '../../core';

export interface Prompt {
  /** 말풍선이 가리키는 칸(타일 좌표). */
  readonly x: number;
  readonly y: number;
  readonly title: string;
  /** 누를 키. 비어 있으면 지금은 누를 게 없다. */
  readonly key: string;
  readonly action: string;
  /** 안에 든 것이나 얻는 것. */
  readonly items: readonly { readonly id: ItemId; readonly count: number }[];
}

/** 손에 무엇도 겨누지 않아도 우클릭이 먹히는 설비. */
const NEARBY = [TileObjectType.OutpostCore, TileObjectType.Furnace, TileObjectType.Assembler, TileObjectType.ResearchStation, TileObjectType.Core, TileObjectType.RocketPad];
const ACTIONS: Partial<Record<TileObjectType, string>> = {
  [TileObjectType.Chest]: '상자 열기', [TileObjectType.RestoredWreck]: '창고 열기', [TileObjectType.CargoCrate]: '상자 열기',
  [TileObjectType.Furnace]: '용광로 열기', [TileObjectType.Assembler]: '조립기 열기', [TileObjectType.ResearchStation]: '연구대 열기',
  [TileObjectType.Core]: '코어 열기', [TileObjectType.RocketPad]: '로켓 콘솔', [TileObjectType.Turret]: '탄약 넣기',
  [TileObjectType.Generator]: '연료 넣기', [TileObjectType.PowerSwitch]: '켜기·끄기', [TileObjectType.Relay]: FEATURES.power ? '전선 잇기' : FEATURES.teamBuild ? undefined : '다시 잇기',
  [TileObjectType.ShipWreck]: '조사', [TileObjectType.SurveyedWreck]: '복원 재료 넣기', [TileObjectType.AncientTerminal]: '조사',
  [TileObjectType.SurveyedTerminal]: '조사',
};

function contents(sim: GameSimulation, coord: TileCoord, object: TileObjectType): Prompt['items'] {
  const chest = sim.chests.get(`${coord.x},${coord.y},${coord.layer}`);
  if (chest) {
    return chest.getSlotsSnapshot().filter((s) => s.id !== ItemId.None).slice(0, 4).map((s) => ({ id: s.id, count: s.count }));
  }
  // 참가자는 자기가 연 상자의 내용만 받으므로, 동료가 이미 비운 상자는 기록으로 거른다.
  if (object !== TileObjectType.CargoCrate || sim.isCrateEmptied(coord)) return [];
  const index = getCargoCrates(sim.world.seed, sim.world.generator.layout).findIndex((c) => c.x === coord.x && c.y === coord.y);
  return CARGO_LOOT[index] ?? [];
}

/** 전기를 쓰는 설비면 제목 옆에 전기 상태를 붙인다. */
function describe(sim: GameSimulation, coord: TileCoord, hovered: boolean): Prompt | null {
  const found = describeObject(sim, coord, hovered);
  const key = tileKey(coord);
  const node = sim.power.nodes.get(key);
  if (!FEATURES.power || !node || node.demandWatts <= 0 || node.kind === 'core') return found;
  const share = sim.power.satisfactionOf(key);
  const power = share < BALANCE.POWER_MIN_OPERATING_SATISFACTION ? '전기 없음!' : share < 1 ? '전기 부족!' : `전기 ${node.demandWatts}W 사용`;
  if (found) return { ...found, title: `${found.title} · ${power}` };
  if (!hovered) return null;
  const name = getObjectDefinition(sim.world.getTile(coord).object).displayName.replace(/\s*\(.*\)$/, '');
  return { x: coord.x + 0.5, y: coord.y, title: name, key: '', action: share < 1 ? `${power} 발전기를 이어 줘` : power, items: [] };
}

function describeObject(sim: GameSimulation, coord: TileCoord, hovered: boolean): Prompt | null {
  const object = sim.world.getTile(coord).object;
  if (object === TileObjectType.None) return null;
  const def = getObjectDefinition(object);
  const inReach = sim.isWithinReach(coord);
  const at = { x: coord.x + 0.5, y: coord.y, title: def.displayName, items: [] as Prompt['items'] };
  const shipIdle = sim.hasShipBase && !sim.coreCoord;
  const isShip = object === TileObjectType.ShipWreck || object === TileObjectType.WreckHull || object === TileObjectType.SurveyedWreck;
  let action = shipIdle && isShip ? '비상 기지 가동' : ACTIONS[object];
  // 다친 건물은 우클릭을 누르고 있으면 고쳐진다. 코어는 누르는 순간 창도 열린다.
  const tile = sim.world.getTile(coord);
  const [hp, maxHp] = object === TileObjectType.Core && sim.coreState ? [sim.coreState.hp, sim.coreState.maxHp] : [tile.objectHp, tile.objectMaxHp];
  if (FEATURES.twoNights && hovered && inReach && def.isPlayerBuilt && hp < maxHp) {
    return { ...at, items: [], key: '우클릭 꾹', action: `수리 ${Math.floor(hp)}/${maxHp}` };
  }
  // 렌치를 들고 겨누면 우클릭은 사용이 아니라 회수다. 코어는 회수할 수 없다.
  if (hovered && inReach && def.isPlayerBuilt && object !== TileObjectType.Core &&
    getItemDefinition(sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).id).toolKind === ToolKind.Wrench) {
    return { ...at, items: isStorageObject(object) ? contents(sim, coord, object) : [], key: '우클릭', action: '회수' };
  }
  if (object === TileObjectType.HangarFrame || object === TileObjectType.DroneHangar) {
    const built = object === TileObjectType.DroneHangar;
    const items = built
      ? DRONE_GOODS.map((id, i) => ({ id, count: sim.hangar?.stock[i] ?? 0 })).filter((item) => item.count > 0)
      : DRONE_COST.map(({ id, need }) => ({ id, count: need - (sim.hangarContributions.get(id) ?? 0) })).filter((item) => item.count > 0);
    const status = !built ? '재료 넣기' : sim.hangar && droneTotal(sim.hangar) > 0 ? `꺼내기 ${droneTotal(sim.hangar)}/200` : '드론이 모으는 중';
    if (!inReach) return hovered ? { ...at, items, key: '', action: status } : null;
    return { ...at, items, key: '우클릭', action: hovered ? status : `가리키고 ${status}` };
  }
  if (object === TileObjectType.AntennaFrame || object === TileObjectType.Antenna) {
    const built = object === TileObjectType.Antenna;
    const items = built ? [] : ANTENNA_COST.map(({ id, need }) => ({ id, count: need - (sim.antennaContributions.get(id) ?? 0) })).filter((item) => item.count > 0);
    const status = !built ? '재료 넣기' : !sim.antenna?.active ? '가동' : sim.antenna.signal ? '신호 확인' : '신호 찾기';
    if (!inReach) return hovered ? { ...at, items, key: '', action: status } : null;
    return { ...at, items, key: '우클릭', action: hovered ? status : `가리키고 ${status}` };
  }
  if (object === TileObjectType.GreenhouseFrame || object === TileObjectType.Greenhouse) {
    const built = object === TileObjectType.Greenhouse;
    const slots = sim.greenhouse?.slots ?? [];
    const items = built
      ? slots.filter((s) => CROPS[s.crop] && s.progress >= 1).map((s) => ({ id: CROPS[s.crop]!.yield, count: HARVEST_YIELD }))
      : GREENHOUSE_COST.map(({ id, need }) => ({ id, count: need - (sim.greenhouseContributions.get(id) ?? 0) })).filter((item) => item.count > 0);
    const growing = slots.filter((s) => s.crop !== ItemId.None).length;
    const status = !built ? '재료 넣기' : items.length ? '거두기' : growing ? `자라는 중 ${growing}/${slots.length}` : '씨앗 심기';
    if (!inReach) return hovered ? { ...at, items, key: '', action: status } : null;
    return { ...at, items, key: '우클릭', action: hovered ? status : `가리키고 ${status}` };
  }
  if (object === TileObjectType.ElevatorBroken || object === TileObjectType.Elevator) {
    const broken = object === TileObjectType.ElevatorBroken;
    const items = broken ? ELEVATOR_COST.map(({ id, need }) => ({ id, count: need - (sim.elevatorContributions.get(id) ?? 0) })).filter((item) => item.count > 0) : [];
    const status = broken ? '재료 넣어 고치기' : coord.layer < 0 ? '올라가기' : '내려가기';
    if (!inReach) return hovered ? { ...at, items, key: '', action: status } : null;
    return { ...at, items, key: '우클릭', action: hovered ? status : `가리키고 ${status}` };
  }
  if (object === TileObjectType.AutoMiner) {
    const miner = sim.miners.get(tileKey(coord));
    const ore = miner ? VEIN_ORES[miner.vein] : undefined;
    const items = !FEATURES.teamBuild && miner && ore !== undefined && miner.stored > 0 ? [{ id: ore, count: miner.stored }] : [];
    const status = FEATURES.teamBuild && !sim.isLinked(coord) ? '연결 끊김' : items.length ? '꺼내기' : '상태 확인';
    if (!inReach) return hovered ? { ...at, items, key: '', action: status } : null;
    return { ...at, items, key: '우클릭', action: hovered ? status : `가리키고 ${status}` };
  }
  if (object === TileObjectType.HeartyPot) {
    const left = POT_SERVINGS - (sim.pots.get(tileKey(coord))?.eaters.length ?? 0);
    if (!inReach) return hovered ? { ...at, items: [], key: '', action: `${left}그릇 남음` } : null;
    return { ...at, items: [], key: '우클릭', action: `한 그릇 먹기 (${left}그릇)` };
  }
  if (object === TileObjectType.Planter || object === TileObjectType.GrowTray) {
    const planter = sim.planters.get(`${coord.x},${coord.y},${coord.layer}`);
    const crop = planter ? CROPS[planter.crop] : undefined;
    const items = crop ? [{ id: crop.yield, count: HARVEST_YIELD }] : [];
    const status = !crop ? '씨앗을 들고 심기' : planter!.progress >= 1 ? '수확' : `자라는 중 ${Math.floor(planter!.progress * 100)}%`;
    if (!inReach) return hovered ? { ...at, items, key: '', action: status } : null;
    return { ...at, items, key: '우클릭', action: hovered ? status : `가리키고 ${status}` };
  }
  const kind = sim.buildingMod(coord)?.kind;
  if (FEATURES.tech && object === TileObjectType.Relay && hovered) {
    const name = buildingFor(object, kind)?.name ?? '연결기';
    const linked = sim.isLinked(coord);
    const stops = linked ? sim.dependentsOf(coord).length : 0;
    return { ...at, title: name, key: '', action: !linked ? '코어까지 이어지지 않았어요' : stops ? `끊기면 건물 ${stops}개가 멈춰요` : '끊겨도 멈추는 건물이 없어요' };
  }
  if (object === TileObjectType.Turret && sim.overloadedTurrets().has(`${coord.x},${coord.y},${coord.layer}`)) {
    return { ...at, key: '', action: '줄이 꽉 찼어요 · 코어에서 연결기 줄을 하나 더 내 주세요' };
  }
  if (kind && inReach) return { ...at, title: buildingFor(object, kind)?.name ?? at.title, key: '우클릭', action: sim.isLinked(coord) ? '업그레이드' : '연결기가 닿지 않아 멈췄어요' };
  if (object === TileObjectType.OutpostCore) {
    return inReach ? { ...at, title: '전초기지', key: '우클릭', action: '전초기지 열기' } : hovered ? { ...at, title: '전초기지', key: '', action: '가까이 가면 열 수 있어요' } : null;
  }
  if (FEATURES.tech && object === TileObjectType.ResearchStation) {
    if (!sim.isLinked(coord)) return { ...at, title: '연구소', key: inReach ? '우클릭' : '', action: '연결기가 닿지 않아 멈췄어요' };
    return inReach ? { ...at, title: '연구소', key: '우클릭', action: '연구 고르기' } : hovered ? { ...at, title: '연구소', key: '', action: '가까이 가면 연구를 골라요' } : null;
  }
  if (FEATURES.tech && (object === TileObjectType.Furnace || object === TileObjectType.Assembler)) {
    const made = object === TileObjectType.Furnace ? '광석을 알아서 구워요' : '기계 부품을 알아서 만들어요';
    if (!sim.isLinked(coord)) return { ...at, key: inReach ? '우클릭' : '', action: '연결기가 닿지 않아 멈췄어요' };
    return { ...at, key: inReach ? '우클릭' : '', action: inReach && object === TileObjectType.Furnace ? `${made} · 업그레이드` : made };
  }
  if (object === TileObjectType.Turret && FEATURES.teamBuild && !sim.isLinked(coord)) return { ...at, key: '', action: '연결기가 닿지 않아 멈췄어요' };
  if (object === TileObjectType.Workbench) return { ...at, key: 'C', action: '제작' };
  if (object === TileObjectType.Turret && !FEATURES.turretAmmo) action = FEATURES.tech ? '업그레이드' : undefined;
  if (action) {
    if (!inReach) return hovered ? { ...at, key: '', action: `가까이 가면 ${action}` } : null;
    const items = isStorageObject(object) ? contents(sim, coord, object) : [];
    if (object === TileObjectType.Turret && FEATURES.teamBuild) return { ...at, title: buildingFor(object)!.name, key: '우클릭', action };
    if (object === TileObjectType.Turret) {
      const turret = sim.turrets.get(`${coord.x},${coord.y},${coord.layer}`);
      if (turret && FEATURES.turretAmmo) action = `${action} (${turret.ammo}/${turret.maxAmmo})`;
    }
    // 겨누지 않으면 못 쓰는 설비는 그렇게 알려 준다.
    const aim = !hovered && !isStorageObject(object) && !NEARBY.includes(object) && !(FEATURES.tech && object === TileObjectType.Turret);
    return { ...at, items, key: '우클릭', action: aim ? `가리키고 ${action}` : action };
  }
  // 채집물은 마우스를 댔을 때만 알려 준다.
  if (!hovered || def.isPlayerBuilt || def.primaryDrop === ItemId.None) return null;
  const held = getItemDefinition(sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).id);
  const items = [{ id: def.primaryDrop, count: def.primaryDropCount }];
  if (def.requiredToolTier > ToolTier.Hand && held.toolTier < def.requiredToolTier) return { ...at, items, key: '', action: '더 좋은 곡괭이가 필요해' };
  return { ...at, items, key: inReach ? '좌클릭 꾹' : '', action: inReach ? '채집' : '가까이 가면 채집' };
}

/** 지금 머리 위에 띄울 안내. 쓰러진 팀원 → 마우스를 댄 것 → 가장 가까운 설비 순서다. */
export function interactPrompt(sim: GameSimulation, aim: TileCoord | null): Prompt | null {
  const p = sim.player;
  if (p.lifeState !== 'alive') return null;
  const mate = sim.getConnectedPlayers().find((o) => o.id !== p.id && o.lifeState === 'downed' && o.layer === p.layer &&
    Math.hypot(o.x - p.x, o.y - p.y) <= BALANCE.REVIVE_RADIUS);
  if (mate) return { x: mate.x, y: mate.y - 0.6, title: mate.name, key: '우클릭 꾹', action: '구조', items: [] };
  const event = p.layer === 0 ? sim.dayEvents.find((e) => (aim && Math.hypot(e.x - aim.x - .5, e.y - aim.y - .5) < 1.5) || Math.hypot(e.x - p.x, e.y - p.y) <= 2) : undefined;
  if (event) {
    const cfg = DAY_EVENTS[event.kind];
    const near = Math.hypot(event.x - p.x, event.y - p.y) <= 3.5;
    const status = event.kind === 'robot' && event.follow ? '코어로 데려가는 중' : event.hp > 1 ? `${cfg.verb} (${event.hp}번)` : cfg.verb;
    return { x: event.x, y: event.y - 0.5, title: cfg.name, key: near ? '우클릭' : '', action: near ? status : '가까이 가 주세요', items: [] };
  }
  const hovered = aim ? describe(sim, aim, true) : null;
  if (hovered) return hovered;
  const center = p.currentTileCoord;
  let best: Prompt | null = null;
  let bestSq = Infinity;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const coord = { x: center.x + dx, y: center.y + dy, layer: center.layer };
      const sq = (coord.x + 0.5 - p.x) ** 2 + (coord.y + 0.5 - p.y) ** 2;
      if (sq >= bestSq || sq > 2.5 * 2.5) continue;
      const found = describe(sim, coord, false);
      if (found) { best = found; bestSq = sq; }
    }
  }
  return best;
}
