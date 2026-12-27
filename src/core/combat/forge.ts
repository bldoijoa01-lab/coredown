/**
 * 무기 특성. 부품 조합(crafted.ts)에 쓴 재료가 특성을 물려준다.
 * 같은 특성을 겹치면 강해진다. 값은 초안이다.
 */
import { shelterOf, type Climate } from '../simulation/climate';
import { ItemId, ToolTier, getItemDefinition, type Forge, type ItemStack, type ToolKind } from '../items/itemTypes';
import { TOP_LEVEL, levelOf } from '../items/materialLevel';
import { FOODS, SATIETY, type FoodBuff } from '../simulation/farming';
import { ARMOR } from '../simulation/build';
import { TOOL_GEAR_FX } from '../simulation/tools';
import { CRAFT_FX, SKILL_FX } from '../simulation/skills';
import { BINDINGS, BLADES, BOSS_EDGES, MASTERWORK, HAFTS, MASTERY, MEALS, PLATES, PREP, QUALITY, SHEETS, craftedByItem, forgeLevel, wearsOut, type CraftedKind, type CraftedSpec } from './crafted';
import { findMod, modBonus, modOf, modShelter } from './mods';
import { getWeaponByItemId, type OnHit, type WeaponDefinition } from './weaponCatalog';

export type Trait = 'damage' | 'pierce' | 'speed' | 'knock' | 'fire' | 'shock' | 'leech' | 'guard' | 'tough' | 'mend' | 'crit' | 'poison';

export const TRAIT_NAMES: Record<Trait, string> = {
  damage: '단단함', pierce: '예리함', speed: '가벼움', knock: '묵직함', fire: '뜨거움', shock: '전기',
  leech: '흡혈', guard: '방어', tough: '질김', mend: '회복', crit: '날카로움', poison: '독',
};

export const TRAIT_EFFECTS: Record<Trait, string> = {
  damage: '피해가 늘어요', pierce: '중장갑의 앞을 뚫고 조금 더 아파요', speed: '더 빨리 휘두르고 쏴요', knock: '적을 더 멀리 밀쳐요',
  fire: '맞은 적이 불타요', shock: '번개가 옆 적에게 튀어요', leech: '때릴 때마다 체력을 회복해요', guard: '들고 있으면 덜 다쳐요',
  tough: '체력이 낮을 때 들고 있으면 훨씬 덜 다쳐요', mend: '적을 쓰러뜨리면 체력을 회복해요', crit: '가끔 두 배로 때려요', poison: '맞은 적이 중독돼요',
};

/** 재료가 주는 특성과 그 세기. */
const m = (trait: Trait, points = 1) => ({ trait, points });
export const MATERIALS: Partial<Record<ItemId, { trait: Trait; points: number }>> = {
  [ItemId.Twig]: m('speed', 0.6), [ItemId.Pebble]: m('knock', 0.6), [ItemId.Wood]: m('speed'), [ItemId.Stone]: m('knock'), [ItemId.CopperOre]: m('fire'),
  [ItemId.IronOre]: m('damage'), [ItemId.RareOre]: m('pierce'),
  [ItemId.GlowWood]: m('mend'), [ItemId.CrystalWood]: m('shock'),
  [ItemId.IronIngot]: m('damage', 1.2), [ItemId.Bronze]: m('fire', 1.4), [ItemId.SteelPlate]: m('damage', 1.4), [ItemId.RareIngot]: m('pierce', 1.2), [ItemId.AlloyPlate]: m('damage', 1.6), [ItemId.BlackIron]: m('pierce', 1.8), [ItemId.BlackPlate]: m('pierce', 2.1), [ItemId.FrostIron]: m('crit', 2.2), [ItemId.HeartStone]: m('damage', 2.6),
  [ItemId.Plank]: m('speed', 1.3), [ItemId.SharpStone]: m('crit', 0.8), [ItemId.Rope]: m('tough', 0.8), [ItemId.Leather]: m('tough', 1.6),
  [ItemId.FineWood]: m('speed', 1.5), [ItemId.FineStone]: m('knock', 1.5), [ItemId.FineCrystal]: m('fire', 1.5),
  [ItemId.FineIron]: m('damage', 1.5), [ItemId.FineTitanium]: m('pierce', 1.5),
  [ItemId.Crystal]: m('shock'), [ItemId.NestCrystal]: m('leech'),
  [ItemId.Carapace]: m('guard'), [ItemId.VenomSac]: m('poison'), [ItemId.BigBone]: m('knock'),
  [ItemId.Hide]: m('tough'), [ItemId.FireHide]: m('fire', 1.2), [ItemId.DarkHide]: m('leech', 1.3), [ItemId.FrostHide]: m('guard', 1.8), [ItemId.MagmaHide]: m('tough', 2.4), [ItemId.Meat]: m('mend'), [ItemId.Claw]: m('crit'), [ItemId.Fang]: m('crit'), [ItemId.Tusk]: m('crit', 1.3),
  [ItemId.ChargeHorn]: m('knock', 3), [ItemId.QueenSac]: m('poison', 2),
  [ItemId.StormFeather]: m('speed', 3), [ItemId.ColossusPlate]: m('guard', 3), [ItemId.MotherCore]: m('leech', 3),
};

