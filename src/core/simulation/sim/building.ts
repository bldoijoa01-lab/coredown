import { FOCUS_FX } from '../focus';
import {
  type BuildingSpec,
  SPECIAL_COST,
  TURRET_SPECIALS,
  isSpecial,
  ARMORED_HP,
  AMMO, ROUND_ITEMS, ROUND_KINDS, roundCount,
  MAX_LEVEL,
  WALL_UPGRADES,
  buildingLevel,
  benchCap,
  upgradeCost,
  type BuildingMod,
  BENCH_NAMES,
  HAND_REPAIR,
  buildingFor,
  findBuilding,
  isStockItem,
  BUILD_SECONDS,
  DIRECT_BUILDINGS,
  ORDER_CAP,
} from '../build';
import { DEEP } from '../underground';
import { GATHER_REACH } from '../industry';
import type { CraftStation } from '../../items/craftingSystem';
import { withLevel, type UsedLot } from '../../items/materialLevel';
import { assembleCost, craftedItem, stationOf, findCrafted, findProcess } from '../../combat/crafted';
import { forgeText } from '../../combat/forge';
import { BALANCE } from '../../config/balance';
import { CORE_FORTIFY_COST, GEAR_SECONDS, HAND_SECONDS } from '../../items/craftingSystem';
import { ItemCategory, ItemId, getItemDefinition, type Forge } from '../../items/itemTypes';
import { offsetTile, tileKey, type TileCoord } from '../../world/coords';
import { GroundType, TileObjectType, footprint, isObjectSolid, type TileSize } from '../../world/types';
import { ENH, ENH_STEPS } from '../skillBook';
import { BUILD_FX, thriftCost, STAT_XP } from '../skills';
import { createTileWithObject, getObjectDefinition } from '../../world/worldGenerator';
import type { StructureRepairedEvent } from '../entities';
import { PlayerState, type PlayerInputState } from '../playerState';
import { directionLabel } from '../threatSystem';
import { CARD_FX } from '../dawnCards';
import { type WorkOrder } from '../nightRaids';
import { isPlayerBuiltStructure, NATURE, SIZED_FLAG, HELP, TRAPS, WALLS } from './shared';
import { SimPlacing } from './placing';

/** 건물이 아닌 것은 만드는 사람이 손으로 만든다. */
export const byHand = (order: Pick<WorkOrder, 'id'>): boolean => !findBuilding(order.id);
/** 한 사람이 이어서 만들 수 있는 수. */
export const HAND_CAP = 40;

/** 건물 주문·제작·업그레이드와 고치기. */
export abstract class SimBuilding extends SimPlacing {
  // 뒤 묶음이 채우는 것
  protected abstract masterwork(p: PlayerState, forge: Forge): Forge;
  protected abstract learnMade(p: PlayerState, order: WorkOrder): void;

  public canPlaceObjectAt(target: TileCoord, objType: TileObjectType, playerId = this.localPlayerId, size?: TileSize): boolean {
    if (size) {
      // 광맥 노출이나 건설 범위는 기준 칸으로 보고, 나머지 칸은 비어 있기만 하면 된다.
      for (const { dx, dy } of footprint(size)) {
        if ((dx || dy) && !this.partFits({ x: target.x + dx, y: target.y + dy, layer: target.layer }, undefined, objType === TileObjectType.OutpostCore)) return false;
      }
    }
    if (!this.world.isInBounds(target)) {
      return false;
    }
    if (target.layer > 0) return false;
    const existing = this.world.getTile(target);
    if (existing.ground === GroundType.Lava) {
      return false;
    }
    if (objType === TileObjectType.GeothermalGenerator && existing.ground !== GroundType.GeothermalVent) {
      return false;
    }
    if (target.layer < 0 && (objType === TileObjectType.SolarPanel || objType === TileObjectType.Core || objType === TileObjectType.RocketPad)) return false;
    // 검은 굴에는 연결기 신호가 닿지 않아 횃불만 놓는다.
    if (target.layer <= DEEP.LAYER && objType !== TileObjectType.Torch) return false;
    if (objType === TileObjectType.AutoMiner && this.veinBeside(target) === undefined) return false;
    if (objType === TileObjectType.Gatherer && !this.gatherSources(target).length) return false;
    if (existing.object !== TileObjectType.None && existing.object !== TileObjectType.AlienGrass &&
        !(existing.object === TileObjectType.GeothermalVent && objType === TileObjectType.GeothermalGenerator)) {
      return false;
    }
    if (objType !== TileObjectType.Core && objType !== TileObjectType.OutpostCore && !this.isInBuildArea(target)) {
      return false;
    }
    if (objType === TileObjectType.Core && this.coreCoord !== null) {
      return false;
    }
    if (isObjectSolid(objType)) {
      const checkPlayers = this.getConnectedPlayers();
      const targets = checkPlayers.length > 0 ? checkPlayers : [this.players.get(playerId) ?? this.player];
      for (const pl of targets) {
        const minX = pl.x - pl.radius;
        const maxX = pl.x + pl.radius;
        const minY = pl.y - pl.radius;
        const maxY = pl.y + pl.radius;
        if (maxX > target.x && minX < target.x + 1 && maxY > target.y && minY < target.y + 1) {
          return false;
        }
      }
    }
    return true;
  }

