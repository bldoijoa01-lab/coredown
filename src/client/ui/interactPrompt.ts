import { buildingLevel } from '../../core/simulation/build';
import { carcassName, isGatherable, sureOf } from '../../core/simulation/gathering';
import { DAY_EVENTS, cabinThingAt } from '../../core';
import { ANIMALS, isAnimal } from '../../core/simulation/wildlife';
import { PET, petFood, petFoodName } from '../../core/simulation/pets';
import { ELEVATOR_COST, FLOORS } from '../../core/simulation/underground';
import { withParticle } from '../../core/simulation/bosses';
import { tileKey } from '../../core/world/coords';
import { CROPS, FARM, HARVEST_YIELD, POT_SERVINGS, isPlot, PLOT } from '../../core/simulation/farming';
import { LOCKERS } from './jobPanel';
import {
  BALANCE, CARGO_LOOT, ItemId, TileObjectType, getCargoCrates, getItemDefinition, getObjectDefinition,
  ToolKind, isStorageObject, type GameSimulation, type TileCoord,
  buildingFor } from '../../core';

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
  [TileObjectType.Furnace]: '용광로 열기', [TileObjectType.Assembler]: '조립기 열기', [TileObjectType.ResearchStation]: '연구 고르기',
  [TileObjectType.Core]: '코어 열기', [TileObjectType.RocketPad]: '로켓 콘솔', [TileObjectType.Turret]: '업그레이드',
  [TileObjectType.Generator]: '연료 넣기', [TileObjectType.PowerSwitch]: '켜기·끄기', [TileObjectType.Relay]: undefined,
  [TileObjectType.ShipWreck]: '조사', [TileObjectType.SurveyedWreck]: '복원 재료 넣기', [TileObjectType.AncientTerminal]: '조사',
  [TileObjectType.SurveyedTerminal]: '조사', [TileObjectType.CabinLocker]: '장비함 열기',
};

function contents(sim: GameSimulation, coord: TileCoord, object: TileObjectType): Prompt['items'] {
  const chest = sim.chests.get(`${coord.x},${coord.y},${coord.layer}`);
  if (chest) {
    return chest.getSlotsSnapshot().filter((s) => s.id !== ItemId.None).slice(0, 4).map((s) => ({ id: s.id, count: s.count }));
  }
  // 참가자는 자기가 연 상자의 내용만 받으므로, 동료가 이미 비운 상자는 기록으로 거른다.
  if (object !== TileObjectType.CargoCrate || sim.isCrateEmptied(coord)) return [];
  const index = getCargoCrates(sim.world.seed, sim.world.generator.layout).findIndex((c) => c.x === coord.x && c.y === coord.y);
  // 비상 포탑은 채울 때 빼므로(fillCargoCrate) 미리보기에도 넣지 않는다.
  return (CARGO_LOOT[index] ?? []).filter(({ id }) => id !== ItemId.TurretItem);
}

/** 전기를 쓰는 설비면 제목 옆에 전기 상태를 붙인다. */
function describe(sim: GameSimulation, at: TileCoord, hovered: boolean): Prompt | null {
  // 큰 건물은 어느 칸이든 그 건물이고, 말풍선은 건물 한가운데 위에 띄운다.
  const coord = sim.world.anchorOf(at);
  const found = describeObject(sim, coord, hovered);
  const size = sim.world.getTile(coord).size;
  return found && size ? { ...found, x: sim.buildingCenter(coord).x, y: coord.y + 1 - size.h } : found;
}

