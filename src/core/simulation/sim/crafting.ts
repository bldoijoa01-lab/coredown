import { ERA_NAMES } from '../research';
import { BENCH_NAMES } from '../build';
import { type WorkOrder } from '../nightRaids';
import { extraCost, fitsExtra, forgeText, toolLevel, wornTotal, type WearStats } from '../../combat/forge';
import { TOP_LEVEL, clampLevel } from '../../items/materialLevel';
import {
  MASTERWORK,
  PROCESS_MAX,
  assembleCost,
  craftedByItem,
  craftedItem,
  durabilityOf,
  stationOf,
  findCrafted,
  type CraftedSpec,
  findProcess,
  fitsPart,
  needsHammer,
  repairCost,
  wearsOut,
} from '../../combat/crafted';
import { canMod, findMod, fitsMod, modText } from '../../combat/mods';
import { type WeaponDefinition } from '../../combat/weaponCatalog';
import { type CraftingRecipe, CraftResult } from '../../items/craftingSystem';
import { ItemCategory, ItemId, ToolKind, getItemDefinition, type ItemStack, type Forge } from '../../items/itemTypes';
import { getTechDefinition } from '../../items/researchCatalog';
import { CRAFT_FX, STAT_XP } from '../skills';
import { processNeed, unlockText } from '../skillBook';
import { PlayerState } from '../playerState';
import { HAND_CAP, SimBuilding } from './building';

/** 캐릭터 물건 만들기·손질·수리와 닳기. */
export abstract class SimCrafting extends SimBuilding {
  protected craftFromStock(p: PlayerState, recipe: CraftingRecipe | undefined): CraftResult {
    if (!recipe) return CraftResult.UnknownRecipe;
    if (recipe.requiredTech && !this.unlockedTechs.has(recipe.requiredTech)) return CraftResult.TechLocked;
    if (this.coreLockedRecipe(recipe)) return CraftResult.TechLocked;
    if (recipe.station && !this.nearStations(p.id).has(recipe.station)) return CraftResult.RequiresStation;
    if (recipe.ingredients.some((i) => this.teamCount(i.id, p.id) < i.count) || this.chips < (recipe.chips ?? 0)) return CraftResult.MissingIngredients;
    if (!p.inventory.canFit(recipe.outputId, recipe.outputCount)) return CraftResult.InventoryFull;
    const seconds = this.gearSeconds(recipe);
    if (this.handOrders(p.id).length >= HAND_CAP) return CraftResult.QueueFull;
    const used = this.spend(p, recipe.ingredients);
    this.spendChips(recipe.chips ?? 0);
    if (seconds) {
      const at = recipe.station && this.nearestBench(p, recipe.station);
      this.startMaking(p, { id: recipe.id, owner: p.id, ...this.timed(seconds, 'smith', p.id), used, ...(at ? { at } : {}) });
      this.noteNearWorkshops(p.id);
    } else {
      p.inventory.addItem(recipe.outputId, recipe.outputCount);
      if (getItemDefinition(recipe.outputId).category === ItemCategory.Food) this.learnCook(p);
      else this.train(p, 'smith', getItemDefinition(recipe.outputId).maxStack > 1 ? STAT_XP.SMALL : STAT_XP.BASIC);
    }
    return CraftResult.Success;
  }