export function traitPoints(forge: Forge | undefined): Partial<Record<Trait, number>> {
  const total: Partial<Record<Trait, number>> = {}, keen = (forge?.keen ? CRAFT_FX.KEEN : 1) * (forge?.master ? MASTERWORK.TRAIT : 1);
  const add = (id: ItemId, lv: number, scale: number): void => {
    const mat = MATERIALS[id];
    if (mat) total[mat.trait] = (total[mat.trait] ?? 0) + mat.points * scale * keen * (1 + QUALITY.TRAIT * (lv - 1));
  };
  forge?.mats.forEach((id, i) => add(id, forge.lvs?.[i] ?? 1, forge.part && forge.part.prep & (1 << i) ? PREP.TRAIT : 1));
  if (forge?.extra) add(forge.extra.id, forge.extra.lv, 1);
  return total;
}

/** 두 특성을 함께 넣으면 생기는 덤. 값은 초안이다. */
export const COMBOS: readonly { readonly traits: readonly [Trait, Trait]; readonly name: string; readonly effect: string }[] = [
  { traits: ['fire', 'shock'], name: '번개불', effect: '튄 번개에 맞은 적도 불타요' },
  { traits: ['poison', 'fire'], name: '역병불', effect: '불과 독이 더 세져요' },
  { traits: ['crit', 'knock'], name: '강타', effect: '피해가 15% 더 늘어요' },
  { traits: ['speed', 'damage'], name: '날랜 쇠', effect: '더 빨리 휘두르고 쏴요' },
  { traits: ['leech', 'mend'], name: '생명', effect: '체력을 훨씬 더 회복해요' },
  { traits: ['guard', 'tough'], name: '철벽', effect: '들고 있으면 훨씬 덜 다쳐요' },
];

/** 괴수검에 깃든 보스의 힘. */
export const bossEdge = (stack: Pick<ItemStack, 'id' | 'forge'>) => (stack.id === ItemId.BeastBlade ? BOSS_EDGES[stack.forge?.mats[0] ?? ItemId.None] : undefined);

export const combosOf = (forge: Forge | undefined): typeof COMBOS => {
  const t = traitPoints(forge);
  return COMBOS.filter((c) => c.traits.every((trait) => t[trait]));
};

/** '전기 III · 흡혈 · ✦번개불'처럼 읽는 특성 줄. */
export const forgeText = (forge: Forge | undefined): string =>
  [...(Object.entries(traitPoints(forge)) as [Trait, number][])
    .map(([trait, p]) => `${TRAIT_NAMES[trait]}${p >= 1.5 ? ` ${['II', 'III', 'IV', 'V'][Math.min(3, Math.round(p) - 2)] ?? 'II'}` : ''}`),
  ...combosOf(forge).map((c) => `✦${c.name}`), ...(forge?.mod && findMod(forge.mod.id) ? [`🔧${findMod(forge.mod.id)!.name}`] : [])].join(' · ');