function describeObject(sim: GameSimulation, coord: TileCoord, hovered: boolean): Prompt | null {
  const object = sim.world.getTile(coord).object;
  if (object === TileObjectType.None) return null;
  const def = getObjectDefinition(object);
  const thing = object === TileObjectType.CabinThing ? cabinThingAt(coord.x, coord.y) : null;
  if (thing) return sim.isWithinReach(coord) ? { x: coord.x + 0.5, y: coord.y, title: thing.name, key: '우클릭', action: thing.act, items: [] } : hovered ? { x: coord.x + 0.5, y: coord.y, title: thing.name, key: '', action: '가까이 가 주세요', items: [] } : null;
  const inReach = sim.isWithinReach(coord), locker = sim.lockerAt(coord.x, coord.y, coord.layer);
  const at = { x: coord.x + 0.5, y: coord.y, title: locker !== null ? `🧰 ${LOCKERS[locker]!.name}` : buildingFor(object, sim.buildingMod(coord)?.kind)?.name ?? def.displayName, items: [] as Prompt['items'] };
  const shipIdle = sim.hasShipBase && !sim.coreCoord;
  const isShip = object === TileObjectType.ShipWreck || object === TileObjectType.WreckHull || object === TileObjectType.SurveyedWreck;
  let action = shipIdle && isShip ? '기지 자리 고르기' : ACTIONS[object];
  // 다친 건물은 우클릭을 누르고 있으면 고쳐진다. 코어는 누르는 순간 창도 열린다.
  const tile = sim.world.getTile(coord);
  const [hp, maxHp] = object === TileObjectType.Core && sim.coreState ? [sim.coreState.hp, sim.coreState.maxHp] : [tile.objectHp, tile.objectMaxHp];
  if (hovered && inReach && def.isPlayerBuilt && hp < maxHp) {
    return { ...at, items: [], key: '우클릭 꾹', action: `수리 ${Math.floor(hp)}/${maxHp}` };
  }
  // 렌치를 들고 겨누면 우클릭은 사용이 아니라 회수다. 코어는 회수할 수 없다.
  if (hovered && inReach && def.isPlayerBuilt && object !== TileObjectType.Core &&
    getItemDefinition(sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).id).toolKind === ToolKind.Wrench) {
    return { ...at, items: isStorageObject(object) ? contents(sim, coord, object) : [], key: '우클릭', action: '회수' };
  }
  if (object === TileObjectType.ElevatorBroken || object === TileObjectType.Elevator) {
    const broken = object === TileObjectType.ElevatorBroken;
    const items = broken ? ELEVATOR_COST.map(({ id, need }) => ({ id, count: need - (sim.elevatorContributions.get(id) ?? 0) })).filter((item) => item.count > 0) : [];
    const status = broken ? '재료 넣어 고치기' : coord.layer < 0 ? '올라가기' : '내려가기';
    if (!inReach) return hovered ? { ...at, items, key: '', action: status } : null;
    return { ...at, items, key: '우클릭', action: hovered ? status : `가리키고 ${status}` };
  }
  if (object === TileObjectType.DeepShaft) {
    const way = sim.shaftFloor(coord), floor = way?.floor, above = floor && FLOORS[FLOORS.indexOf(floor) - 1];
    const status = !way || !floor || way.up ? '올라가기' : sim.elevator?.[floor.open] ? `‘${floor.name}’ 내려가기` : above && sim.elevator?.[above.slain] === undefined ? `${withParticle(above.boss, '을', '를')} 먼저 쓰러뜨리기` : sim.canOpenFloor(floor) ? '길 열기' : `채집이나 전투 ${floor.at.OPEN_AT} 필요`;
    if (!inReach) return hovered ? { ...at, items: [], key: '', action: status } : null;
    return { ...at, items: [], key: '우클릭', action: hovered ? status : `가리키고 ${status}` };
  }
  if (object === TileObjectType.AutoMiner || object === TileObjectType.Gatherer) {
    const items: Prompt['items'] = [];
    const miner = sim.miners.get(tileKey(coord));
    const status = !sim.isLinked(coord) ? '연결 끊김' : miner && sim.minerFull(miner) ? '창고 가득' : '상태 확인';
    if (!inReach) return hovered ? { ...at, items, key: '', action: status } : null;
    return { ...at, items, key: '우클릭', action: hovered || status === '창고 가득' ? status : `가리키고 ${status}` };
  }
  if (object === TileObjectType.HeartyPot) {
    const left = POT_SERVINGS - (sim.pots.get(tileKey(coord))?.eaters.length ?? 0);
    if (!inReach) return hovered ? { ...at, items: [], key: '', action: `${left}그릇 남음` } : null;
    return { ...at, items: [], key: '우클릭', action: `한 그릇 먹기 (${left}그릇)` };
  }
  if (isPlot(object) || object === TileObjectType.GrowTray) {
    const planter = sim.planters.get(`${coord.x},${coord.y},${coord.layer}`);
    const crop = planter ? CROPS[planter.crop] : undefined;
    if (sim.nights && isPlot(object)) {
      const now = !sim.isLinked(coord) ? '연결기가 닿지 않아 멈췄어요' : `${crop?.name ?? '외계 곡물'} ${Math.floor((planter?.progress ?? 0) * 100)}%`;
      const bed = object === TileObjectType.MushroomBed, times = bed ? PLOT.BED_YIELD : object === TileObjectType.BigGarden ? PLOT.BIG_YIELD : 1;
      const out = [{ id: crop?.yield ?? (bed ? ItemId.Mushroom : ItemId.Grain), count: Math.floor(FARM.YIELD * times * (planter?.rich ? PLOT.RICH_YIELD : 1) * (planter?.crop === ItemId.Herb ? PLOT.HERB_SHARE : 1)) }];
      const rich = planter?.rich ? ` · 거름 ${planter.rich}번` : '';
      const feed = sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).id === ItemId.Fiber && sim.hasUnlock('farm', PLOT.RICH_AT) && !planter?.rich;
      if (!inReach) return hovered ? { ...at, items: out, key: '', action: now } : null;
      return { ...at, items: out, key: '우클릭', action: `${now}${rich}${feed ? ' · 거름 주기' : bed ? '' : ' · 작물 바꾸기'}` };
    }
    const items = crop ? [{ id: crop.yield, count: HARVEST_YIELD }] : [];
    const status = !crop ? '씨앗을 들고 심기' : planter!.progress >= 1 ? '수확' : `자라는 중 ${Math.floor(planter!.progress * 100)}%`;
    if (!inReach) return hovered ? { ...at, items, key: '', action: status } : null;
    return { ...at, items, key: '우클릭', action: hovered ? status : `가리키고 ${status}` };
  }
  const kind = sim.buildingMod(coord)?.kind;
  if (hovered && (object === TileObjectType.SpikeTrap || object === TileObjectType.StickyBog)) {
    const tuned = !!sim.world.getTile(coord).tuned;
    if (tuned || (inReach && sim.canTune(coord))) return { ...at, key: tuned ? '' : '우클릭', action: tuned ? '손본 함정이에요' : '함정 손보기' };
  }
  if (object === TileObjectType.Relay && hovered) {
    const name = buildingFor(object, kind)?.name ?? '연결기';
    const linked = sim.isLinked(coord);
    const stops = linked ? sim.dependentsOf(coord).length : 0;
    return { ...at, title: name, key: '', action: !linked ? '코어까지 이어지지 않았어요' : stops ? `끊기면 건물 ${stops}개가 멈춰요` : '끊겨도 멈추는 건물이 없어요' };
  }
  if (object === TileObjectType.Turret && sim.overloadedTurrets().has(`${coord.x},${coord.y},${coord.layer}`)) {
    return { ...at, key: '', action: '줄이 꽉 찼어요 · 코어에서 연결기 줄을 하나 더 내 주세요' };
  }
  if (kind && object !== TileObjectType.Workbench && inReach) return { ...at, title: buildingFor(object, kind)?.name ?? at.title, key: '우클릭', action: sim.isLinked(coord) ? '업그레이드' : '연결기가 닿지 않아 멈췄어요' };
  if (object === TileObjectType.OutpostCore) {
    return inReach ? { ...at, title: '전초기지', key: '우클릭', action: '전초기지 열기' } : hovered ? { ...at, title: '전초기지', key: '', action: '가까이 가면 열 수 있어요' } : null;
  }
  if (object === TileObjectType.ResearchStation) {
    if (!sim.isLinked(coord)) return { ...at, title: '연구소', key: inReach ? '우클릭' : '', action: '연결기가 닿지 않아 멈췄어요' };
    return inReach ? { ...at, title: '연구소', key: '우클릭', action: '연구 고르기' } : hovered ? { ...at, title: '연구소', key: '', action: '가까이 가면 연구를 골라요' } : null;
  }
  if ((object === TileObjectType.Furnace || object === TileObjectType.Assembler)) {
    const made = object === TileObjectType.Furnace ? '광석을 알아서 구워요' : '기계 부품을 알아서 만들어요';
    if (!sim.isLinked(coord)) return { ...at, key: inReach ? '우클릭' : '', action: '연결기가 닿지 않아 멈췄어요' };
    return { ...at, key: inReach ? '우클릭' : '', action: inReach && object === TileObjectType.Furnace ? `${made} · 업그레이드` : made };
  }
  if ((object === TileObjectType.RepairTower || object === TileObjectType.WatchTower || object === TileObjectType.ElectricFence || object === TileObjectType.DischargeCoil || object === TileObjectType.ShieldTower) && !sim.isLinked(coord)) {
    return { ...at, key: '', action: '연결기가 닿지 않아 멈췄어요' };
  }
  if (object === TileObjectType.Turret && !sim.isLinked(coord)) return { ...at, key: '', action: '연결기가 닿지 않아 멈췄어요' };
  if (object === TileObjectType.Workbench) return { ...at, title: `${at.title} Lv${buildingLevel(object, sim.buildingMod(coord))}`, key: 'C', action: '만들기 · 우클릭: 레벨 올리기' };
  if (object === TileObjectType.Turret) action = '업그레이드';
  if (action) {
    if (!inReach) return hovered ? { ...at, key: '', action: `가까이 가면 ${action}` } : null;
    const items = isStorageObject(object) ? contents(sim, coord, object) : [];
    if (object === TileObjectType.Turret) return { ...at, title: buildingFor(object)!.name, key: '우클릭', action };
    // 겨누지 않으면 못 쓰는 설비는 그렇게 알려 준다.
    const aim = !hovered && !isStorageObject(object) && !NEARBY.includes(object);
    return { ...at, items, key: '우클릭', action: aim ? `가리키고 ${action}` : action };
  }
  // 채집물은 마우스를 댔을 때만 알려 준다.
  if (!hovered || def.isPlayerBuilt || def.primaryDrop === ItemId.None) return null;
  const all = sureOf(sim.tileYields(object, sim.player.id)), items = all.filter((y) => !sim.gatherLock(y)).slice(0, 2).map(({ id, count }) => ({ id, count }));
  const lock = all.map((y) => sim.gatherLock(y)).find((need) => need);
  if (!items.length) return { ...at, items: [{ id: def.primaryDrop, count: all[0]!.count }], key: '', action: `${lock} 필요` };
  return { ...at, items, key: '우클릭', action: `${inReach ? '채집' : '걸어가서 채집'}${lock ? ` · ${lock} 있으면 더 캠` : ''}` };
}