  /** 조건 칸마다 재료와 레벨을 골라 만든다. 시간이 드는 것은 제작대에 예약된다. */
  public tryAssemble(type: unknown, mats: readonly ItemId[], levels: readonly number[] = [], playerId = this.localPlayerId, rawName: unknown = '', rawExtra?: Forge['extra']): boolean {
    const p = this.players.get(playerId), spec = findCrafted(type);
    // 네트워크에서 온 값이라 모양부터 확인한다.
    if (!p?.isAlive || !spec || !Array.isArray(mats) || mats.length !== spec.parts.length || !mats.every((id, i) => fitsPart(spec, i, id as ItemId))) return false;
    const lvs = mats.map((_, i) => clampLevel(Array.isArray(levels) ? levels[i] : 1));
    const fail = (text: string): false => { this.emitToast(text, p.id); return false; };
    const station = stationOf(spec, mats);
    if (station && !this.nearStations(p.id).has(station)) return fail(`${BENCH_NAMES[station === 'elite' ? 3 : station === 'advanced' ? 2 : 1]} 곁에서만 만들 수 있어요.`);
    const need = this.craftNeed(spec, p.id);
    if (need) return fail(`${spec.name}은(는) 스킬 창에서 ${unlockText(...need)}을(를) 배워야 만들 수 있어요.`);
    if ((spec.chips ?? 0) > this.chips) return fail(`고대 칩 ${spec.chips}개가 필요해요. 원정 상자나 추락 화물에서 찾아요.`);
    const extra = rawExtra && typeof rawExtra === 'object' ? { id: rawExtra.id, lv: clampLevel(rawExtra.lv) } : null;
    if (extra && (!this.hasUnlock('smith', CRAFT_FX.SLOT_AT, p.id) || !fitsExtra(spec, extra.id))) return false;
    const limit = this.craftLimit(spec, mats, p.id), top = Math.max(...lvs, extra?.lv ?? 1);
    if (top > limit.lv) return fail(limit.text);
    const cost = assembleCost(spec, mats, lvs, extra && { ...extra, count: extraCost(extra.id) });
    const short = this.shortOf(cost, p.id);
    if (short) return fail(`재료 부족: ${getItemDefinition(short.id).displayName}${short.lv && short.lv > 1 ? ` Lv${short.lv}` : ''} ${short.count}개 필요`);
    const seconds = this.gearSeconds({ station, seconds: spec.seconds }), craft = spec.kind === 'wear' ? 'tailor' : 'smith', level = this.craftQuality(craft, p.id);
    const lasting = wearsOut(spec), max = lasting ? durabilityOf(spec, { mats, lvs }, this.craftLasting(craft, p.id)) : 0;
    const name = lasting && typeof rawName === 'string' ? Array.from(rawName.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim()).slice(0, 12).join('') : '';
    const forge: Forge = { mats: [...mats], ...(lvs.some((lv) => lv > 1) ? { lvs } : {}), by: p.name, ...(name ? { name } : {}), ...(this.hasUnlock('smith', CRAFT_FX.KEEN_AT, p.id) && (lasting || spec.kind === 'arrow') ? { keen: true as const } : {}), ...(extra ? { extra } : {}), ...(lasting ? { part: { prep: 0, level, dur: max, max } } : {}), ...(spec.kind === 'food' ? this.chefOf(p.id) : {}) };
    const made: ItemStack = { id: craftedItem(spec, mats), count: spec.count ?? 1, forge };
    if (this.handOrders(p.id).length >= HAND_CAP) return fail(`한 번에 ${HAND_CAP}개까지 이어서 만들 수 있어요.`);
    if (!p.inventory.canFitStack(made)) return fail('가방에 빈칸이 필요해요.');
    const used = this.spend(p, cost);
    this.spendChips(spec.chips ?? 0);
    if (seconds) {
      const at = station && this.nearestBench(p, station);
      this.startMaking(p, { id: `arm:${spec.id}`, owner: p.id, ...this.timed(seconds, craft, p.id), used, ...(at ? { at } : {}), forge });
      this.noteNearWorkshops(p.id);
    } else {
      p.inventory.addStack({ ...made, forge: this.masterwork(p, forge) });
      if (spec.kind === 'food') this.learnCook(p);
      else this.train(p, spec.kind === 'wear' ? 'tailor' : 'smith', spec.kind === 'arrow' ? STAT_XP.SMALL : STAT_XP.BASIC);
      this.noteMade(p, `arm:${spec.id}`);
      this.emitToast(`${spec.name} 완성!${spec.kind === 'food' ? '' : ` ${forgeText(forge)}`}`, p.id);
    }
    this.threat.addActivity(0.5);
    return true;
  }

  /**
   * 지금 이 자리에서 넣을 수 있는 가장 높은 재료 레벨과, 더 높이는 법. 제작대가 필요 없는 것은 끝까지 넣는다.
   * 무기와 도구는 작업 망치보다 한 단계 높은 재료까지다(캐는 도구와 같은 규칙). 망치가 없으면 Lv1뿐이다.
   */
  public craftLimit(spec: CraftedSpec, mats: readonly ItemId[], playerId = this.localPlayerId): { lv: number; by: 'bench' | 'hammer' | null; text: string } {
    const p = this.players.get(playerId), station = stationOf(spec, mats);
    if (!p || !station) return { lv: TOP_LEVEL, by: null, text: '' };
    const bench = this.benchReach(p.id, station), hit = needsHammer(spec, mats) ? this.hammerReach(p) : TOP_LEVEL;
    if (Math.min(bench, hit) >= TOP_LEVEL) return { lv: TOP_LEVEL, by: null, text: '' };
    if (hit < bench) return { lv: hit, by: 'hammer', text: hit > 1 ? `작업 망치 Lv${hit - 1}로는 재료 Lv${hit}까지예요.` : '작업 망치가 없어 재료는 Lv1까지예요.' };
    return { lv: bench, by: 'bench', text: `재료 Lv${bench}까지예요. 제작대를 우클릭해 올리세요.` };
  }