/** 이름표: 걸작이면 별을 붙인다. */
export const forgeName = (stack: Pick<ItemStack, 'id' | 'forge'>): string => `${stack.forge?.master ? '★ ' : ''}${stack.forge?.name ?? getItemDefinition(stack.id).displayName}`;

/** 들고 있을 때 받는 피해 배율(방어·질김). */
export function guardMultiplier(held: ItemStack, lowHp: boolean): number {
  const t = traitPoints(held.forge);
  const wall = combosOf(held.forge).some((c) => c.name === '철벽') ? 0.1 : 0;
  return (1 - modBonus(held.forge, 'guard')) * Math.max(0.4, 1 - 0.07 * (t.guard ?? 0) - (lowHp ? 0.15 * (t.tough ?? 0) : 0) - wall);
}

/** 부품이 정하는 기본 성능. 옛 특성 무기(part 없음)는 그대로다. */
function withParts(base: WeaponDefinition, forge: Forge): WeaponDefinition {
  const part = forge.part;
  if (!part) return base;
  const edge = base.itemId === ItemId.BeastBlade ? BOSS_EDGES[forge.mats[0]!] : undefined;
  const head = edge ?? BLADES[forge.mats[0]!], shaft = HAFTS[forge.mats[1]!];
  return {
    ...base,
    ...(edge ? { knockback: base.knockback * (edge.push ?? 1), armorPierce: !!edge.pierce, ...(edge.slow ? { slowSeconds: edge.slow } : {}) } : {}),
    damage: Math.round(base.damage * (forge.master ? MASTERWORK.POWER : 1) * (head?.damage ?? 1) * (part.prep & 1 ? PREP.DAMAGE : 1) * (1 + MASTERY.DAMAGE * (part.level - 1)) * (1 + QUALITY.POWER * (forgeLevel(forge) - 1))),
    cooldown: base.cooldown * (edge?.pace ?? 1) * (shaft?.speed ?? 1) * (part.prep & 2 ? PREP.SPEED : 1),
    range: base.range + (edge?.reach ?? 0) + (shaft?.reach ?? 0) * (base.kind === 'ranged' ? 6 : 1),
  };
}

/** 그 칸의 무기. 재료를 넣었으면 특성을 얹는다. */
export function weaponFor(stack: ItemStack): WeaponDefinition | undefined {
  const plain = getWeaponByItemId(stack.id);
  if (!plain || !stack.forge) return plain;
  const base = withParts(plain, stack.forge);
  // 다 닳으면 힘이 절반이고 특성이 잠든다. 고치면 돌아온다.
  if (stack.forge.part && stack.forge.part.dur <= 0) return { ...base, damage: Math.round(base.damage * 0.5), onHit: undefined, chain: undefined };
  const t = traitPoints(stack.forge);
  const has = new Set(combosOf(stack.forge).map((c) => c.name));
  const damage = Math.round(base.damage * (1 + 0.12 * (t.damage ?? 0) + 0.05 * (t.pierce ?? 0) + (has.has('강타') ? 0.15 : 0)) * (1 + modBonus(stack.forge, 'damage')));
  const crit = Math.min(0.6, 0.15 * (t.crit ?? 0) + modBonus(stack.forge, 'crit'));
  const boost = has.has('역병불') ? 1.5 : 1, life = has.has('생명') ? 1.75 : 1, edge = stack.id === ItemId.BeastBlade ? BOSS_EDGES[stack.forge.mats[0]!] : undefined;
  const poison = 3 * (t.poison ?? 0) * boost + (edge?.poison ?? 0), leech = 2 * (t.leech ?? 0) * life + (edge?.leech ?? 0);
  const onHit: OnHit = {
    ...(t.fire ? { burn: 1.5 * t.fire * boost } : {}),
    ...(poison ? { poison } : {}),
    ...(leech ? { leech } : {}),
    ...(t.mend ? { mend: 6 * t.mend * life } : {}),
    ...(crit ? { crit } : {}),
  };
  return {
    ...base,
    damage,
    cooldown: base.cooldown * (1 - modBonus(stack.forge, 'pace')) * Math.max(0.6, 1 - 0.08 * (t.speed ?? 0) - (has.has('날랜 쇠') ? 0.08 : 0)),
    knockback: base.knockback * (1 + 0.6 * (t.knock ?? 0)),
    armorPierce: base.armorPierce || !!t.pierce || !!modOf(stack.forge)?.pierce,
    ...(t.shock ? { chain: { targets: 1 + Math.floor(t.shock), radius: 3.5, damage: Math.max(1, Math.round(damage * 0.25 * t.shock)), ...(has.has('번개불') ? { burn: 2 } : {}) } } : {}),
    ...(Object.keys(onHit).length ? { onHit } : {}),
  };
}