  /** 큰 건물의 나머지 칸이 들어갈 수 있는 빈 땅인지. 전초기지는 나무와 바위를 밀어내고 앉는다. */
  protected partFits(at: TileCoord, players: readonly PlayerState[] = this.getConnectedPlayers(), overNature = false): boolean {
    if (!this.world.isInBounds(at)) return false;
    const tile = this.world.getTile(at);
    if (tile.ground === GroundType.Lava || (tile.object !== TileObjectType.None && tile.object !== TileObjectType.AlienGrass && !(overNature && NATURE.has(tile.object)))) return false;
    return !players.some((p) => p.layer === at.layer && p.x + p.radius > at.x && p.x - p.radius < at.x + 1 && p.y + p.radius > at.y && p.y - p.radius < at.y + 1);
  }

  /** 이 자리에 들어가면 건물 크기를, 막혀 있으면 undefined(1칸)를 돌려준다. */
  protected sizeThatFits(at: TileCoord, size: TileSize | undefined, players?: readonly PlayerState[]): TileSize | undefined {
    return size && footprint(size).every(({ dx, dy }) => (!dx && !dy) || this.partFits({ x: at.x + dx, y: at.y + dy, layer: at.layer }, players)) ? size : undefined;
  }

  /** 옛 저장의 한 칸짜리 건물을 새 크기로 키운다. 곁이 막힌 건물은 그대로 둔다. */
  public adoptBuildingSizes(): void {
    // 저격 포탑은 그림만 높고 땅은 한 칸이다. 두 칸으로 지었던 것도 줄인다.
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      const size = buildingFor(newTile.object, this.buildingMod(coord)?.kind)?.size;
      if (size?.w === 1 && size.h === 1 && newTile.size?.h !== 1) this.world.setTile(coord, { ...this.world.getTile(coord), size });
    }
    if (this.guideFlags.has(SIZED_FLAG)) return;
    this.guideFlags.add(SIZED_FLAG);
    const players = [...this.players.values()];
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      if (newTile.size) continue;
      const size = this.sizeThatFits(coord, buildingFor(newTile.object, this.buildingMod(coord)?.kind)?.size, players);
      if (size) this.world.setTile(coord, { ...this.world.getTile(coord), size });
    }
  }

  /** 우클릭을 누르고 있으면 겨눈 건물을 고친다. 재료는 들지 않는다. */
  protected canBuild(level: number, playerId: string): boolean { return !!this.nights && this.hasUnlock('build', level, playerId); }

  protected repairScale(playerId: string): number {
    return (this.hasCard('mechanic') ? CARD_FX.MECHANIC_REPAIR : 1) * (this.canBuild(BUILD_FX.QUICK, playerId) ? BUILD_FX.REPAIR : 1);
  }

  /** 지금 그 사람이 이 건물을 손볼 수 있는지(함정 10, 포탑 25). */
  public canTune(coord: TileCoord, playerId = this.localPlayerId): boolean {
    const tile = this.world.getTile(coord);
    const need = TRAPS.has(tile.object) ? BUILD_FX.TRAP : tile.object === TileObjectType.Turret ? BUILD_FX.TUNE : null;
    return need !== null && !tile.tuned && this.canBuild(need, playerId);
  }

  /** 함정이나 포탑을 손본다. 함정은 둘레 8칸의 함정도 함께. */
  public tryTune(x: number, y: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p?.isAlive || !Number.isInteger(x) || !Number.isInteger(y)) return false;
    const target = { x, y, layer: p.layer };
    if (!this.world.isInBounds(target)) return false;
    const at = this.world.anchorOf(target);
    if (this.distanceTo(at, playerId) > 6) return false;
    const trap = TRAPS.has(this.world.getTile(at).object), spots = [at];
    if (trap) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) spots.push(offsetTile(at, dx, dy));
    let done = 0;
    for (const spot of spots) {
      if (!this.world.isInBounds(spot) || !this.canTune(spot, playerId) || TRAPS.has(this.world.getTile(spot).object) !== trap) continue;
      this.world.setTile(spot, { ...this.world.getTile(spot), tuned: true });
      done += 1;
    }
    if (done) this.emitToast(trap ? `함정 ${done}개를 손봤어요.` : `포탑을 손봤어요. 피해 +${Math.round((BUILD_FX.TURRET - 1) * 100)}%`, playerId);
    return done > 0;
  }

  /** 건설 30: 재료를 들여 코어의 최대 체력을 한 번 올린다. */
  public tryFortifyCore(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), core = this.coreState, at = this.coreCoord;
    if (!p?.isAlive || !core || !at || !this.nights || this.nights.fortified || !this.canBuild(BUILD_FX.FORTIFY, playerId)) return false;
    if (p.layer !== at.layer || Math.hypot(at.x + 0.5 - p.x, at.y + 0.5 - p.y) > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('코어 곁에서 강화할 수 있어요.', playerId);
      return false;
    }
    const short = CORE_FORTIFY_COST.find(({ id, count }) => this.teamCount(id, playerId) < count);
    if (short) {
      this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId);
      return false;
    }
    this.spend(p, CORE_FORTIFY_COST);
    this.nights.fortified = true;
    this.setCoreLevel(core.level);
    this.emitToast(`${p.name}님이 코어를 강화했어요! 최대 체력 ${core.maxHp}`);
    return true;
  }

  protected handRepair(p: PlayerState, dt: number, inp: PlayerInputState, reviving: ReadonlyMap<string, PlayerState>): void {
    const busy = !inp.interactHeld || [...reviving.values()].includes(p);
    const target = busy ? null : this.getAimedTile(inp.aimWorldX, inp.aimWorldY, p.id);
    if (!target || !this.isWithinReach(target, p.id)) { this.repairTimers.delete(p.id); return; }
    const time = (this.repairTimers.get(p.id) ?? 0) + dt;
    if (time < HAND_REPAIR.SECONDS) { this.repairTimers.set(p.id, time); return; }
    this.repairTimers.set(p.id, 0);
    const amount = HAND_REPAIR.HP * this.repairScale(p.id);
    this.tryRepairStructure(target, amount, p.id, true);
    // 벽이나 문을 가리키면 둘레 8칸의 벽·문도 함께 고친다.
    const aimed = this.world.getTile(target).object;
    if (!WALLS.has(aimed) && aimed !== TileObjectType.Gate) return;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const near = offsetTile(target, dx, dy);
        const object = this.world.getTile(near).object;
        if (WALLS.has(object) || object === TileObjectType.Gate) this.tryRepairStructure(near, amount, p.id, true);
      }
    }
  }

  protected tryRepairStructure(target: TileCoord, amount: number, playerId: string, quiet = false): boolean {
    const tile = this.world.getTile(target);
    if (!isPlayerBuiltStructure(tile.object)) {
      return false;
    }
    if (tile.object === TileObjectType.Core && this.coreState) {
      if (this.coreState.hp >= this.coreState.maxHp) {
        return false;
      }
      const next = Math.min(this.coreState.maxHp, this.coreState.hp + amount);
      const gained = next - this.coreState.hp;
      this.coreState.hp = next;
      this.trainRepair(target, gained, playerId);
      const ev: StructureRepairedEvent = {
        coord: target,
        amount: gained,
        hp: this.coreState.hp,
        maxHp: this.coreState.maxHp,
      };
      for (const l of this.structureRepairedListeners) l(ev);
      if (!quiet) this.emitToast(`기지 코어 수리 +${gained} (${this.coreState.hp}/${this.coreState.maxHp})`, playerId);
      return true;
    }
    if (tile.objectHp >= tile.objectMaxHp) {
      return false;
    }
    const next = Math.min(tile.objectMaxHp, tile.objectHp + amount);
    const gained = next - tile.objectHp;
    tile.objectHp = next;
    this.trainRepair(target, gained, playerId);
    if (tile.object === TileObjectType.RocketPad && this.rocketState) {
      this.rocketState.hp = next;
    }
    this.world.setTile(target, tile);
    this.emitTileDamaged({ coord: target, hp: tile.objectHp, maxHp: tile.objectMaxHp });
    if (quiet) return true;
    const ev: StructureRepairedEvent = {
      coord: target,
      amount: gained,
      hp: tile.objectHp,
      maxHp: tile.objectMaxHp,
    };
    for (const l of this.structureRepairedListeners) l(ev);
    this.emitToast(`${getObjectDefinition(tile.object).displayName} 수리 +${gained}`, playerId);
    return true;
  }

  /** 지을 수 있는지. 못 지으면 까닭을 돌려준다. */
  public buildProblem(buildingId: string, target: TileCoord, playerId = this.localPlayerId): string | null {
    const spec = findBuilding(buildingId);
    if (!spec) return '지을 수 없어요.';
    if (!this.coreCoord) return '먼저 함선 기지를 켜 주세요.';
    if (target.layer > 0) return '아직은 지을 수 없어요. 본대에 닿은 뒤에 지어요.';
    // 만든 것을 가방에서 꺼내 놓는다(nights가 없는 시험 월드는 재료로 바로).
    const made = !!this.nights;
    const short = made ? undefined : spec.cost.find((cost) => this.teamCount(cost.id, playerId) < cost.count);
    const stocked = made && this.kitCount(spec.id, playerId) > 0;
    const post = spec.id === 'outpost' ? this.outpostProblem(target) : null;
    if (post) return post;
    // 이미 만들어 둔 것은 잠겨도 놓을 수 있다.
    const locked = stocked ? null : this.lockedBy(spec.id, playerId);
    if (locked) return spec.id === 'rocket' ? '다섯 번째 ‘우주’ 시대가 돼야 지을 수 있어요.' : this.unlockHint(locked, '지을');
    if (spec.id === 'rocket' && this.rocketState) return '탈출 로켓은 하나만 지을 수 있어요.';
    if (spec.id === 'ammo' && (target.layer !== this.coreCoord.layer || this.ammoDepots().some((at) => this.ammoArea(at) === this.ammoArea(target)))) return '본진과 각 전초기지에 탄약고를 하나씩 둘 수 있어요.';
    if (short) return `재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`;
    if (spec.object === TileObjectType.AutoMiner && this.veinBeside(target) === undefined) return '채굴기는 일반 광맥 바로 옆에 지어요. 티타늄은 직접 캐야 해요.';
    if (spec.object === TileObjectType.Gatherer && !this.gatherSources(target).length) return `채집기는 나무나 바위 ${GATHER_REACH}칸 안에 지어요.`;
    if (spec.id !== 'outpost' && !this.isInBuildArea(target)) return '건설 범위 밖이에요. 연결기로 넓혀 주세요.';
    if (!this.canPlaceObjectAt(target, spec.object, playerId, spec.size)) {
      return spec.size && spec.size.w * spec.size.h > 1 ? `가로 ${spec.size.w}칸·세로 ${spec.size.h}칸의 빈 땅이 필요해요.` : '여기에는 지을 수 없어요.';
    }
    return made && !stocked ? `${spec.name}을(를) 먼저 만들어 주세요.` : null;
  }

  /** 만들어 가방에 둔 건물 수. */
  public kitCount(buildingId: string, playerId = this.localPlayerId): number {
    const spec = findBuilding(buildingId);
    return spec ? this.players.get(playerId)?.inventory.countOf(spec.item) ?? 0 : 0;
  }

  protected noteWorkshop(key: string): void {
    const n = this.nights;
    if (n && !n.workshops?.includes(key)) (n.workshops ??= []).push(key);
  }

  /** 지금 만들 수 없는 까닭. 만들 수 있으면 null. */
  public orderProblem(buildingId: string, playerId = this.localPlayerId): string | null {
    const spec = findBuilding(buildingId);
    const p = this.players.get(playerId);
    if (!this.nights || !spec || !p?.isAlive) return '만들 수 없어요.';
    const bench = spec.bench ?? 1;
    if (!DIRECT_BUILDINGS.has(buildingId) && this.benchTier(playerId) < bench) return `${BENCH_NAMES[bench]} 곁에서 만들 수 있어요.`;
    const locked = this.lockedBy(buildingId, playerId);
    if (locked) return this.unlockHint(locked, '만들');
    if (buildingId === 'rocket' && this.rocketState) return '탈출 로켓은 하나만 지을 수 있어요.';
    if ((this.nights.orders ?? []).filter((o) => !byHand(o)).length >= ORDER_CAP) return `예약은 ${ORDER_CAP}개까지예요.`;
    if ((spec.chips ?? 0) > this.chips) return `고대 칩 ${spec.chips}개가 필요해요. 원정 상자나 추락 화물에서 찾아요.`;
    const short = this.buildCost(spec, playerId).find((cost) => this.teamCount(cost.id, playerId) < cost.count);
    return short ? `재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요` : null;
  }

  /** 제작소에 예약한다. 재료는 지금 창고(모자라면 가방)에서 빠진다. 예약한 수를 돌려준다. */
  /** 그 사람이 이 건물을 만들 때 드는 재료. 건설 20이면 덜 든다. */
  public buildCost(spec: BuildingSpec, playerId = this.localPlayerId): BuildingSpec['cost'] {
    return this.canBuild(BUILD_FX.SAVE, playerId) ? thriftCost(spec.cost) : spec.cost;
  }

  /** 덜 들여 만든 건물의 수를 센다. 뺄 것이 없으면 false. */
  protected countCheap(id: string, by: 1 | -1): boolean {
    const all = (this.nights!.cheap ??= {}), left = (all[id] ?? 0) + by;
    if (left < 0) return false;
    if (left) all[id] = left; else delete all[id];
    return true;
  }

  public orderBuilding(buildingId: string, count = 1, playerId = this.localPlayerId): number {
    if (!Number.isInteger(count) || count < 1) return 0;
    let done = 0;
    for (; done < Math.min(count, ORDER_CAP); done++) {
      const problem = this.orderProblem(buildingId, playerId);
      if (problem) {
        if (!done) this.emitToast(problem, playerId);
        break;
      }
      const player = this.players.get(playerId)!, spec = findBuilding(buildingId)!;
      const cheap = this.canBuild(BUILD_FX.SAVE, playerId);
      const used = this.spend(player, this.buildCost(spec, playerId));
      if (cheap) this.countCheap(spec.id, 1);
      this.spendChips(spec.chips ?? 0);
      // 제작소는 손으로 바로 만든다.
      if (DIRECT_BUILDINGS.has(buildingId)) this.grantRewards(player, [{ id: spec.item, count: 1 }]);
      else (this.nights!.orders ??= []).push({ id: buildingId, owner: playerId, ...this.timed(BUILD_SECONDS[buildingId] ?? 10, 'build', playerId), used, ...(cheap ? { cheap: true as const } : {}) });
    }
    // 예전에 지은 작업대도 제작소로 센다.
    if (done) this.noteNearWorkshops(playerId);
    return done;
  }

  protected noteNearWorkshops(playerId: string): void {
    const p = this.players.get(playerId)!;
    const x = Math.floor(p.x), y = Math.floor(p.y);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const at = this.world.anchorOf({ x: x + dx, y: y + dy, layer: p.layer });
      if (this.world.getTile(at).object === TileObjectType.Workbench) this.noteWorkshop(tileKey(at));
    }
  }

  /** 내가 예약한 그 건물 가운데 마지막 하나를 물리고 재료를 창고에 돌려준다. */
  public cancelOrder(buildingId: string, playerId = this.localPlayerId): boolean {
    if (!this.dropOrder(buildingId, playerId)) return false;
    // 손질은 하나씩 나뉘어 있으므로 남은 것을 모두 물린다.
    if (buildingId.startsWith('prep:')) while (this.dropOrder(buildingId, playerId)) { /* 모두 */ }
    return true;
  }

  private dropOrder(buildingId: string, playerId: string): boolean {
    const orders = this.nights?.orders;
    const index = orders?.map((o) => o.id === buildingId && o.owner === playerId).lastIndexOf(true) ?? -1;
    const player = this.players.get(playerId);
    if (!orders || index < 0 || !player) return false;
    const spec = this.orderSpec(buildingId, orders[index]!);
    if (!spec) return false;
    const [order] = orders.splice(index, 1);
    if (order!.cheap) this.countCheap(buildingId, -1);
    // 쓴 재료를 레벨까지 그대로 돌려준다. 예전 저장의 예약에는 쓴 기록이 없다.
    const lots: readonly UsedLot[] = order!.used ?? spec.cost.map(({ id, count }) => [id, 1, count] as const);
    for (const [id, lv, count] of lots) {
      const left = isStockItem(id) ? count - this.addStock(id, count, lv) : count;
      if (left > 0) this.giveStack(player, withLevel(id, left, lv));
    }
    this.spendChips(-spec.chips);
    return true;
  }

  /** 예약의 내용. 건물이면 건물 목록에서, 아니면 골라 만들기·손질·제작법에서 읽는다. */
  public orderSpec(id: string, order?: Pick<WorkOrder, 'forge' | 'n' | 'pace'>): { item: ItemId; count: number; name: string; cost: readonly { id: ItemId; count: number }[]; chips: number; seconds: number } | null {
    const pace = order?.pace ?? 1;
    const arm = id.startsWith('arm:') ? findCrafted(id.slice(4)) : undefined;
    if (arm) return { item: order?.forge ? craftedItem(arm, order.forge.mats) : arm.item, count: arm.count ?? 1, name: arm.name, cost: order?.forge ? assembleCost(arm, order.forge.mats) : [], chips: arm.chips ?? 0, seconds: this.gearSeconds({ station: order?.forge ? stationOf(arm, order.forge.mats) : arm.station, seconds: arm.seconds }) * pace };
    const prep = id.startsWith('prep:') ? findProcess(id.slice(5)) : undefined;
    const n = order?.n ?? 1;
    if (prep) return { item: prep.to, count: n, name: prep.name, cost: [], chips: 0, seconds: prep.seconds * n * pace };
    const b = findBuilding(id);
    if (b) return { item: b.item, count: 1, name: b.name, cost: b.cost, chips: b.chips ?? 0, seconds: (BUILD_SECONDS[id] ?? 10) * pace };
    const r = this.crafting.getRecipe(id);
    return r ? { item: r.outputId, count: r.outputCount, name: r.displayName, cost: r.ingredients, chips: r.chips ?? 0, seconds: this.gearSeconds(r) * pace } : null;
  }

  /** 그 사람이 손으로 만드는 것들. 앞에서부터 하나씩 만든다. */
  public handOrders(playerId = this.localPlayerId): WorkOrder[] { return (this.nights?.orders ?? []).filter((o) => o.owner === playerId && byHand(o)); }

  /** 지금 손으로 만드는 중인 것. 만드는 동안에는 움직이거나 싸우지 못한다. */
  public making(playerId = this.localPlayerId): WorkOrder | null {
    return this.nights?.orders?.length && this.players.get(playerId)?.isAlive ? this.nights.orders.find((o) => o.owner === playerId && byHand(o)) ?? null : null;
  }

  /** 손으로 만들던 것을 모두 그만두고 재료를 돌려받는다. */
  public stopMaking(playerId = this.localPlayerId): boolean {
    let any = false;
    for (const o of this.handOrders(playerId)) any = this.dropOrder(o.id, playerId) || any;
    return any;
  }

  /** 손으로 만들기 시작한다. */
  protected startMaking(p: PlayerState, ...orders: WorkOrder[]): void {
    (this.nights!.orders ??= []).push(...orders);
    p.gather = null; p.riding = false; p.eatTimer = 0;
  }

  /** 장비를 만드는 데 걸리는 초. 밤이 없는 시험 월드에서는 0이고 바로 만든다. */
  public gearSeconds(recipe: { station?: CraftStation; seconds?: number }): number {
    return this.nights ? (recipe.seconds ?? (recipe.station && GEAR_SECONDS[recipe.station])) || HAND_SECONDS : 0;
  }

  /** 곁에서 그 단계의 일을 하는 가장 가까운 제작대. */
  protected nearestBench(p: PlayerState, station: CraftStation): string | undefined {
    const need = station === 'elite' ? 3 : station === 'advanced' ? 2 : 1;
    const x = Math.floor(p.x), y = Math.floor(p.y);
    let best: string | undefined, near = Infinity;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const at = this.world.anchorOf({ x: x + dx, y: y + dy, layer: p.layer });
      if (this.world.getTile(at).object !== TileObjectType.Workbench || this.benchTierAt(at) < need) continue;
      const far = Math.hypot(x + dx + 0.5 - p.x, y + dy + 0.5 - p.y);
      if (far < near) { near = far; best = tileKey(at); }
    }
    return best;
  }

  /** 곁의 제작대가 다룰 수 있는 가장 높은 재료 레벨. 제작대가 없으면 0. */
  public benchReach(playerId = this.localPlayerId, station: CraftStation = 'workshop'): number {
    const p = this.players.get(playerId), need = station === 'elite' ? 3 : station === 'advanced' ? 2 : 1;
    if (!p) return 0;
    let top = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const at = this.world.anchorOf({ x: Math.floor(p.x) + dx, y: Math.floor(p.y) + dy, layer: p.layer }), { object } = this.world.getTile(at);
      if (object === TileObjectType.Workbench && this.benchTierAt(at) >= need) top = Math.max(top, benchCap(buildingLevel(object, this.buildingMod(at))));
    }
    return top;
  }

  /** 제작소마다 지금 만드는 것과, 곁에서 거드는 사람. */
  public workJobs(): { order: WorkOrder; at: TileCoord; helpers: PlayerState[] }[] {
    const waiting = (this.nights?.orders ?? []).filter((o) => !byHand(o));
    if (!waiting.length) return [];
    const benches = this.nights?.workshops ?? [];
    const each = this.focusRank('industry') > 1 ? FOCUS_FX.BENCH_JOBS : 1;
    return benches.flatMap((key) => Array<string>(each).fill(key)).flatMap((key) => {
      const order = waiting.shift();
      if (!order) return [];
      const [x, y, layer] = key.split(',').map(Number) as [number, number, number];
      return [{ order, at: { x, y, layer },
        helpers: this.getConnectedPlayers().filter((p) => p.isAlive && p.layer === layer && Math.hypot(p.x - x - 0.5, p.y - y - 0.5) <= HELP.REACH) }];
    });
  }

  public get helpSpeed(): number { return HELP.SPEED; }

  protected tickWorkshops(dt: number): void {
    const n = this.nights;
    // 예전 저장의 '가진 것'은 가방 아이템으로 옮긴다.
    for (const [id, mine] of Object.entries(n?.kits ?? {})) {
      const owner = this.players.get(id);
      if (!owner) continue;
      this.grantRewards(owner, Object.entries(mine).flatMap(([building, count]) => count > 0 ? [{ id: findBuilding(building)!.item, count }] : []));
      delete n!.kits![id];
    }
    if (!n?.orders?.length) return;
    n.workshops = (n.workshops ?? []).filter((key) => {
      const [x, y, layer] = key.split(',').map(Number);
      return this.world.getTile({ x: x!, y: y!, layer: layer! }).object === TileObjectType.Workbench;
    });
    const done = new Set<WorkOrder>();
    // 누가 그 제작소 곁에서 거들면 빨리 끝난다.
    this.workJobs().forEach(({ order, helpers }) => {
      order.left -= dt * (helpers.length ? HELP.SPEED : 1);
      if (order.left <= 0) done.add(order);
    });
    // 캐릭터 물건은 만드는 사람이 그 자리에 붙어 하나씩 만든다.
    for (const p of this.players.values()) {
      if (!p.isAlive) { this.stopMaking(p.id); continue; }
      const mine = p.connected ? this.making(p.id) : null;
      if (mine && (mine.left -= dt) <= 0) done.add(mine);
    }
    if (!done.size) return;
    const finished = n.orders.filter((o) => done.has(o));
    n.orders = n.orders.filter((o) => !done.has(o));
    for (const o of finished) {
      const owner = this.players.get(o.owner), spec = this.orderSpec(o.id, o);
      if (!spec) continue;
      if (o.id.startsWith('prep:')) {
        // 손질한 재료는 팀 창고로, 먹을 것은 만든 사람의 가방으로 간다.
        const lv = o.lv ?? 1, left = isStockItem(spec.item) ? spec.count - this.addStock(spec.item, spec.count, lv) : spec.count;
        if (owner && left > 0) this.giveStack(owner, withLevel(spec.item, left, lv));
        if (owner && findProcess(o.id.slice(5))?.skill === 'cook') this.learnCook(owner);
        else if (owner) this.train(owner, 'process', STAT_XP.PROCESS * (o.n ?? 1));
        if (!n.orders.some((left) => left.id === o.id && left.owner === o.owner)) this.emitToast(`${getItemDefinition(spec.item).displayName} 손질을 마쳤어요.${isStockItem(spec.item) ? ' (팀 창고)' : ''}`, o.owner);
        continue;
      }
      if (owner) this.giveStack(owner, { id: spec.item, count: spec.count, ...(o.forge ? { forge: this.masterwork(owner, o.forge) } : {}) });
      if (owner && byHand(o)) this.learnMade(owner, o);
      // 같은 것을 여러 개 예약했으면 마지막 것이 끝날 때 한 번만 알린다.
      if (!n.orders.some((left) => left.id === o.id && left.owner === o.owner)) {
        this.emitToast(byHand(o) ? `${spec.name} 완성!${o.forge && getItemDefinition(spec.item).category !== ItemCategory.Food ? ` ${forgeText(o.forge)}` : ''}` : `${spec.name} 제작이 끝나 가방에 들어왔어요. 들고 땅을 눌러 놓으세요.`, o.owner);
      }
    }
  }

  /** 지은 사람의 건설 스탯을 건물에 남긴다: 튼튼함(15), 손본 함정(10)·포탑(25). */
  protected finishBuilding(p: PlayerState, target: TileCoord): void {
    const sturdy = this.sturdyScale(p.id), tuned = this.canTune(target, p.id);
    if (sturdy === 1 && !tuned) return;
    const tile = this.world.getTile(target), maxHp = Math.round(tile.objectMaxHp * sturdy);
    this.world.setTile(target, { ...tile, objectHp: maxHp, objectMaxHp: maxHp, ...(tuned ? { tuned: true as const } : {}) });
    // 로켓은 체력을 따로 들고 있다.
    if (tile.object === TileObjectType.RocketPad && this.rocketState) Object.assign(this.rocketState, { hp: maxHp, maxHp });
  }

  /** 그 사람이 지은 건물의 체력 배수. */
  protected sturdyScale(playerId: string): number {
    return this.nights ? (this.canBuild(BUILD_FX.STRONG, playerId) ? BUILD_FX.STURDY : 1) * (1 + this.perk('build', 0, playerId)) : 1;
  }

  protected armorTile(coord: TileCoord): void {
    const tile = this.world.getTile(coord);
    tile.objectMaxHp *= ARMORED_HP;
    tile.objectHp = tile.objectMaxHp;
    this.world.setTile(coord, tile);
  }

  /** 적이 연결기를 끊었다. 전력망에서 빠지기 전에 불러야 한다. */
  protected reportCut(relay: TileCoord): void {
    const stopped = this.dependentsOf(relay).length;
    if (!stopped) return;
    const side = directionLabel(Math.atan2(relay.y - this.coreCoord!.y, relay.x - this.coreCoord!.x));
    this.emitToast(`${side} 연결기가 끊겼어요! 건물 ${stopped}개가 멈췄어요.`);
  }

  public buildingMod(coord: TileCoord): BuildingMod | undefined {
    return this.nights?.mods?.[tileKey(coord)];
  }

  protected setBuildingMod(coord: TileCoord, mod: BuildingMod): void {
    if (this.nights) (this.nights.mods ??= {})[tileKey(coord)] = mod;
  }

  /** 곁의 건물을 한 단계 올린다. 벽은 다음 벽으로 바뀐다. */
  public upgradeBuilding(x: number, y: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!this.coreState || !p?.isAlive || !Number.isInteger(x) || !Number.isInteger(y)) return false;
    const target = this.world.anchorOf({ x, y, layer: p.layer });
    if (this.distanceTo(target, playerId) > 6) return false;
    const tile = this.world.getTile(target);
    const mod = this.buildingMod(target) ?? {};
    const cost = upgradeCost(tile.object, mod);
    if (!cost) return false;
    const wall = WALL_UPGRADES[tile.object];
    const level = buildingLevel(tile.object, mod);
    const need = wall === undefined ? null : buildingFor(wall)!.need && this.lockedBy(buildingFor(wall)!.id, playerId);
    if (need) { this.emitToast(this.unlockHint(need, '바꿀'), playerId); return false; }
    if (wall === undefined && level >= MAX_LEVEL[this.coreState.level]) {
      this.emitToast('코어 등급을 올리면 더 올릴 수 있어요.', playerId);
      return false;
    }
    const short = cost.find((c) => this.teamCount(c.id, playerId) < c.count);
    if (short) {
      this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId);
      return false;
    }
    this.spend(p, cost);
    if (wall !== undefined) {
      // 전에 튼튼하게 지은 벽은 바꿔도 튼튼하다.
      const next = createTileWithObject(tile.ground, tile.biome, wall);
      const most = BUILD_FX.STURDY * (1 + ENH.build[0].each * ENH_STEPS), before = Math.min(most, tile.objectMaxHp / getObjectDefinition(tile.object).maxHp);
      const scale = Math.max(this.sturdyScale(playerId), before);
      this.world.setTile(target, { ...next, objectHp: Math.round(next.objectHp * scale), objectMaxHp: Math.round(next.objectMaxHp * scale) });
    }
    else this.setBuildingMod(target, { ...mod, level: level + 1 });
    return true;
  }

  /** 포탑의 특화를 고른다(건설 55). 값을 다시 내면 다른 것으로 바꾼다. */
  public trySpecialize(x: number, y: number, special: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p?.isAlive || !isSpecial(special) || !Number.isInteger(x) || !Number.isInteger(y) || !this.canBuild(BUILD_FX.SPECIAL, playerId)) return false;
    const target = this.world.anchorOf({ x, y, layer: p.layer }), mod = this.buildingMod(target) ?? {};
    if (this.world.getTile(target).object !== TileObjectType.Turret || this.distanceTo(target, playerId) > 6 || mod.special === special) return false;
    const short = this.shortOf(SPECIAL_COST, playerId);
    if (short) { this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId); return false; }
    this.spend(p, SPECIAL_COST);
    this.setBuildingMod(target, { ...mod, special });
    this.emitToast(`포탑 특화: ${TURRET_SPECIALS[special].name}. ${TURRET_SPECIALS[special].desc}`, playerId);
    return true;
  }

  public depositAmmo(x: number, y: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p?.isAlive || !Number.isInteger(x) || !Number.isInteger(y)) return false;
    if (Math.hypot(x + .5 - p.x, y + .5 - p.y) > 7) return false;
    const at = this.world.anchorOf({ x, y, layer: p.layer });
    const mod = this.buildingMod(at);
    if (this.world.getTile(at).object !== TileObjectType.Assembler || mod?.kind !== 'magazine' || this.distanceTo(at, playerId) > 5) return false;
    const rounds = { ...mod.rounds };
    let room = AMMO.CAP - roundCount(mod);
    const before = room;
    for (const kind of ROUND_KINDS) {
      const id = ROUND_ITEMS[kind], count = Math.min(room, p.inventory.countOf(id));
      if (count <= 0) continue;
      p.inventory.removeItem(id, count);
      rounds[kind] = (rounds[kind] ?? 0) + count;
      room -= count;
    }
    if (room !== before) {
      this.setBuildingMod(at, { ...mod, rounds });
      this.guideFlags.add('ammo:loaded');
    }
    this.emitToast(room !== before ? `탄약 ${before - room}발을 넣었어요.` : room ? '가방에 포탑 탄약이 없어요.' : '탄약고가 가득 찼어요.', playerId);
    return room !== before;
  }

  public tryBuild(buildingId: string, x: number, y: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p || !p.isAlive || this.making(p.id) || !Number.isInteger(x) || !Number.isInteger(y)) return false;
    const target = { x, y, layer: p.layer };
    const problem = this.buildProblem(buildingId, target, playerId);
    if (problem) {
      this.emitToast(problem, playerId);
      return false;
    }
    const spec = findBuilding(buildingId)!;
    const built = this.tryPlaceItemFor(p, target, spec.object, () => {
      if (!this.nights) this.spend(p, spec.cost);
      else if (p.inventory.getSlot(p.selectedHotbarSlot).id === spec.item) p.inventory.removeAt(p.selectedHotbarSlot, 1);
      else p.inventory.removeItem(spec.item, 1);
    }, spec.size);
    if (built) {
      this.trainBuild(p, spec);
      this.guideFlags.add(`build:${spec.id}`);
      if (spec.kind) this.setBuildingMod(target, { kind: spec.kind });
      if (spec.kind === 'magazine' && this.ammoArea(target) === 'core' && this.nights?.ammoReserve) {
        const basic = Math.min(AMMO.CAP, this.nights.ammoReserve);
        this.setBuildingMod(target, { kind: 'magazine', rounds: { basic } });
        this.guideFlags.add('ammo:loaded');
        this.nights.ammoReserve -= basic;
      }
      if (spec.kind === 'armored') this.armorTile(target);
      this.finishBuilding(p, target);
      if (spec.id === 'outpost') this.foundOutpost(target);
      if (spec.object === TileObjectType.Workbench) this.noteWorkshop(tileKey(target));
    }
    return built;
  }
}