  protected hammerReach(p: PlayerState): number {
    const slot = this.toolSlotFor(p, { tool: ToolKind.Hammer });
    return slot < 0 ? 1 : Math.min(TOP_LEVEL, toolLevel(p.inventory.getSlot(slot)) + 1);
  }

  /** 첫날의 안내가 보는 것: 창과 곡괭이를 만들어 봤는가. */
  private noteMade(p: PlayerState, id: string): void {
    if (id === 'arm:spear' && p.layer <= 0) this.guideFlags.add('craft:wood_spear');
    if (id === 'arm:pickaxe') this.guideFlags.add('craft:stone_pickaxe');
  }

  /** 손으로 다 만들었을 때의 경험. */
  protected learnMade(p: PlayerState, order: WorkOrder): void {
    this.noteMade(p, order.id);
    const arm = order.id.startsWith('arm:') ? findCrafted(order.id.slice(4)) : undefined, recipe = arm ? undefined : this.crafting.getRecipe(order.id);
    const item = getItemDefinition(arm?.item ?? recipe!.outputId);
    if (item.category === ItemCategory.Food) { this.learnCook(p); return; }
    const bench = arm ? stationOf(arm, order.forge?.mats ?? []) : recipe!.station;
    if (arm && needsHammer(arm, order.forge?.mats ?? [])) {
      const slot = this.toolSlotFor(p, { tool: ToolKind.Hammer });
      if (slot >= 0) this.wearDown(p, slot, p.inventory.getSlot(slot), '작업 망치가 다 닳았어요. C의 ‘골라 만들기’에서 고치세요.');
    }
    this.train(p, arm?.kind === 'wear' ? 'tailor' : 'smith', item.maxStack > 1 ? STAT_XP.SMALL : bench ? STAT_XP.GEAR : STAT_XP.BASIC);
  }

  /** 요리의 강화가 음식에 남기는 덤: [효과 시간, 회복]. */
  protected chefOf(playerId: string): { chef?: readonly [number, number] } {
    const chef = [this.perk('cook', 0, playerId), this.perk('cook', 1, playerId)] as const;
    return chef[0] || chef[1] ? { chef } : {};
  }

  /** 다 만든 순간에 걸작인지 정한다(제작 60). 예약을 취소하며 다시 굴릴 수 없게 미리 정하지 않는다. */
  protected masterwork(p: PlayerState, forge: Forge): Forge {
    const part = forge.part;
    if (!part || !this.hasUnlock('smith', CRAFT_FX.MASTER_AT, p.id) || this.nestRand(++this.wildRolls + 8821, this.day) >= MASTERWORK.CHANCE) return forge;
    const max = Math.round(part.max * MASTERWORK.DUR);
    this.emitToast('★ 걸작이 나왔어요! 훨씬 세고 오래가요.', p.id);
    return { ...forge, master: true, part: { ...part, dur: max, max } };
  }

