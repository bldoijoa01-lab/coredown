/**
 * 무기 특성. 부품 조합(crafted.ts)에 쓴 재료가 특성을 물려준다.
 * 같은 특성을 겹치면 강해진다. 값은 초안이다.
 */
import { ItemId, type Forge, type ItemStack } from '../items/itemTypes';
import { BLADES, HAFTS, MASTERY, PREP } from './crafted';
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

/** 재료가 주는 특성과 그 세기. cost는 안내서에 쓴다. */
const m = (trait: Trait, points = 1, cost = 1) => ({ trait, points, cost });
export const MATERIALS: Partial<Record<ItemId, { trait: Trait; points: number; cost: number }>> = {
  [ItemId.Wood]: m('speed', 1, 10), [ItemId.Stone]: m('knock', 1, 10), [ItemId.CopperOre]: m('fire', 1, 10),
  [ItemId.IronOre]: m('damage', 1, 10), [ItemId.RareOre]: m('pierce', 1, 10),
  [ItemId.FineWood]: m('speed', 1.5), [ItemId.FineStone]: m('knock', 1.5), [ItemId.FineCrystal]: m('fire', 1.5),
  [ItemId.FineIron]: m('damage', 1.5), [ItemId.FineTitanium]: m('pierce', 1.5),
  [ItemId.Crystal]: m('shock'), [ItemId.NestCrystal]: m('leech'),
  [ItemId.Carapace]: m('guard'), [ItemId.VenomSac]: m('poison'), [ItemId.BigBone]: m('knock'),
  [ItemId.Hide]: m('tough'), [ItemId.Meat]: m('mend'), [ItemId.Claw]: m('crit'), [ItemId.Fang]: m('crit'),
  [ItemId.ChargeHorn]: m('knock', 3), [ItemId.QueenSac]: m('poison', 2),
  [ItemId.StormFeather]: m('speed', 3), [ItemId.ColossusPlate]: m('guard', 3), [ItemId.MotherCore]: m('leech', 3),
};

export function traitPoints(forge: Forge | undefined): Partial<Record<Trait, number>> {
  const total: Partial<Record<Trait, number>> = {};
  forge?.mats.forEach((id, i) => {
    const mat = MATERIALS[id];
    if (mat) total[mat.trait] = (total[mat.trait] ?? 0) + mat.points * (forge.part && forge.part.prep & (1 << i) ? PREP.TRAIT : 1);
  });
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

export const combosOf = (forge: Forge | undefined): typeof COMBOS => {
  const t = traitPoints(forge);
  return COMBOS.filter((c) => c.traits.every((trait) => t[trait]));
};

/** '전기 III · 흡혈 · ✦번개불'처럼 읽는 특성 줄. */
export const forgeText = (forge: Forge | undefined): string =>
  [...(Object.entries(traitPoints(forge)) as [Trait, number][])
    .map(([trait, p]) => `${TRAIT_NAMES[trait]}${p >= 1.5 ? ` ${['II', 'III', 'IV', 'V'][Math.min(3, Math.round(p) - 2)] ?? 'II'}` : ''}`),
  ...combosOf(forge).map((c) => `✦${c.name}`)].join(' · ');

/** 들고 있을 때 받는 피해 배율(방어·질김). */
export function guardMultiplier(held: ItemStack, lowHp: boolean): number {
  const t = traitPoints(held.forge);
  const wall = combosOf(held.forge).some((c) => c.name === '철벽') ? 0.1 : 0;
  return Math.max(0.4, 1 - 0.07 * (t.guard ?? 0) - (lowHp ? 0.15 * (t.tough ?? 0) : 0) - wall);
}

/** 부품이 정하는 기본 성능. 옛 특성 무기(part 없음)는 그대로다. */
function withParts(base: WeaponDefinition, forge: Forge): WeaponDefinition {
  const part = forge.part;
  if (!part) return base;
  const head = BLADES[forge.mats[0]!], shaft = HAFTS[forge.mats[1]!];
  return {
    ...base,
    damage: Math.round(base.damage * (head?.damage ?? 1) * (part.prep & 1 ? PREP.DAMAGE : 1) * (1 + MASTERY.DAMAGE * (part.level - 1))),
    cooldown: base.cooldown * (shaft?.speed ?? 1) * (part.prep & 2 ? PREP.SPEED : 1),
    range: base.range + (shaft?.reach ?? 0) * (base.kind === 'ranged' ? 6 : 1),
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
  const damage = Math.round(base.damage * (1 + 0.12 * (t.damage ?? 0) + 0.05 * (t.pierce ?? 0) + (has.has('강타') ? 0.15 : 0)));
  const boost = has.has('역병불') ? 1.5 : 1, life = has.has('생명') ? 1.75 : 1;
  const onHit: OnHit = {
    ...(t.fire ? { burn: 1.5 * t.fire * boost } : {}),
    ...(t.poison ? { poison: 3 * t.poison * boost } : {}),
    ...(t.leech ? { leech: 2 * t.leech * life } : {}),
    ...(t.mend ? { mend: 6 * t.mend * life } : {}),
    ...(t.crit ? { crit: Math.min(0.6, 0.15 * t.crit) } : {}),
  };
  return {
    ...base,
    damage,
    cooldown: base.cooldown * Math.max(0.6, 1 - 0.08 * (t.speed ?? 0) - (has.has('날랜 쇠') ? 0.08 : 0)),
    knockback: base.knockback * (1 + 0.6 * (t.knock ?? 0)),
    armorPierce: base.armorPierce || !!t.pierce,
    ...(t.shock ? { chain: { targets: 1 + Math.floor(t.shock), radius: 3.5, damage: Math.max(1, Math.round(damage * 0.25 * t.shock)), ...(has.has('번개불') ? { burn: 2 } : {}) } } : {}),
    ...(Object.keys(onHit).length ? { onHit } : {}),
  };
}