/** 화살의 촉·대·깃이 이번 한 발에 얹는 것. 특성은 무기의 절반만 듣는다. */
export function withArrow(weapon: WeaponDefinition, arrow: ItemStack): WeaponDefinition {
  const forge = arrow.forge;
  if (!forge) return weapon;
  const t = traitPoints({ ...forge, mats: forge.mats.slice(0, 1) }), hit = weapon.onHit ?? {};
  const more = (a: number | undefined, b: number): number => (a ?? 0) + b;
  const damage = Math.round(weapon.damage * (BLADES[forge.mats[0]!]?.damage ?? 1) * (1 + QUALITY.POWER * (forgeLevel(forge) - 1)));
  const onHit: OnHit = {
    ...hit,
    ...(t.fire ? { burn: more(hit.burn, 0.75 * t.fire) } : {}), ...(t.poison ? { poison: more(hit.poison, 1.5 * t.poison) } : {}),
    ...(t.leech ? { leech: more(hit.leech, t.leech) } : {}), ...(t.mend ? { mend: more(hit.mend, 3 * t.mend) } : {}),
    ...(t.crit ? { crit: Math.min(0.6, more(hit.crit, 0.08 * t.crit)) } : {}),
  };
  return {
    ...weapon, damage,
    range: weapon.range + (HAFTS[forge.mats[1]!]?.reach ?? 0) * 6,
    projectileSpeed: weapon.projectileSpeed / (HAFTS[forge.mats[1]!]?.speed ?? 1),
    knockback: weapon.knockback * (1 + 0.3 * (t.knock ?? 0)),
    armorPierce: weapon.armorPierce || !!t.pierce,
    ...(Object.keys(onHit).length ? { onHit } : {}),
    ...(t.shock && !weapon.chain ? { chain: { targets: 1, radius: 3, damage: Math.max(1, Math.round(damage * 0.12 * t.shock)) } } : {}),
  };
}