/** 지금 머리 위에 띄울 안내. 쓰러진 팀원 → 마우스를 댄 것 → 가장 가까운 설비 순서다. */
export function interactPrompt(sim: GameSimulation, aim: TileCoord | null): Prompt | null {
  const p = sim.player;
  if (p.lifeState !== 'alive') return null;
  const mate = sim.getConnectedPlayers().find((o) => o.id !== p.id && o.lifeState === 'downed' && o.layer === p.layer &&
    Math.hypot(o.x - p.x, o.y - p.y) <= BALANCE.REVIVE_RADIUS);
  if (mate) return { x: mate.x, y: mate.y - 0.6, title: mate.name, key: '우클릭 꾹', action: '구조', items: [] };
  const mark = p.layer === 0 ? sim.siteMarks.find((m) => (aim && Math.hypot(m.x - aim.x - .5, m.y - aim.y - .5) < 1) || Math.hypot(m.x - p.x, m.y - p.y) <= (m.kind === 'dodam' ? 1.2 : 1.8)) : undefined;
  if (mark) {
    const near = Math.hypot(mark.x - p.x, mark.y - p.y) <= 2.5;
    if (mark.kind === 'dodam') return { x: mark.x, y: mark.y - 1.1, title: '도담', key: near ? '우클릭' : '', action: near ? '말 걸기' : '가까이 가 주세요', items: [] };
    const verb = mark.kind === 'trace' ? '들어 보기' : mark.kind === 'door' ? '두드리기' : mark.kind === 'vein' ? `캐기 (${mark.left}번)` : mark.kind === 'hatch' ? '격벽 열기' : '상자 열기';
    const title = mark.kind === 'trace' ? '낡은 교신기' : mark.kind === 'door' ? '관제실 문' : mark.kind === 'vein' ? '결정 광맥' : mark.kind === 'hatch' ? '격벽' : '배의 상자';
    return { x: mark.x, y: mark.y - 0.5, title, key: near && !mark.locked ? '우클릭' : '', action: mark.locked ? (mark.kind === 'door' || mark.kind === 'trace' ? '둘레의 놈들을 먼저 쓰러뜨리세요' : '파수꾼을 먼저 쓰러뜨리세요') : near ? verb : '가까이 가 주세요', items: [] };
  }
  const event = p.layer === 0 ? sim.dayEvents.find((e) => (aim && Math.hypot(e.x - aim.x - .5, e.y - aim.y - .5) < 1.5) || Math.hypot(e.x - p.x, e.y - p.y) <= 2) : undefined;
  if (event) {
    const cfg = DAY_EVENTS[event.kind];
    const near = Math.hypot(event.x - p.x, event.y - p.y) <= 3.5;
    const status = event.kind === 'robot' && event.follow ? '코어로 데려가는 중' : event.hp > 1 ? `${cfg.verb} (${event.hp}번)` : cfg.verb;
    return { x: event.x, y: event.y - 0.5, title: cfg.name, key: near ? '우클릭' : '', action: near ? status : '가까이 가 주세요', items: [] };
  }
  const beast = aim ? sim.tameTarget(p, aim.x + 0.5, aim.y + 0.5) : null;
  if (beast && isAnimal(beast.kind)) {
    const foods = petFood(beast.kind), have = foods.reduce((n, id) => n + p.inventory.countOf(id), 0), weak = beast.hp <= beast.maxHp * PET.WEAK;
    return { x: beast.x, y: beast.y - 0.9, title: ANIMALS[beast.kind].name, key: weak && have >= PET.FOOD ? '우클릭' : '', action: !weak ? `체력 ${Math.round(PET.WEAK * 100)}% 아래면 길들일 수 있어요` : have >= PET.FOOD ? '먹이 주고 길들이기' : `${petFoodName(beast.kind)} ${PET.FOOD}개 필요`, items: [] };
  }
  const body = sim.carcassNear(p, aim ? aim.x + 0.5 : p.x, aim ? aim.y + 0.5 : p.y);
  if (body) return { x: body.x, y: body.y - 0.5, title: `${carcassName(body)} · Lv${body.lv ?? 1}`, key: '우클릭', action: '채집', items: [] };
  const hovered = aim ? describe(sim, aim, true) : null;
  if (hovered) return hovered;
  if (aim && aim.layer === p.layer && Math.hypot(aim.x + 0.5 - p.x, aim.y + 0.5 - p.y) <= 2.5) {
    const object = sim.world.getTile(aim).object;
    if (isGatherable(object)) return { x: aim.x + 0.5, y: aim.y, title: `${getObjectDefinition(object).displayName} · Lv${sim.levelAt(aim.x, aim.y, aim.layer)}`, key: '우클릭', action: '채집', items: [] };
  }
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
