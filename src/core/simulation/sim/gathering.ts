import { ABILITY_FX } from '../abilities';
import { buildingFor, isStockItem, DRAG_BUILDINGS, buildingForItem, ROUND_KINDS, ROUND_ITEMS } from '../build';
import { HEART, LAKE, DEEP } from '../underground';
import { VEIN_ORES } from '../industry';
import { isRich, RICH } from '../riches';
import { CROPS, PIE_MINING_MULT, SATIETY, satietyMultiplier, MEAL_FX, isPlot } from '../farming';
import { foodFor, toolFor, toolLevel, weaponFor } from '../../combat/forge';
import { sameKind, SURFACE_TOP, TOP_LEVEL, ringLevel, withLevel } from '../../items/materialLevel';
import { craftedByItem } from '../../combat/crafted';
import { FIST } from '../../combat/weaponCatalog';
import { BALANCE } from '../../config/balance';
import { Inventory } from '../../items/inventory';
import {
  ItemCategory,
  ItemId,
  ToolKind,
  ToolTier,
  getItemDefinition,
  getTierDisplayName,
  isStackEmpty,
  type ItemStack,
} from '../../items/itemTypes';
import { offsetTile, tileEquals, tileKey, type TileCoord } from '../../world/coords';
import { GroundType, TileObjectType } from '../../world/types';
import { BOSS } from '../bosses';
import { GATHER_FX, thriftCost, STAT_XP, GUARD_FX } from '../skills';
import { unlockName, unlockText } from '../skillBook';
import type { CatId } from '../skillCats';
import {
  bodyTools,
  emptied,
  tileTools,
  toolLabel,
  toolOf,
  FINE_OF,
  GATHER,
  carcassName,
  carcassYields,
  findsOf,
  isGatherable,
  leftOf,
  perkYields,
  sureOf,
  unitChance,
  unitCount,
  unitSeconds,
  toolHaste,
  type Carcass,
  type GatherState,
  type GotCount,
  type Yield,
  plannedOf,
  type GatherPick,
} from '../gathering';
import { DIGGABLE, NATURAL_ROCK, glitterLoot, hiddenIn, roomCenters, roomLoot } from '../mountain';
import { createTileWithObject, getObjectDefinition } from '../../world/worldGenerator';
import type { EnemyEntity } from '../entities';
import { PlayerState, type PlayerInputState } from '../playerState';
import { CARD_FX } from '../dawnCards';
import { GLOVES_COOLDOWN_MULT } from '../relics';
import { TOOL_GEAR_FX, isToolGear } from '../tools';
import { CHEST_INVENTORY_SLOTS, isPlayerBuiltStructure, ORES, razeKey, layerTop, TOOL_SPENT, digPower } from './shared';
import { SimCore } from './core';

/** 처음 만드는 도구. 하나를 캐는 시간은 이 도구를 기준으로 삼는다. */
const STARTER_TOOLS: Partial<Record<ToolKind, ItemId>> = { [ToolKind.Axe]: ItemId.StoneAxe, [ToolKind.Pickaxe]: ItemId.StonePickaxe, [ToolKind.Shovel]: ItemId.StoneShovel };

/** 채집 덤의 레벨이 어느 분류의 해금인지. */
const PERK_CAT: Partial<Record<number, CatId>> = { [GATHER_FX.HIDE_AT]: 'butcher', [GATHER_FX.ORE_AT]: 'gather', [GATHER_FX.CLAW_AT]: 'butcher', [GATHER_FX.RARE_AT]: 'butcher', [GATHER_FX.BOSS_AT]: 'butcher', [GATHER_FX.DOUBLE_AT]: 'gather', [GATHER_FX.BIG_AT]: 'butcher' };