export interface ToolStats { readonly tier: ToolTier; readonly kind: ToolKind; readonly power: number; readonly repair: number; /** 휘두르는 간격 배율. */ readonly pace: number; /** 하나 더 나올 확률. */ readonly bonus: number }
/** 손에 든 도구의 성능. 다 닳으면 힘이 절반이다. */
export function toolFor(stack: ItemStack): ToolStats {
  const def = getItemDefinition(stack.id), forge = stack.forge;
  const base = { tier: def.toolTier, kind: def.toolKind, power: def.miningPower, repair: def.repairPower ?? 0, pace: 1, bonus: 0 };
  if (!forge?.part || !craftedByItem(stack.id)) return base;
  if (forge.part.dur <= 0) return { ...base, power: Math.max(10, Math.round(base.power / 2)), repair: Math.round(base.repair / 2) };
  const t = traitPoints(forge), usual = def.toolTier >= ToolTier.Iron ? 1.2 : 1;
  const scale = ((BLADES[forge.mats[0]!]?.damage ?? 1) / usual) * (forge.master ? MASTERWORK.POWER : 1) * (1 + QUALITY.POWER * (forgeLevel(forge) - 1)) * (1 + MASTERY.DAMAGE * (forge.part.level - 1))
    * (1 + 0.05 * ((t.damage ?? 0) + (t.pierce ?? 0) + (t.knock ?? 0)));
  return {
    ...base, power: Math.round(base.power * scale), repair: Math.round(base.repair * scale),
    pace: Math.max(0.6, (HAFTS[forge.mats[1]!]?.speed ?? 1) * (1 - 0.04 * (t.speed ?? 0))),
    bonus: Math.min(0.5, 0.12 * (t.crit ?? 0)),
  };
}

/** 도구의 레벨. 이보다 한 단계 높은 재료까지 제 레벨로 캔다. 다 닳은 것은 맨손과 같다. */
export function toolLevel(stack: ItemStack): number {
  if (stack.id === ItemId.ResonantPickaxe) return TOP_LEVEL;
  if (stack.forge?.part) return stack.forge.part.dur <= 0 ? 0 : Math.round(forgeLevel(stack.forge));
  return getItemDefinition(stack.id).toolTier >= ToolTier.Iron ? 3 : 1;
}