  /** 제작소에서 재료를 손질한다. n번 분량을 하나씩 나누어 만들므로, 그만둬도 다 한 것은 남는다. */
  public tryProcess(type: unknown, from: ItemId, level: unknown, times: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), spec = findProcess(type);
    if (!this.nights || !p?.isAlive || !spec || !spec.from.includes(from) || !Number.isInteger(times)) return false;
    const n = Math.max(1, Math.min(PROCESS_MAX, times as number)), lv = clampLevel(level);
    const fail = (text: string): false => { this.emitToast(text, p.id); return false; };
    if (!this.nearStations(p.id).has('workshop')) return fail('제작소 곁에서 손질할 수 있어요.');
    if (!this.canProcess(spec, p.id)) return fail(`‘${spec.name}’는 ${processNeed(spec)} 할 수 있어요.`);
    if (this.handOrders(p.id).length + n > HAND_CAP) return fail(`한 번에 ${HAND_CAP}개까지 이어서 만들 수 있어요.`);
    const main = this.processCost(spec, n, p.id);
    if (this.teamCount(from, p.id, lv) < main) return fail(`재료 부족: ${getItemDefinition(from).displayName} ${main}개 필요`);
    const more = (spec.also ?? []).map((a) => ({ id: a.id, count: a.count * n })), short = this.shortOf(more, p.id);
    if (short) return fail(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`);
    const at = this.nearestBench(p, 'workshop');
    this.startMaking(p, ...Array.from({ length: n }, (_, k): WorkOrder => {
      const share = Math.round((main * (k + 1)) / n) - Math.round((main * k) / n);
      const used = this.spend(p, [...(share ? [{ id: from, count: share, lv }] : []), ...(spec.also ?? [])]);
      return { id: `prep:${spec.id}`, owner: p.id, ...this.timed(spec.seconds, 'process', p.id), n: 1, lv, used, ...(at ? { at } : {}) };
    }));
    this.noteNearWorkshops(p.id);
    this.threat.addActivity(0.2);
    return true;
  }

  /** 닳은 물건을 첫 칸과 끈 재료로 고친다. */
  public tryRepairWeapon(slot: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p?.isAlive || !Number.isInteger(slot)) return false;
    const stack = p.inventory.getSlot(slot);
    const spec = craftedByItem(stack.id), part = stack.forge?.part;
    if (!spec || !part || part.dur >= part.max) return false;
    if (stationOf(spec, stack.forge!.mats) && !this.nearStations(p.id).has('workshop')) { this.emitToast('제작소 곁에서 고칠 수 있어요.', p.id); return false; }
    const cost = repairCost(spec, stack.forge!);
    if (this.shortOf(cost, p.id)) { this.emitToast('고칠 재료가 부족합니다.', p.id); return false; }
    this.spend(p, cost);
    p.inventory.setSlot(slot, { ...stack, forge: { ...stack.forge!, part: { ...part, dur: part.max } } });
    this.emitToast(`${spec.name}을(를) 고쳤어요.`, p.id);
    return true;
  }

  /** 다 만든 물건을 개조한다. 물건마다 하나이고, 다시 하면 앞의 것이 사라진다. */
  public tryModify(slot: number, type: unknown, level: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), mod = findMod(type);
    if (!p?.isAlive || !mod || !Number.isInteger(slot) || slot < 0) return false;
    const stack = p.inventory.getSlot(slot), spec = craftedByItem(stack.id), lv = clampLevel(level);
    if (!stack.forge || !canMod(stack) || !fitsMod(spec, mod)) return false;
    const fail = (text: string): false => { this.emitToast(text, p.id); return false; };
    if (!this.hasUnlock(mod.need[0], mod.need[1], p.id)) return fail(`‘${mod.name}’는 스킬 창에서 ${unlockText(...mod.need)}을(를) 배워야 할 수 있어요.`);
    if (!this.nearStations(p.id).has('workshop')) return fail('제작소 곁에서 개조할 수 있어요.');
    if (stack.forge.mod?.id === mod.id && stack.forge.mod.lv === lv) return fail('이미 그렇게 개조했어요.');
    const tool = this.modTool(p);
    if (tool < 0) return fail('개조하려면 칼이나 벌목 도끼가 가방에 있어야 해요.');
    const cost = mod.cost.map((c, i) => (i ? c : { ...c, lv })), short = this.shortOf(cost, p.id);
    if (short) return fail(`재료 부족: ${getItemDefinition(short.id).displayName}${short.lv && short.lv > 1 ? ` Lv${short.lv}` : ''} ${short.count}개 필요`);
    this.spend(p, cost);
    p.inventory.setSlot(slot, { ...stack, forge: { ...stack.forge, mod: { id: mod.id, lv } } });
    this.wearDown(p, tool, p.inventory.getSlot(tool), '개조하던 도구가 다 닳았어요. C의 ‘골라 만들기’에서 고치세요.');
    this.train(p, mod.on === 'weapon' ? 'smith' : 'tailor', STAT_XP.SMALL);
    this.emitToast(`🔧 ${mod.name} 완성! ${modText(mod, lv)}`, p.id);
    this.threat.addActivity(0.2);
    return true;
  }

  /** 개조에 쓸 칼이나 벌목 도끼의 칸. 없으면 -1. */
  public modTool(p: PlayerState): number {
    const knife = this.toolSlotFor(p, { tool: ToolKind.Knife });
    return knife >= 0 ? knife : this.toolSlotFor(p, { tool: ToolKind.Axe });
  }

  /** 손에 든 부품 무기가 한 번 닳는다. */
  protected wearHeld(p: PlayerState, weapon: WeaponDefinition): void {
    const slot = p.selectedHotbarSlot, stack = p.inventory.getSlot(slot);
    if (stack.id === weapon.itemId) this.wearDown(p, slot, stack, '무기가 다 닳았어요. 힘이 절반이에요. 제작소에서 고치세요.');
  }

  protected wearDown(p: PlayerState, slot: number, stack: ItemStack, spent: string): void {
    const part = stack.forge?.part;
    if (!part || part.dur <= 0) return;
    p.inventory.setSlot(slot, { ...stack, forge: { ...stack.forge!, part: { ...part, dur: part.dur - 1 } } });
    if (part.dur === 1) this.emitToast(`⚠ ${spent}`, p.id);
  }

  protected wornStats(p: PlayerState): Required<WearStats> {
    return wornTotal(p.inventory.getSlotsSnapshot(), p.climate);
  }

  /** 코어 등급이 모자라 잠긴 제작법인가. */
  public coreLockedRecipe(recipe: { requiredCoreLevel?: number; requiredEra?: number; specialRounds?: boolean }): boolean {
    return !!this.nights && ((recipe.requiredCoreLevel ?? 1) > (this.coreState?.level ?? 1) || (recipe.requiredEra ?? 1) > this.era || (!!recipe.specialRounds && !this.researched('ammo')));
  }

  public tryCraft(recipeId: string, playerId = this.localPlayerId): CraftResult {
    const p = this.players.get(playerId);
    if (!p) return CraftResult.UnknownRecipe;
    const recipe = this.crafting.getRecipe(recipeId);
    const result = this.craftFromStock(p, recipe);

    if (result === CraftResult.Success && recipe) {
      if (['workbench','furnace','chest'].includes(recipe.id)) this.guideFlags.add(`craft:${recipe.id}`);
      if (!this.gearSeconds(recipe)) this.emitToast(`${recipe.displayName} x${recipe.outputCount} 제작 완료!`, playerId);
      this.threat.addActivity(0.5);
    } else if (result === CraftResult.TechLocked && recipe?.specialRounds && !this.researched('ammo')) {
      this.emitToast('연구소에서 특수탄을 연구해 주세요.', playerId);
    } else if (result === CraftResult.TechLocked && recipe?.requiredCoreLevel) {
      this.emitToast(`코어를 Lv.${recipe.requiredCoreLevel}로 올리면 만들 수 있어요.`, playerId);
    } else if (result === CraftResult.TechLocked && recipe?.requiredEra) {
      this.emitToast(`‘${ERA_NAMES[recipe.requiredEra - 1]}’ 시대가 되면 만들 수 있어요.`, playerId);
    } else if (result === CraftResult.TechLocked && recipe?.requiredTech) {
      const tech = getTechDefinition(recipe.requiredTech);
      this.emitToast(`연구대에서 먼저 기술을 연구해야 합니다! (${tech?.displayName ?? recipe.requiredTech})`, playerId);
    } else if (result === CraftResult.RequiresStation && recipe?.station) {
      this.emitToast(`${{ cook: '조리대', alloy: '합금로', furnace: '용광로', workshop: '제작소', advanced: '고급 제작대', elite: '첨단 제작대' }[recipe.station]} 근처에서만 만들 수 있어요.`, playerId);
    } else if (result === CraftResult.RequiresWorkbench) {
      this.emitToast('제작소 곁에서만 만들 수 있어요.', playerId);
    } else if (result === CraftResult.MissingIngredients) {
      this.emitToast('재료가 부족합니다.', playerId);
    } else if (result === CraftResult.InventoryFull) {
      this.emitToast('인벤토리 공간이 부족합니다.', playerId);
    } else if (result === CraftResult.QueueFull) {
      this.emitToast(`한 번에 ${HAND_CAP}개까지 이어서 만들 수 있어요.`, playerId);
    }
    return result;
  }
}