/** 채집과 철거, 재료 레벨. */
export abstract class SimGathering extends SimCore {
  protected handlePrimaryActionFor(p: PlayerState, input: PlayerInputState): void {
    const held = p.inventory.getSlot(p.selectedHotbarSlot);
    const heldDef = getItemDefinition(held.id);

    if (!isStackEmpty(held) && heldDef.category === ItemCategory.Weapon) {
      const weapon = weaponFor(held), need = this.useNeed(held, p.id);
      if (need) {
        // 아직 못 쓰는 무기를 들면 주먹으로 싸운다.
        if (input.primaryPressed) this.emitToast(`${craftedByItem(held.id)!.name}은(는) 스킬 창에서 ${unlockText(...need)}을(를) 배워야 쓸 수 있어요.`, p.id);
        this.useWeaponFor(p, FIST);
      } else if (weapon) {
        this.useWeaponFor(p, weapon);
      }
      return;
    }

    if (!isStackEmpty(held) && isToolGear(held.id)) {
      if (input.primaryPressed) this.wearTool(p);
      return;
    }

    if (!isStackEmpty(held) && heldDef.category === ItemCategory.Food) {
      if (input.primaryPressed && p.eatTimer <= 0) {
        if (p.hp >= p.maxHp && !foodFor(held)?.buff) this.emitToast('체력이 가득해요. 다치면 먹어요.', p.id);
        else { p.eatItem = held.id; p.eatTimer = held.id === ItemId.FieldMeal ? MEAL_FX.FIELD_EAT : SATIETY.EAT_SECONDS; }
      }
      return;
    }

    // 무기가 없어도 앞에 적이나 둥지가 닿으면 주먹이 먼저 나간다. 놓을 물건을 들었을 때는 놓는다.
    if ((isStackEmpty(held) || heldDef.category !== ItemCategory.Placeable) && !p.primaryLocked && this.fistReaches(p)) {
      this.useWeaponFor(p, FIST);
      return;
    }

    const target = this.getAimedTile(input.aimWorldX, input.aimWorldY, p.id);
    if (!this.isWithinReach(target, p.id)) {
      return;
    }

    if (
      !isStackEmpty(held) &&
      heldDef.category === ItemCategory.Placeable &&
      heldDef.placesObject !== TileObjectType.None
    ) {
      const building = this.nights ? buildingForItem(held.id) : undefined;
      if (building) {
        // 벽·연결기·횃불은 누른 채 끌면 지나간 칸에 이어 놓는다. 못 놓는 칸은 조용히 건너뛴다.
        const dragging = input.primaryHeld && DRAG_BUILDINGS.has(building.id) && !this.buildProblem(building.id, target, p.id);
        if ((input.primaryPressed || dragging) && this.tryBuild(building.id, target.x, target.y, p.id)) p.primaryLocked = true;
      } else if (input.primaryPressed && this.tryPlaceItemFor(p, target, heldDef.placesObject)) {
        p.primaryLocked = true;
      }
      return;
    }

    if (p.primaryLocked || p.swingCooldownTimer > 0) {
      return;
    }

    let tier = ToolTier.Hand;
    let power = 10;
    let toolKind = ToolKind.None;
    let repairPower = 0;
    let pace = 1;

    if (!isStackEmpty(held) && heldDef.category === ItemCategory.Tool) {
      const tool = toolFor(held);
      tier = tool.tier;
      power = tool.power;
      toolKind = tool.kind;
      repairPower = tool.repair;
      pace = tool.pace;
    }

    if (toolKind === ToolKind.Wrench) {
      if (this.tryRepairStructure(target, (repairPower || 25) * this.repairScale(p.id), p.id)) {
        p.swingCooldownTimer = p.swingInterval * pace;
        return;
      }
    }

    if (toolKind === ToolKind.Shovel) {
      const tile = this.world.getTile(target);
      if (tile.object === TileObjectType.None) {
        if (tile.ground === GroundType.Grass) {
          tile.ground = GroundType.Dirt;
          this.world.setTile(target, tile);
          p.swingCooldownTimer = p.swingInterval * pace;
          return;
        }
        if (tile.ground === GroundType.Dirt) {
          tile.ground = GroundType.Grass;
          this.world.setTile(target, tile);
          p.swingCooldownTimer = p.swingInterval * pace;
          return;
        }
      }
    }

    // 자연의 것은 채집 창에서만 캔다. 좌클릭은 지은 것을 철거한다.
    if (target.layer > 0 || isGatherable(this.world.getTile(target).object)) return;
    this.tryMineTileFor(p, target, tier, power, toolKind);
    p.swingCooldownTimer = p.swingInterval * pace;
  }

  protected leaveCarcass(enemy: EnemyEntity): void {
    if (this.carcasses.length >= GATHER.CARCASS_MAX) this.carcasses.splice(Math.max(0, this.carcasses.findIndex((c) => !c.boss)), 1);
    this.carcasses.push({ id: this.nextEntityId++, kind: enemy.kind, ...(enemy.leader ? { leader: true } : {}), ...(enemy.boss ? { boss: enemy.boss } : {}), ...(enemy.how ? { how: enemy.how } : {}), ...(enemy.rare ? { rare: true } : {}), lv: Math.min(layerTop(enemy.layer), (enemy.lv ?? Math.max(this.levelAt(enemy.x, enemy.y, enemy.layer), enemy.wild ? 1 : this.dangerLevel)) + (enemy.boss ? 2 : enemy.leader || enemy.rare ? 1 : 0)), x: enemy.x, y: enemy.y, layer: enemy.layer, left: enemy.boss ? BOSS.CARCASS_LIFE : GATHER.CARCASS_LIFE });
  }

  /** 겨눈 곳이나 발밑의 사체. 화면의 안내와 채집이 같이 쓴다. */
  public carcassNear(p: PlayerState, aimX: number, aimY: number): Carcass | null {
    const near = this.carcasses.filter((c) => c.layer === p.layer && Math.hypot(c.x - p.x, c.y - p.y) <= GATHER.REACH);
    const gap = (c: Carcass): number => Math.min(Math.hypot(c.x - aimX, c.y - aimY), Math.hypot(c.x - p.x, c.y - p.y) + 0.2);
    return near.filter((c) => gap(c) <= 1.4).sort((a, b) => gap(a) - gap(b))[0] ?? null;
  }

  protected beginGather(p: PlayerState, carcass: number | null, tile: TileCoord | null, object: TileObjectType, seconds: number): void {
    this.closeModals(p.id);
    p.gather = { carcass, tile, object, pick: null, queue: [], got: this.gotOf(carcass, tile, object), base: seconds, left: seconds, total: seconds, x: p.x, y: p.y, hp: p.hp };
  }

  /** 이미 챙긴 수. */
  protected gotOf(carcass: number | null, tile: TileCoord | null, object: TileObjectType): GotCount {
    if (!tile) return { ...this.carcasses.find((c) => c.id === carcass)?.got };
    const known = this.gatherGot.get(tileKey(tile));
    return known?.object === object ? { ...known.got } : {};
  }

  /** 채집 창에서 누른 칸의 재료를 예약한다. 누를 때마다 하나씩 쌓이고, 쉬고 있었으면 바로 캐기 시작한다. */
  public pickGather(id: ItemId, playerId = this.localPlayerId, how: GatherPick = 'one'): boolean {
    this.guideFlags.add('gathered');
    const p = this.getPlayer(playerId), g = p?.gather;
    if (!p || !g || this.making(playerId)) return false;
    if (how === 'drop') {
      const at = g.queue.lastIndexOf(id);
      if (at >= 0) g.queue = g.queue.filter((_, i) => i !== at);
      else if (g.pick === id) this.nextQueued(p);
      else return false;
      return true;
    }
    const y = sureOf(this.gatherInfo(g, playerId)?.items ?? []).find((o) => o.id === id), planned = plannedOf(g, id);
    if (!y) return false;
    // 마르지 않는 광맥은 있는 만큼보다 더 예약할 수 있다.
    const room = Math.min(GATHER.QUEUE_MAX - g.queue.length - Number(g.pick !== null), g.tile && this.isEndless(g.object) ? Infinity : leftOf(y, g.got) - planned);
    if (room <= 0) return false;
    const lock = this.gatherLock(y, playerId);
    if (lock?.endsWith('칸')) { this.emitToast(`${getItemDefinition(id).displayName}: 스킬 창에서 ${lock.slice(0, -2)}을(를) 배워야 캘 수 있어요.`, playerId); return false; }
    if (lock) { this.emitToast(`${getItemDefinition(id).displayName}: ${lock}${/[삽칼]$/.test(lock) ? '이' : '가'} 있어야 캘 수 있어요. C의 ‘골라 만들기’에서 만들어요.`, playerId); return false; }
    g.queue = [...g.queue, ...Array<ItemId>(how === 'one' ? 1 : Math.min(room, y.count)).fill(id)];
    if (g.pick === null) this.nextQueued(p);
    return true;
  }