export interface WearStats { /** 줄여 주는 피해의 비율. */ readonly cut: number; readonly move: number; readonly rest: number; /** 캐는 시간이 줄어드는 비율. */ readonly gather?: number }
const PLAIN_CUT: Partial<Record<ItemId, number>> = { [ItemId.HideArmor]: 1 - ARMOR.HIDE, [ItemId.IronArmor]: 1 - ARMOR.IRON, [ItemId.CoreArmor]: 1 - ARMOR.CORE, [ItemId.Coat]: 1 - ARMOR.COAT };
/** 옷과 따로 하나씩 걸치는 것(초안): 기본으로 주는 것과, 날씨를 막는 몫. */
export const TRIMS: Partial<Record<ItemId, { readonly cut?: number; readonly move?: number; readonly gather?: number }>> = {
  [ItemId.Hat]: { cut: 0.05 }, [ItemId.Gloves]: { gather: 0.1 }, [ItemId.Shoes]: { move: 0.07 },
};
export const TRIM_SHELTER = 0.25;
/** 옷이 막아 주는 것. 옷이 아니면 null. */
export function wearFor(stack: ItemStack): WearStats | null {
  const trim = TRIMS[stack.id], base = PLAIN_CUT[stack.id] ?? (trim ? trim.cut ?? 0 : undefined), forge = stack.forge;
  if (base === undefined) return null;
  if (!forge?.part) return { cut: base, move: 1 + (trim?.move ?? 0), rest: 0, gather: trim?.gather ?? 0 };
  const parts = craftedByItem(stack.id)!.parts, t = traitPoints(forge);
  const quality = parts.map((p, i) => p.prop === 'plate' ? PLATES[forge.mats[i]!]?.guard : p.prop === 'sheet' ? SHEETS[forge.mats[i]!]?.guard : undefined).filter((q) => q !== undefined);
  // 판을 안감보다 두 배로 친다.
  const guard = quality.length > 1 ? (quality[0]! * 2 + quality[1]!) / 3 : quality[0] ?? 1;
  const scale = guard * (forge.master ? MASTERWORK.WEAR : 1) * (1 + QUALITY.POWER * (forgeLevel(forge) - 1)) * (1 + 0.03 * (forge.part.level - 1));
  if (trim) {
    // 걸치는 것은 옷보다 재료 특성이 조금만 듣는다.
    const half = forge.part.dur <= 0 ? 0.5 : 1, tough = (t.guard ?? 0) + (t.tough ?? 0) + (t.damage ?? 0) + (t.pierce ?? 0);
    return { cut: Math.min(0.15, (base * scale + 0.004 * tough) * half), move: 1 + Math.min(0.18, ((trim.move ?? 0) * scale + 0.01 * (t.speed ?? 0)) * half), rest: 0.15 * ((t.mend ?? 0) + (t.leech ?? 0)) * half, gather: Math.min(0.25, (trim.gather ?? 0) * scale * half) };
  }
  const cut = base * scale + 0.015 * ((t.guard ?? 0) + (t.tough ?? 0) + (t.damage ?? 0) + (t.pierce ?? 0));
  const spent = forge.part.dur <= 0;
  return { cut: Math.min(0.6, spent ? cut / 2 : cut), move: spent ? 1 : 1 + Math.min(0.12, 0.03 * (t.speed ?? 0)), rest: spent ? 0 : 0.5 * ((t.mend ?? 0) + (t.leech ?? 0)) };
}
/** 가방 속 옷 가운데 입은 것(가장 많이 막아 주는 것)의 칸. */
export function wornSlot(slots: readonly ItemStack[], climate: Climate | null = null): number {
  let best = -1, top = 0;
  slots.forEach((s, i) => {
    const w = PLAIN_CUT[s.id] === undefined ? null : wearFor(s);
    // 험한 지역에서는 그곳에 맞는 옷부터 입는다.
    const score = w ? w.cut + (climate ? wearShelter(s, climate) * 10 : 0) : 0;
    if (score > top) { top = score; best = i; }
  });
  return best;
}
/** 걸친 것(모자·장갑·신발마다 가장 좋은 것 하나)의 칸. */
export function trimSlots(slots: readonly ItemStack[]): number[] {
  const best = new Map<ItemId, [number, number]>();
  slots.forEach((s, i) => {
    if (!TRIMS[s.id]) return;
    const w = wearFor(s)!, score = w.cut + w.move + (w.gather ?? 0) + w.rest * 0.1;
    if (score > (best.get(s.id)?.[1] ?? 0)) best.set(s.id, [i, score]);
  });
  return [...best.values()].map(([i]) => i);
}
/** 입은 것과 걸친 것을 모두 더한 효과. */
export function wornTotal(slots: readonly ItemStack[], climate: Climate | null = null): Required<WearStats> {
  const all = [wornSlot(slots, climate), ...trimSlots(slots)].flatMap((i) => (i < 0 ? [] : [wearFor(slots[i]!)!]));
  return { cut: Math.min(0.68, 1 - all.reduce((left, w) => left * (1 - w.cut), 1)), move: all.reduce((m2, w) => m2 * w.move, 1), rest: all.reduce((sum, w) => sum + w.rest, 0), gather: all.reduce((sum, w) => sum + (w.gather ?? 0), 0) };
}
/** 입은 것과 걸친 것이 날씨를 막는 비율. 걸친 것은 조금씩만 보탠다. */
export function shelterTotal(slots: readonly ItemStack[], climate: Climate): number {
  const main = slots[wornSlot(slots, climate)];
  return Math.min(1, (main ? wearShelter(main, climate) : 0) + trimSlots(slots).reduce((sum, i) => sum + TRIM_SHELTER * wearShelter(slots[i]!, climate), 0));
}
/** 재료를 고르지 않고 만든 옛 옷은 정해진 재료로 본다. */
export const PLAIN_WEAR: Partial<Record<ItemId, readonly [ItemId, ItemId]>> = {
  [ItemId.HideArmor]: [ItemId.Hide, ItemId.Fiber], [ItemId.IronArmor]: [ItemId.IronIngot, ItemId.Hide], [ItemId.CoreArmor]: [ItemId.AlloyPlate, ItemId.Leather], [ItemId.Coat]: [ItemId.FireHide, ItemId.FrostHide],
};
/** 그 옷이 날씨를 막는 비율(0~1). 다 해지면 절반이다. */
export function wearShelter(stack: ItemStack, climate: Climate): number {
  const plain = PLAIN_WEAR[stack.id], forge = stack.forge;
  if (!plain && !TRIMS[stack.id]) return 0;
  const guard = shelterOf(forge?.part ? [...forge.mats, ...(forge.extra ? [forge.extra.id] : [])] : plain ?? [], climate, stack.id === ItemId.Coat ? 2 : 1) + modShelter(forge, climate);
  return Math.min(1, forge?.part && forge.part.dur <= 0 ? guard / 2 : guard);
}

/** 배낭이 늘려 주는 배율. */
export function packFor(forge: Forge | undefined): number {
  if (!forge) return TOOL_GEAR_FX.BACKPACK;
  return TOOL_GEAR_FX.BACKPACK + 0.4 * ((SHEETS[forge.mats[0]!]?.guard ?? 1) - 1) + 0.08 * (forgeLevel(forge) - 1) + ((BINDINGS[forge.mats[1]!]?.dur ?? 100) - 100) / 1000 + modBonus(forge, 'carry');
}

/** 먹으면 얻는 것. 재료와 레벨을 따른다. */
export function foodFor(stack: ItemStack): { fullness: number; buff?: FoodBuff; seconds: number } | undefined {
  const base = FOODS[stack.id], forge = stack.forge;
  if (!base) return undefined;
  const lv = forge ? forgeLevel(forge) : levelOf(stack);
  const heal = forge ? base.fullness - 12 + forge.mats.reduce((sum, id) => sum + (MEALS[id]?.heal ?? 6), 0) : base.fullness;
  const keep = forge ? Math.max(...forge.mats.map((id) => MEALS[id]?.keep ?? 1)) : 1;
  const up = (forge?.cook ?? 1) - 1;
  return { fullness: Math.round(heal * (1 + QUALITY.FOOD * (lv - 1)) * (1 + SKILL_FX.COOK_HEAL * up + (forge?.chef?.[1] ?? 0))), ...(base.buff ? { buff: base.buff } : {}), seconds: Math.round(SATIETY.BUFF_SECONDS * keep * (1 + QUALITY.BUFF * (lv - 1)) * (1 + SKILL_FX.COOK_KEEP * up + (forge?.chef?.[0] ?? 0))) };
}

/** 그 물건에서 실제로 듣는 특성만 적은 설명. 무기는 TRAIT_EFFECTS를 그대로 쓴다. */
const OTHER_EFFECTS: Partial<Record<CraftedKind, Partial<Record<Trait, string>>>> = {
  tool: { speed: '더 빨리 휘둘러요', damage: '더 세게 캐요', pierce: '더 세게 캐요', knock: '더 세게 캐요', crit: '가끔 하나 더 나와요' },
  wear: { guard: '덜 다쳐요', tough: '덜 다쳐요', damage: '덜 다쳐요', pierce: '덜 다쳐요', speed: '빨리 걸어요', mend: '쉴 때 더 빨리 나아요', leech: '쉴 때 더 빨리 나아요' },
};
export const traitEffect = (kind: CraftedKind, trait: Trait): string | undefined =>
  kind === 'weapon' || kind === 'arrow' ? (kind === 'arrow' && (trait === 'speed' || trait === 'guard' || trait === 'tough' || trait === 'damage') ? undefined : TRAIT_EFFECTS[trait]) : OTHER_EFFECTS[kind]?.[trait];

/** 특성 칸(제작 30)에 넣을 수 있는 재료인가. 그 물건에서 듣는 특성만 받는다. */
export const fitsExtra = (spec: CraftedSpec, id: ItemId): boolean => wearsOut(spec) && !!MATERIALS[id] && !!traitEffect(spec.kind, MATERIALS[id]!.trait);
export const extraCost = (id: ItemId): number => BLADES[id]?.cost ?? HAFTS[id]?.cost ?? BINDINGS[id]?.cost ?? 1;