  /** 예약한 것 가운데 다음 것을 캐기 시작한다. 그사이 팀원이 챙겼거나 도구가 없어진 것은 건너뛴다. */
  protected nextQueued(p: PlayerState): void {
    const g = p.gather;
    if (!g) return;
    const items = sureOf(this.gatherInfo(g, p.id)?.items ?? []);
    const at = g.queue.findIndex((id) => items.some((y) => y.id === id && leftOf(y, g.got) > 0 && !this.gatherLock(y, p.id)));
    g.pick = at < 0 ? null : g.queue[at]!;
    g.queue = at < 0 ? [] : g.queue.slice(at + 1);
    g.left = g.total = unitSeconds(g.base);
  }

  /** 창이 열린 채 물건을 다시 누르면 남은 것을 모두 예약한다. */
  protected pickRest(p: PlayerState): void {
    const g = p.gather;
    if (!g) return;
    const left = sureOf(this.gatherInfo(g, p.id)?.items ?? []).filter((y) => leftOf(y, g.got) > 0);
    const open = left.filter((y) => !this.gatherLock(y, p.id));
    // 잠긴 것만 남았으면 무엇이 필요한지 알린다.
    if (!open.length) { if (left[0]) this.pickGather(left[0].id, p.id); return; }
    // 마르지 않는 광맥은 맨 앞의 것만 한 차례씩. 부스러기는 나머지를 다 캐면 함께 사라지므로, 물건이 남을 때만 줍는다.
    const vein = !!g.tile && this.isEndless(g.object), stays = left.some((y) => !y.scrap && this.gatherLock(y, p.id)) || open.every((y) => y.scrap);
    for (const y of vein ? open.slice(0, 1) : open.filter((o) => stays || !o.scrap)) this.pickGather(y.id, p.id, 'all');
  }

  protected startCarcassGather(p: PlayerState, aimX: number, aimY: number): boolean {
    const body = this.carcassNear(p, aimX, aimY);
    if (!body) return false;
    if (p.gather?.carcass === body.id) this.pickRest(p);
    else {
      const slot = this.toolSlotFor(p, { tool: ToolKind.Knife }), knife = slot < 0 ? null : toolFor(p.inventory.getSlot(slot));
      const haste = knife ? toolHaste(getItemDefinition(ItemId.StoneKnife).miningPower, knife.power, knife.pace) : 1;
      this.beginGather(p, body.id, null, TileObjectType.None, GATHER.UNIT_SECONDS * haste * this.gatherPace(p) * (1 - this.perk('butcher', 0, p.id)));
    }
    return true;
  }

  protected startTileGather(p: PlayerState, target: TileCoord): boolean {
    const tile = this.world.getTile(target);
    const object = tile.object;
    if (!isGatherable(object) || !this.isWithinReach(target, p.id)) return false;
    const current = p.gather?.tile;
    if (current && current.x === target.x && current.y === target.y && current.layer === target.layer) { this.pickRest(p); return true; }
    const slot = this.toolSlotFor(p, { tool: toolOf(object), tier: getObjectDefinition(object).requiredToolTier }), tool = slot < 0 ? null : toolFor(p.inventory.getSlot(slot));
    const starter = tool && STARTER_TOOLS[tool.kind];
    const haste = (tool && starter ? toolHaste(getItemDefinition(starter).miningPower, tool.power, tool.pace) : 1) / (p.foodBuff === 'pie' ? PIE_MINING_MULT : 1);
    this.beginGather(p, null, { ...target }, object, GATHER.UNIT_SECONDS * haste * this.gatherPace(p) * (1 - this.perk('gather', 0, p.id)) * (p.inventory.countOf(ItemId.SwiftGloves) > 0 ? GLOVES_COOLDOWN_MULT : 1));
    return true;
  }

  /** 채집하는 것의 재료 레벨. */
  public gatherLevel(g: GatherState): number {
    if (g.tile) return this.levelAt(g.tile.x, g.tile.y, g.tile.layer);
    return this.carcasses.find((c) => c.id === g.carcass)?.lv ?? 1;
  }

  /** 밤이 깊어질수록 습격해 온 적의 재료 레벨이 오른다. */
  public get dangerLevel(): number { return Math.min(SURFACE_TOP, 1 + Math.floor(((this.nights?.night ?? 1) - 1) / 5)); }

  /** 채집 창에 보여 줄 이름과 얻는 것. */
  protected gatherPerk(playerId: string): (at: number) => boolean { return (at) => !!this.nights && this.hasUnlock(PERK_CAT[at] ?? 'gather', at, playerId); }

  public gatherInfo(gather: GatherState, playerId = this.localPlayerId): { title: string; items: Yield[] } | null {
    if (gather.carcass !== null) {
      const body = this.carcasses.find((c) => c.id === gather.carcass);
      return body ? { title: carcassName(body), items: bodyTools(perkYields(carcassYields(body.kind, body.leader, body.boss, body.how, body.rare), this.gatherPerk(playerId), body)) } : null;
    }
    return { title: getObjectDefinition(gather.object).displayName, items: this.tileYields(gather.object, playerId) };
  }

  /** 땅의 것 하나에서 나오는 것. 때려서 캐도 같다. */
  public tileYields(object: TileObjectType, playerId: string): Yield[] {
    const def = getObjectDefinition(object), amount = this.world.generator.dropsOf(object);
    const items: Yield[] = [];
    if (def.primaryDrop !== ItemId.None) items.push({ id: def.primaryDrop, count: amount.primary });
    if (def.secondaryDrop !== ItemId.None) items.push({ id: def.secondaryDrop, count: amount.secondary });
    const fine = FINE_OF[def.primaryDrop];
    if (fine !== undefined) items.push({ id: fine, count: 1, chance: GATHER.FINE_CHANCE + this.perk('gather', 1, playerId) });
    return perkYields(tileTools(object, def.requiredToolTier, items), this.gatherPerk(playerId));
  }

  protected tickGather(p: PlayerState, dt: number): void {
    const g = p.gather;
    if (!g) return;
    const body = g.carcass === null ? null : this.carcasses.find((c) => c.id === g.carcass);
    const gone = g.tile ? this.world.getTile(g.tile).object !== g.object : !body;
    if (p.hp < g.hp && this.hasUnlock('defense', GUARD_FX.BRACE_AT, p.id)) g.hp = p.hp;
    if (gone || p.hp < g.hp || Math.hypot(p.x - g.x, p.y - g.y) > GATHER.MOVE_CANCEL) { p.gather = null; return; }
    g.got = this.gotOf(g.carcass, g.tile, g.object);
    const items = this.gatherInfo(g, p.id)!.items, picked = items.find((y) => y.id === g.pick);
    // 팀원이 먼저 챙겼으면 다음 예약으로 넘어간다.
    if (!picked || leftOf(picked, g.got) <= 0 || this.gatherLock(picked, p.id)) { if (g.pick !== null) this.nextQueued(p); return; }
    g.left -= dt;
    if (g.left > 0) return;
    g.left = g.total = unitSeconds(g.base);
    if (body) this.takeFromBody(p, body, picked, items);
    else {
      const at = g.tile!, slot = this.toolSlotFor(p, picked);
      this.takeFromTile(p, at, g.object, picked, items, slot);
      // 공명 곡괭이는 붙어 있는 같은 것에서도 하나씩 캔다.
      if (slot >= 0 && p.inventory.getSlot(slot).id === ItemId.ResonantPickaxe) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = offsetTile(at, dx, dy), got = this.gotOf(null, next, g.object);
        const y = this.world.getTile(next).object === g.object ? [picked, ...sureOf(items)].find((o) => leftOf(o, got) > 0 && !this.gatherLock(o, p.id)) : undefined;
        if (y) this.takeFromTile(p, next, g.object, y, items, slot);
      }
    }
    if (!p.gather) return;
    g.got = this.gotOf(g.carcass, g.tile, g.object);
    // 마르지 않는 광맥은 다 캐면 처음부터 다시 센다.
    if (leftOf(picked, g.got) <= 0 && g.tile && this.isEndless(g.object)) { this.gatherGot.delete(tileKey(g.tile)); g.got = {}; }
    this.nextQueued(p);
  }

  protected isEndless(object: TileObjectType): boolean { return VEIN_ORES[object] !== undefined && !DIGGABLE.has(object); }

  protected takeFromBody(p: PlayerState, body: Carcass, picked: Yield, items: readonly Yield[]): void {
    const slot = this.toolSlotFor(p, picked), lv = this.gatheredLevel(p, picked, body.lv ?? 1), got = (body.got ??= {});
    got[picked.id] = (got[picked.id] ?? 0) + 1;
    this.addStock(picked.id, 1, lv);
    // 도축 ‘하나 더’.
    const extra = this.perk('butcher', 1, p.id);
    if (extra > 0 && this.nestRand(++this.gatherRolls + 3331, this.day) < extra) this.addStock(picked.id, 1, lv);
    this.emitToast(`채집 · ${getItemDefinition(picked.id).displayName} ${got[picked.id]}/${picked.count} (팀 창고)`, p.id);
    this.rollFinds(p, items, got, 1, body.lv ?? 1);
    this.train(p, 'butcher', (STAT_XP.GATHER * items.length) / unitCount(items));
    if (sureOf(items).some((y) => leftOf(y, got) > 0)) return;
    if (slot >= 0) this.wearDown(p, slot, p.inventory.getSlot(slot), TOOL_SPENT);
    this.carcasses.splice(this.carcasses.indexOf(body), 1);
    for (const o of this.players.values()) if (o.gather?.carcass === body.id) o.gather = null;
  }

  /** 땅의 것에서 재료를 하나 챙긴다. 남은 것이 없으면 없애고, 마르지 않는 광맥은 처음부터 다시 센다. */
  protected takeFromTile(p: PlayerState, at: TileCoord, object: TileObjectType, picked: Yield, items: readonly Yield[], slot: number): void {
    const got = this.gotOf(null, at, object), from = got[picked.id] ?? 0, mine = !!p.gather?.tile && tileEquals(p.gather.tile, at);
    got[picked.id] = from + 1;
    this.gatherGot.set(tileKey(at), { object, got });
    const lv = this.gatheredLevel(p, picked, this.levelAt(at.x, at.y, at.layer));
    const count = this.giveDrop(p, at, picked.id, from, from + 1, picked.count, picked.id === getObjectDefinition(object).primaryDrop, slot, false, lv);
    if (picked.scrap) this.train(p, 'gather', (STAT_XP.GATHER * GATHER.SCRAP_XP) / picked.count);
    else this.rollFinds(p, items, got, 1, this.levelAt(at.x, at.y, at.layer));
    this.guideFlags.add('gather');
    const endless = this.isEndless(object);
    if (endless && from + 1 >= picked.count) {
      this.threat.addActivity(0.15);
      this.addSignalNoise(at, 1.3);
      if (!mine) this.gatherGot.delete(tileKey(at));
    }
    // 예약해 둔 부스러기가 있으면 그것까지 줍고 나서 없앤다.
    const more = mine && items.some((y) => y.scrap && leftOf(y, got) > 0 && p.gather!.queue.includes(y.id));
    const last = !endless && !more && emptied(items, got);
    for (const listener of this.tileBrokenListeners) listener({ coord: at, objectType: object, partial: true, drops: count > 0 ? [{ id: picked.id, count, ...(isStockItem(picked.id) ? { lv } : {}) }] : [] });
    if (!last) return;
    if (mine) p.gather = null;
    this.destroyTileObject(at, p);
  }

  /** 가방에서 그것을 캐기에 가장 좋은 도구의 칸. 맞는 도구가 없으면 -1. 손에 들지 않아도 알아서 꺼내 쓴다. */
  public toolSlotFor(p: PlayerState, y: Pick<Yield, 'tool' | 'tier'>): number {
    let best = -1, top = -1;
    if (!y.tool) return best;
    p.inventory.getSlotsSnapshot().forEach((stack, i) => {
      if (isStackEmpty(stack) || getItemDefinition(stack.id).category !== ItemCategory.Tool) return;
      const tool = toolFor(stack), force = toolLevel(stack) * 1000 + tool.power / tool.pace;
      if (tool.kind !== y.tool || tool.tier < (y.tier ?? ToolTier.Hand) || force <= top) return;
      best = i; top = force;
    });
    return best;
  }

  /** 지금 캘 수 없으면 필요한 도구의 이름. 캘 수 있으면 null. */
  public gatherLock(y: Yield, playerId = this.localPlayerId): string | null {
    const p = this.players.get(playerId);
    if (p && y.id === ItemId.BlackIron && this.nights && !this.hasUnlock('gather', GATHER_FX.BLACK_AT, p.id)) return `채집 ‘${unlockName('gather', GATHER_FX.BLACK_AT)}’ 칸`;
    if (p && y.id === ItemId.FrostIron && this.nights && !this.hasUnlock('gather', GATHER_FX.FROST_AT, p.id)) return `채집 ‘${unlockName('gather', GATHER_FX.FROST_AT)}’ 칸`;
    if (p && y.id === ItemId.HeartStone && this.nights && !this.hasUnlock('gather', GATHER_FX.HEART_AT, p.id)) return `채집 ‘${unlockName('gather', GATHER_FX.HEART_AT)}’ 칸`;
    return !p || !y.tool || y.bare || this.toolSlotFor(p, y) >= 0 ? null : toolLabel(y);
  }

  /** 지금 가진 도구나 맨손으로 거기서 하나라도 캘 수 있는지. */
  public canGather(object: TileObjectType, playerId = this.localPlayerId): boolean {
    return sureOf(this.tileYields(object, playerId)).some((y) => !this.gatherLock(y, playerId));
  }

  /** 실제로 들어오는 레벨. 도구보다 한 단계 높은 재료까지 제 레벨로 나오고, 맨손은 늘 레벨 1이다. */
  public gatheredLevel(p: PlayerState, y: Yield, raw: number): number {
    if (!y.tool) return raw;
    const slot = this.toolSlotFor(p, y);
    return slot < 0 ? 1 : Math.min(raw, toolLevel(p.inventory.getSlot(slot)) + 1);
  }

  /** 하나를 캘 때마다 좋은 재료가 나오는지 본다. 나온 것은 got에 적어 한 번만 나온다. */
  protected rollFinds(p: PlayerState, items: readonly Yield[], got: GotCount, units: number, lv: number): void {
    const all = unitCount(items);
    for (const y of findsOf(items)) {
      if (p.layer > 0 || got[y.id] || this.gatherLock(y, p.id)) continue;
      const lucky = Math.min(1, y.chance! * (1 + ABILITY_FX.LUCK_FIND * this.ability('luck', p.id)));
      if (this.nestRand(++this.gatherRolls + 977, this.day) >= 1 - (1 - unitChance(lucky, all)) ** units) continue;
      got[y.id] = y.count;
      this.addStock(y.id, y.count, this.gatheredLevel(p, y, lv));
      this.emitToast(`✨ ${getItemDefinition(y.id).displayName}을(를) 찾았어요! 팀 창고에 넣었어요.`, p.id);
    }
  }

  /** 땅에서 캔 재료의 from+1번째부터 to번째까지를 가방에 넣고 실제로 넣은 수를 돌려준다. 덤과 도구가 닳는 것은 마지막 하나에서 셈한다. */
  protected giveDrop(p: PlayerState, target: TileCoord, id: ItemId, from: number, to: number, total: number, primary: boolean, slot = -1, spill = false, level?: number): number {
    // 풍부한 광맥은 한 번에 둘씩 나온다.
    let amount = (to - from) * (primary && isRich(this.world.getTile(target).object) ? RICH.YIELD : 1);
    if (primary) {
      const far = !!this.coreCoord && (target.layer !== this.coreCoord.layer || Math.hypot(target.x - this.coreCoord.x, target.y - this.coreCoord.y) > TOOL_GEAR_FX.FAR);
      const grown = (n: number): number => {
        const base = Math.round(n * (ORES.has(id) && this.hasCard('greed') ? CARD_FX.GREED_ORE : 1));
        return far ? this.withBackpack(p, base) : base;
      };
      amount *= (grown(to) - grown(from)) / (to - from);
      this.train(p, 'gather', (STAT_XP.GATHER * (to - from)) / total);
    }
    if (primary && to >= total) {
      const more = ABILITY_FX.LUCK_BONUS * this.ability('luck', p.id);
      if (more > 0 && this.nestRand(++this.gatherRolls + 2203, this.day) < more) amount += 1;
      const held = slot < 0 ? null : p.inventory.getSlot(slot);
      if (held?.forge?.part) {
        if (this.nestRand(++this.gatherRolls + 1511, this.day) < toolFor(held).bonus) amount += 1;
        this.wearDown(p, slot, held, TOOL_SPENT);
      }
    }
    const lv = isStockItem(id) ? level ?? this.levelAt(target.x, target.y, target.layer) : 1;
    const left = p.inventory.addItem(id, amount, lv);
    if (left > 0 && spill) this.addStock(id, left, lv);
    else if (left > 0) this.spillDrop(p, withLevel(id, left, lv));
    return amount - left;
  }

  /** 가방에 못 넣은 것을 발밑에 둔다. 곁에 둔 것이 있으면 합친다. */
  protected spillDrop(p: PlayerState, stack: ItemStack): void {
    const near = this.dropBags.find((b) => b.layer === p.layer && Math.hypot(b.x - p.x, b.y - p.y) < 2);
    const same = near?.items.find((s) => sameKind(s, stack));
    if (same) same.count += stack.count;
    else if (near) near.items.push({ ...stack });
    else this.dropBags.push({ id: this.nextEntityId++, x: p.x, y: p.y, layer: p.layer, items: [{ ...stack }] });
    this.emitToast('가방이 가득 차 바닥에 뒀어요. 창고나 상자에 비우고 오세요.', p.id);
  }

  protected tickCarcasses(dt: number): void {
    for (const c of this.carcasses) c.left -= dt;
    for (let i = this.carcasses.length - 1; i >= 0; i--) if (this.carcasses[i]!.left <= 0) this.carcasses.splice(i, 1);
  }

  /** 그 자리에서 나는 재료의 레벨. 코어에서 멀수록 높고 지하는 한 단계 더 높다. 지하 2층은 갱도에서의 거리로 정한다. */
  public levelAt(x: number, y: number, layer = 0): number {
    if (layer > 0) return 1;
    if (layer <= HEART.LAYER) return TOP_LEVEL;
    if (layer <= LAKE.LAYER) {
      const ice = this.iceShaftAt();
      return SURFACE_TOP + (ice && Math.hypot(x - ice.x, y - ice.y) >= LAKE.FAR ? 4 : 3);
    }
    if (layer <= DEEP.LAYER) {
      const shaft = this.shaftAt();
      return SURFACE_TOP + (shaft && Math.hypot(x - shaft.x, y - shaft.y) >= DEEP.FAR ? 2 : 1);
    }
    const core = this.coreCoord;
    const at = { x: Math.floor(x), y: Math.floor(y), layer };
    const object = this.world.getTile(at).object, rich = isRich(object) || (!!this.outpostAt(at) && VEIN_ORES[object] !== undefined);
    return Math.min(SURFACE_TOP, ringLevel(Math.hypot(x - (core?.x ?? 0), y - (core?.y ?? 0))) + (layer !== 0 || rich ? 1 : 0));
  }

  protected tryMineTileFor(
    p: PlayerState,
    target: TileCoord,
    toolTier: ToolTier,
    basePower: number,
    toolKind: ToolKind,
  ): boolean {
    const tile = this.world.getTile(target);
    if (tile.object === TileObjectType.None) {
      return false;
    }
    if (tile.object === TileObjectType.Core) {
      this.emitToast('기지 코어는 철거할 수 없습니다.', p.id);
      return false;
    }
    if (
      tile.object === TileObjectType.RocketPad &&
      this.rocketState &&
      (this.rocketState.stage > 0 || this.rocketState.status !== 'assembling' || Object.keys(this.rocketState.paid ?? {}).length > 0)
    ) {
      this.emitToast('조립이 시작된 탈출 로켓은 철거할 수 없습니다.', p.id);
      return false;
    }

    const def = getObjectDefinition(tile.object);
    if (def.maxHp <= 0) return false;
    if (toolTier < def.requiredToolTier) {
      this.emitToast(
        `${def.displayName} 채굴에는 더 좋은 도구가 필요합니다! (${getTierDisplayName(def.requiredToolTier)} 이상)`,
        p.id,
      );
      return false;
    }

    if (tile.object === TileObjectType.Chest) {
      const chestInv = this.chests.get(tileKey(target));
      if (chestInv && !chestInv.isEmpty) {
        this.emitToast('비어 있지 않은 상자는 철거할 수 없습니다.', p.id);
        return false;
      }
    }

    let power = digPower(tile.object, basePower, toolKind);

    if (p.oxygen <= 0) {
      power = Math.max(1, Math.round(power * BALANCE.OXYGEN_ZERO_SPEED_MULT));
    }
    power = Math.max(1, Math.round(power * satietyMultiplier(p.satiety, SATIETY.FULL_MINING_MULT) * (p.foodBuff === 'pie' ? PIE_MINING_MULT : 1)));

    // 스스로 때린 만큼은 고쳐도 건설 경험이 되지 않는다.
    if (isPlayerBuiltStructure(tile.object)) this.selfHurt.set(tileKey(target), (this.selfHurt.get(tileKey(target)) ?? 0) + power);
    tile.objectHp -= power;
    if (tile.objectHp > 0) {
      this.world.setTile(target, tile);
      this.emitTileDamaged({ coord: target, hp: tile.objectHp, maxHp: tile.objectMaxHp });
      return true;
    }

    this.destroyTileObject(target, p);
    return true;
  }

  /** 이미 챙긴 것은 빼고 남은 재료를 준다. */
  protected destroyTileObject(target: TileCoord, byPlayer: PlayerState | null): void {
    const got = this.gotOf(null, target, this.world.getTile(target).object);
    const tile = this.world.getTile(target);
    const broken = tile.object;
    if (broken === TileObjectType.None || broken === TileObjectType.Core) {
      return;
    }
    const def = getObjectDefinition(broken);
    const key = tileKey(target);
    this.gatherGot.delete(key);
    this.selfHurt.delete(key);
    if (this.activeWaveInProgress && !byPlayer && def.isPlayerBuilt) {
      this.raidEntries.push({ kind: 'structure', coord: { ...target }, object: broken });
    }
    if (!byPlayer) this.alertBreach(target, broken);
    if (this.nights && !byPlayer && def.isPlayerBuilt) this.nightLosses.push({ coord: { ...target }, object: broken, vein: this.miners.get(tileKey(target))?.vein, mod: this.buildingMod(target), size: tile.size, maxHp: tile.objectMaxHp, tuned: tile.tuned });

    tile.object = TileObjectType.None;
    tile.objectHp = 0;
    tile.objectMaxHp = 0;
    delete tile.tuned;
    if (def.regrowSeconds > 0) {
      tile.regrowObject = broken;
      tile.regrowTimer = def.regrowSeconds;
    }
    this.world.setTile(target, tile);

    if (broken === TileObjectType.Chest) {
      // 적이 부순 상자의 내용물은 가방으로 남는다.
      const spilled = byPlayer ? [] : (this.chests.get(key)?.getSlotsSnapshot().filter((slot) => slot.id !== ItemId.None) ?? []);
      if (spilled.length) this.dropBags.push({ id: this.nextEntityId++, x: target.x + .5, y: target.y + .5, layer: target.layer, items: spilled.map((slot) => ({ ...slot })) });
      this.chests.delete(key);
      for (const pl of this.players.values()) {
        if (pl.openChestCoord && tileEquals(pl.openChestCoord, target)) {
          pl.openChestCoord = null;
        }
      }
    } else if (broken === TileObjectType.Furnace) {
      const f = this.furnaces.get(key);
      if (f && byPlayer) {
        if (f.inputOre !== ItemId.None && f.inputCount > 0) byPlayer.inventory.addItem(f.inputOre, f.inputCount);
        if (f.outputIngot !== ItemId.None && f.outputCount > 0) byPlayer.inventory.addItem(f.outputIngot, f.outputCount);
      }
      this.furnaces.delete(key);
      for (const pl of this.players.values()) {
        if (pl.openFurnaceCoord && tileEquals(pl.openFurnaceCoord, target)) {
          pl.openFurnaceCoord = null;
        }
      }
    } else if (broken === TileObjectType.Assembler) {
      const a = this.assemblers.get(key);
      this.workSeconds.delete(key);
      const rounds = this.buildingMod(target)?.rounds;
      if (byPlayer && rounds) for (const kind of ROUND_KINDS) if (rounds[kind]) this.gift(byPlayer, ROUND_ITEMS[kind], rounds[kind]!);
      if (a && byPlayer && a.outputId !== ItemId.None && a.outputCount > 0) {
        byPlayer.inventory.addItem(a.outputId, a.outputCount);
      }
      this.assemblers.delete(key);
      for (const pl of this.players.values()) {
        if (pl.openAssemblerCoord && tileEquals(pl.openAssemblerCoord, target)) {
          pl.openAssemblerCoord = null;
        }
      }
    } else if (broken === TileObjectType.ResearchStation) {
      this.researchStations.delete(key);
      for (const pl of this.players.values()) {
        if (pl.openResearchCoord && tileEquals(pl.openResearchCoord, target)) {
          pl.openResearchCoord = null;
        }
      }
    } else if (broken === TileObjectType.AutoMiner || broken === TileObjectType.Gatherer) {
      const miner = this.miners.get(key);
      const ore = miner ? VEIN_ORES[miner.vein] : undefined;
      if (miner && ore !== undefined && byPlayer && miner.stored > 0) byPlayer.inventory.addItem(ore, miner.stored);
      this.miners.delete(key);
      this.power.removeNode(key);
    } else if (broken === TileObjectType.HeartyPot) {
      this.pots.delete(key);
    } else if (isPlot(broken) || broken === TileObjectType.GrowTray) {
      if (broken === TileObjectType.GrowTray) this.power.removeNode(key);
      const planter = this.planters.get(key);
      // 심어 둔 씨앗은 돌려준다.
      if (planter && byPlayer && CROPS[planter.crop]) byPlayer.inventory.addItem(planter.crop, 1);
      this.planters.delete(key);
    } else if (broken === TileObjectType.Turret) {
      this.turrets.delete(key);
      if (!byPlayer && this.hasCard('lastblast')) this.burstAt(target.x + 0.5, target.y + 0.5, target.layer, CARD_FX.LAST_BLAST, -1);
    }

    if (broken === TileObjectType.RocketPad) {
      this.rocketState = null;
      for (const pl of this.players.values()) {
        pl.openRocketConsole = false;
      }
    }

    if (
      broken === TileObjectType.Turret ||
      broken === TileObjectType.Relay ||
      broken === TileObjectType.Generator ||
      broken === TileObjectType.Battery ||
      broken === TileObjectType.SolarPanel ||
      broken === TileObjectType.OxygenGenerator ||
      broken === TileObjectType.GeothermalGenerator ||
      broken === TileObjectType.RocketPad ||
      broken === TileObjectType.Assembler ||
      broken === TileObjectType.ResearchStation ||
      broken === TileObjectType.ElectricLamp ||
      broken === TileObjectType.VibrationSensor ||
      broken === TileObjectType.DecoyBeacon || broken === TileObjectType.PowerSwitch ||
      broken === TileObjectType.ElectricFence || broken === TileObjectType.DischargeCoil
    ) {
      this.generators.delete(key);
      this.solarPanels.delete(key);
      this.oxygenGenerators.delete(key);
      this.geothermalGenerators.delete(key);
      this.assemblers.delete(key);
      this.researchStations.delete(key);
      this.electricLamps.delete(key);
      this.vibrationSensors.delete(key);
      this.decoyBeacons.delete(key);
      this.nodeDrainMap.delete(key);
      this.power.removeNode(key);
      this.relinkOrphanPowerNodes();
    }

    if (!byPlayer && broken === TileObjectType.Relay && this.coreCoord) this.reportCut(target);
    if (broken === TileObjectType.OutpostCore) {
      if (byPlayer) {
        const left = this.dropOutpost(target);
        for (const [id, count] of Object.entries(left?.store ?? {}) as [string, number][]) this.addStock(Number(id) as ItemId, count);
      } else this.loseOutpost(target);
    }
    const mod = this.buildingMod(target);
    if (this.nights?.mods) delete this.nights.mods[tileKey(target)];

    const drops: Array<{ readonly id: ItemId; readonly count: number }> = [];
    if (byPlayer) {
      const built = buildingFor(broken, mod?.kind);
      if (built) {
        if (this.nights) (this.nights.razed ??= {})[razeKey(built)] = (this.nights.razed[razeKey(built)] ?? 0) + 1;
        // 올린 단계에 낸 것까지 돌려준다(1 + 1 + 2 + …배).
        const level = mod?.level ?? 1;
        // 덜 들여 만든 것은 실제로 든 만큼만 돌려준다. 단계를 올린 값은 그대로다.
        const paid = this.nights && this.countCheap(built.id, -1) ? thriftCost(built.cost) : built.cost;
        built.cost.forEach(({ id, count }, i) => this.addStock(id, paid[i]!.count + (count * level * (level - 1)) / 2));
        this.spendChips(-(built.chips ?? 0));
        this.emitToast(`${built.name} 철거 · 재료가 창고로 돌아왔어요`, byPlayer.id);
      } else if (def.isPlayerBuilt) {
        if (def.refundItem !== ItemId.None) {
          byPlayer.inventory.addItem(def.refundItem, 1);
          drops.push({ id: def.refundItem, count: 1 });
          this.emitToast(`${def.displayName} 회수 완료`, byPlayer.id);
        }
      } else {
        const items = this.tileYields(broken, byPlayer.id), lv = this.levelAt(target.x, target.y, target.layer);
        for (const y of sureOf(items)) {
          if (y.scrap) continue;
          const left = leftOf(y, got);
          if (left <= 0) continue;
          const gained = this.giveDrop(byPlayer, target, y.id, y.count - left, y.count, y.count, y.id === def.primaryDrop, -1, broken === TileObjectType.GlitterRock);
          if (gained > 0) drops.push({ id: y.id, count: gained });
          this.rollFinds(byPlayer, items, got, left, lv);
        }
        if (broken === TileObjectType.GlitterRock) {
          for (const { id, count } of glitterLoot(tile.biome)) {
            // 대박은 가방이 차도 잃지 않게 창고로 보낸다.
            const left = byPlayer.inventory.addItem(id, count, lv);
            if (left > 0) this.addStock(id, left, lv);
            drops.push({ id, count });
          }
          this.emitToast('대박! 광석이 쏟아졌어요!', byPlayer.id);
        }
        this.threat.addActivity(0.15);
        this.addSignalNoise(target, 1.3);
        this.guideFlags.add('gather');
      }
    }

    // 채굴기가 붙은 석탄·주석은 광맥으로 남는다.
    const mined = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.world.getTile(offsetTile(target, dx!, dy!)).object === TileObjectType.AutoMiner);
    if (byPlayer && VEIN_ORES[broken] !== undefined && (!DIGGABLE.has(broken) || mined)) {
      const ground = this.world.getTile(target);
      this.world.setTile(target, createTileWithObject(ground.ground, ground.biome, broken));
    }
    this.emitTileDamaged({ coord: target, hp: 0, maxHp: def.maxHp });
    for (const listener of this.tileBrokenListeners) {
      listener({ coord: target, objectType: broken, drops });
    }
    if (byPlayer && target.layer === 0 && DIGGABLE.has(broken) && !mined) this.openMountain(target, byPlayer);
  }

  /** 방금 판 칸의 옆에 숨은 광석을 드러내고, 숨은 방에 닿았으면 연다. */
  protected openMountain(at: TileCoord, p: PlayerState): void {
    const seed = this.world.seed;
    const object = (x: number, y: number) => this.world.getTile({ x, y, layer: 0 }).object;
    for (const { x, y } of roomCenters(at.x, at.y, seed)) {
      const dx = Math.abs(at.x - x), dy = Math.abs(at.y - y), far = Math.max(dx, dy);
      if (far > 4 || far < 2 || (far === 2 && dx === dy)) continue;
      // 방 자리와 둘레(모서리 빼고)가 아직 모두 바위여야 한다.
      let closed = true;
      for (let ry = -2; ry <= 2 && closed; ry++) for (let rx = -2; rx <= 2; rx++) {
        if ((Math.abs(rx) === 2 && Math.abs(ry) === 2) || (x + rx === at.x && y + ry === at.y)) continue;
        if (!NATURAL_ROCK.has(object(x + rx, y + ry))) { closed = false; break; }
      }
      if (!closed) continue;
      if (far > 2) {
        const key = `${x},${y}`;
        if (!this.hollowHints.has(key)) this.emitToast('텅… 가까운 바위 너머가 비어 있는 것 같아요.', p.id);
        this.hollowHints.add(key);
        continue;
      }
      for (let ry = -1; ry <= 1; ry++) for (let rx = -1; rx <= 1; rx++) {
        const c = { x: x + rx, y: y + ry, layer: 0 };
        this.world.setTile(c, createTileWithObject(GroundType.RockFloor, this.world.getTile(c).biome, !rx && !ry ? TileObjectType.CargoCrate : TileObjectType.None));
      }
      const chest = new Inventory(CHEST_INVENTORY_SLOTS);
      for (const { id, count } of roomLoot(x, y, seed)) chest.addItem(id, count, isStockItem(id) ? this.levelAt(x, y) : 1);
      this.chests.set(tileKey({ x, y, layer: 0 }), chest);
      this.emitToast('숨은 방을 찾았어요! 상자를 열어 보세요.');
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = offsetTile(at, dx, dy);
      const tile = this.world.getTile(next);
      if (tile.object !== TileObjectType.StoneWall) continue;
      const found = hiddenIn(next.x, next.y, tile.biome, seed);
      if (found !== null) this.world.setTile(next, createTileWithObject(tile.ground, tile.biome, found));
    }
  }
}
