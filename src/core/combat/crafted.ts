/**
 * 재료를 골라 만드는 캐릭터 물건(2026-12-24 사용자 결정, 듀랑고처럼). 물건마다 조건 칸이 있고,
 * 조건에 맞는 재료라면 무엇이든 넣는다. 넣은 재료와 그 레벨이 성능·내구도·특성을 정한다. 값은 초안이다.
 */
import { ItemId, type Forge } from '../items/itemTypes';
import type { LevelCost } from '../items/materialLevel';
import type { CatId } from '../simulation/skillCats';

/** 칸이 바라는 성질. */
export type Prop = 'boss' | 'hard' | 'long' | 'string' | 'plate' | 'sheet' | 'food';
export const PROP_NAMES: Record<Prop, string> = {
  boss: '보스에게서 나온 것', hard: '단단하거나 날카로운 것', long: '긴 막대가 되는 것', string: '묶을 수 있는 것', plate: '단단하고 넓은 것', sheet: '질기고 넓은 것', food: '먹을 수 있는 것',
};
export type CraftedKind = 'weapon' | 'tool' | 'wear' | 'arrow' | 'food';
export type CraftedType = 'spear' | 'sword' | 'greatsword' | 'axe' | 'club' | 'bow' | 'pickaxe' | 'hatchet' | 'knife' | 'shovel' | 'wrench' | 'hammer'
  | 'crossbow' | 'beast_blade'
  | 'twin_blades' | 'halberd' | 'coat' | 'hat' | 'gloves' | 'shoes'
  | 'hide_armor' | 'armor' | 'core_armor' | 'backpack' | 'arrow' | 'pie' | 'lunchbox' | 'soup' | 'stew' | 'field_meal' | 'team_pot' | 'feast';

export interface PartSpec { readonly name: string; readonly prop: Prop; /** 재료를 몇 몫 쓰는지. */ readonly size: number }
export interface CraftedSpec {
  readonly id: CraftedType;
  readonly kind: CraftedKind;
  readonly item: ItemId;
  /** 쇠붙이를 넣으면 나오는 윗단계 도구. */
  readonly metal?: ItemId;
  readonly name: string;
  readonly parts: readonly PartSpec[];
  /** 없으면 어디서든 바로 만든다. 다만 쇠붙이 날은 제작소가 필요하다(`stationOf`). */
  readonly station?: 'workshop' | 'advanced' | 'elite';
  /** 만드는 데 필요한 스탯. 무기는 쓰는 데도 필요하다. */
  readonly need?: readonly [CatId, number];
  /** 만드는 데만 스탯이 필요하고 쓰는 것은 누구나 한다. */
  readonly anyone?: true;
  /** 만드는 시간(초). 없으면 제작대의 기본 시간. */
  readonly seconds?: number;
  readonly chips?: number;
  readonly count?: number;
  readonly extra?: readonly { readonly id: ItemId; readonly count: number }[];
  readonly desc: string;
}

const part = (name: string, prop: Prop, size = 1): PartSpec => ({ name, prop, size });
const cord = part('끈', 'string');
export const CRAFTED: readonly CraftedSpec[] = [
  { id: 'spear', kind: 'weapon', item: ItemId.WoodSpear, name: '창', parts: [part('날', 'hard'), part('자루', 'long'), cord], desc: '앞으로 길게 찔러요. 재빨라서 처음 쓰기 좋아요' },
  { id: 'axe', kind: 'weapon', item: ItemId.BattleAxe, name: '전투 도끼', parts: [part('도끼날', 'hard', 2), part('자루', 'long'), cord], station: 'workshop', need: ['melee', 5], desc: '앞을 세게 내려찍어요. 창보다 느린 대신 한 방이 아파요' },
  { id: 'club', kind: 'weapon', item: ItemId.Club, name: '둔기', parts: [part('머리', 'hard', 2), part('자루', 'long'), cord], station: 'workshop', desc: '맞은 적을 멀리 밀쳐요. 둘러싸였을 때 틈을 벌려요' },
  { id: 'bow', kind: 'weapon', item: ItemId.Bow, name: '활', parts: [part('장식', 'hard'), part('활대', 'long', 2), part('시위', 'string')], station: 'workshop', desc: '멀리서 화살을 쏴요. 가방에 화살이 있어야 해요' },
  { id: 'sword', kind: 'weapon', item: ItemId.IronSword, name: '검', parts: [part('검날', 'hard', 2), part('손잡이', 'long'), cord], station: 'workshop', seconds: 8, need: ['melee', 15], extra: [{ id: ItemId.NestCrystal, count: 1 }], desc: '앞의 적 여럿을 넓게 베어요' },
  { id: 'greatsword', kind: 'weapon', item: ItemId.GreatSword, name: '대검', parts: [part('검날', 'hard', 3), part('손잡이', 'long', 2), cord], station: 'workshop', seconds: 10, need: ['melee', 25], extra: [{ id: ItemId.BossHeart, count: 1 }], desc: '가장 무겁고 세요' },
  { id: 'twin_blades', kind: 'weapon', item: ItemId.TwinBlades, name: '쌍검', parts: [part('검날', 'hard', 2), part('손잡이', 'long'), cord], station: 'workshop', seconds: 10, need: ['melee', 35], extra: [{ id: ItemId.DarkHide, count: 2 }, { id: ItemId.NestCrystal, count: 1 }], desc: '짧지만 가장 빠르게 베어요' },
  { id: 'halberd', kind: 'weapon', item: ItemId.Halberd, name: '미늘창', parts: [part('도끼날', 'hard', 3), part('자루', 'long', 3), cord], station: 'workshop', seconds: 10, need: ['melee', 45], extra: [{ id: ItemId.DarkHide, count: 2 }, { id: ItemId.NestCrystal, count: 2 }], desc: '가장 길고 넓게 휩쓸어요' },
  { id: 'crossbow', kind: 'weapon', item: ItemId.Crossbow, name: '석궁', parts: [part('쇠뇌틀', 'hard', 2), part('활대', 'long', 2), part('시위', 'string', 2)], station: 'workshop', seconds: 10, need: ['ranged', 55], extra: [{ id: ItemId.FrostIron, count: 2 }, { id: ItemId.MechanicalPart, count: 3 }], desc: '느리지만 화살 하나가 줄지은 적을 꿰뚫어요' },
  { id: 'beast_blade', kind: 'weapon', item: ItemId.BeastBlade, name: '괴수검', parts: [part('날', 'boss'), part('손잡이', 'long', 2), cord], station: 'workshop', seconds: 10, need: ['smith', 55], anyone: true, extra: [{ id: ItemId.BossHeart, count: 1 }, { id: ItemId.NestCrystal, count: 2 }], desc: '넣은 보스의 힘이 깃들어요. 쓰는 것은 누구나 할 수 있어요' },
  { id: 'pickaxe', kind: 'tool', item: ItemId.StonePickaxe, metal: ItemId.IronPickaxe, name: '곡괭이', parts: [part('날', 'hard'), part('자루', 'long'), cord], desc: '바위와 광맥을 캐요' },
  { id: 'hatchet', kind: 'tool', item: ItemId.StoneAxe, metal: ItemId.IronAxe, name: '벌목 도끼', parts: [part('날', 'hard'), part('자루', 'long'), cord], desc: '나무를 베어 목재를 얻어요' },
  { id: 'knife', kind: 'tool', item: ItemId.StoneKnife, metal: ItemId.IronKnife, name: '칼', parts: [part('날', 'hard'), part('손잡이', 'long'), cord], desc: '사체에서 가죽·발톱·껍질을 발라내요' },
  { id: 'shovel', kind: 'tool', item: ItemId.StoneShovel, metal: ItemId.IronShovel, name: '삽', parts: [part('날', 'hard'), part('자루', 'long'), cord], desc: '높은 레벨의 섬유를 캐고 땅을 골라요' },
  { id: 'wrench', kind: 'tool', item: ItemId.StoneWrench, metal: ItemId.IronWrench, name: '렌치', parts: [part('머리', 'hard'), part('자루', 'long'), cord], desc: '다친 건물을 고쳐요' },
  { id: 'hammer', kind: 'tool', item: ItemId.StoneHammer, metal: ItemId.IronHammer, name: '작업 망치', parts: [part('머리', 'hard'), part('자루', 'long'), cord], desc: '가방에 있으면 제작대에서 더 높은 레벨의 재료로 무기와 도구를 만들어요' },
  { id: 'hide_armor', kind: 'wear', item: ItemId.HideArmor, name: '가죽옷', parts: [part('옷감', 'sheet', 2), cord], station: 'workshop', desc: '가방에 두면 덜 다쳐요' },
  { id: 'armor', kind: 'wear', item: ItemId.IronArmor, name: '갑옷', parts: [part('판', 'plate', 2), part('안감', 'sheet'), cord], station: 'workshop', seconds: 8, need: ['tailor', 15], extra: [{ id: ItemId.NestCrystal, count: 1 }], desc: '가방에 두면 훨씬 덜 다쳐요' },
  { id: 'core_armor', kind: 'wear', item: ItemId.CoreArmor, name: '핵 갑옷', parts: [part('판', 'plate', 3), part('안감', 'sheet', 2), cord], station: 'workshop', seconds: 10, need: ['tailor', 25], extra: [{ id: ItemId.BossHeart, count: 1 }], desc: '하루 한 번 쓰러지지 않게 버텨 줘요' },
  { id: 'coat', kind: 'wear', item: ItemId.Coat, name: '탐험복', parts: [part('겉감', 'sheet', 2), part('안감', 'sheet', 2), cord], station: 'workshop', seconds: 10, need: ['tailor', 50], extra: [{ id: ItemId.FrostHide, count: 2 }], desc: '안감도 겉감처럼 날씨를 막아요. 두 날씨를 함께 막을 수 있어요' },
  { id: 'hat', kind: 'wear', item: ItemId.Hat, name: '모자', parts: [part('겉감', 'sheet'), part('테', 'plate', 0.5), cord], station: 'workshop', seconds: 8, need: ['tailor', 35], extra: [{ id: ItemId.DarkHide, count: 1 }], desc: '옷 위에 써요. 덜 다치고 날씨도 조금 막아요' },
  { id: 'gloves', kind: 'wear', item: ItemId.Gloves, name: '장갑', parts: [part('가죽', 'sheet'), cord], station: 'workshop', seconds: 8, need: ['tailor', 35], extra: [{ id: ItemId.DarkHide, count: 1 }], desc: '옷과 함께 껴요. 더 빨리 캐요' },
  { id: 'shoes', kind: 'wear', item: ItemId.Shoes, name: '신발', parts: [part('가죽', 'sheet'), part('밑창', 'plate', 0.5), cord], station: 'workshop', seconds: 8, need: ['tailor', 40], extra: [{ id: ItemId.DarkHide, count: 2 }], desc: '옷과 함께 신어요. 더 빨리 걸어요' },
  { id: 'backpack', kind: 'wear', item: ItemId.Backpack, name: '원정 배낭', parts: [part('몸통', 'sheet', 2), part('어깨끈', 'string', 2)], station: 'workshop', seconds: 8, need: ['tailor', 10], chips: 1, extra: [{ id: ItemId.IronIngot, count: 4 }], desc: '멀리서 캔 것이 더 많아져요. 들고 좌클릭해 메요' },
  { id: 'arrow', kind: 'arrow', item: ItemId.Arrow, count: 10, name: '화살', parts: [part('촉', 'hard', 0.25), part('화살대', 'long', 0.25), part('깃', 'string', 0.25)], desc: '촉의 특성이 맞은 적에게 옮겨 가요' },
  { id: 'pie', kind: 'food', item: ItemId.MinerPie, name: '광부의 파이', parts: [part('반죽', 'food', 2), part('속', 'food')], desc: '한동안 빨리 캐요' },
  { id: 'lunchbox', kind: 'food', item: ItemId.Lunchbox, name: '개척자 도시락', parts: [part('밥', 'food', 2), part('반찬', 'food')], desc: '한동안 자주 구를 수 있어요' },
  { id: 'soup', kind: 'food', item: ItemId.HealSoup, name: '회복 수프', parts: [part('건더기', 'food', 2), part('국물', 'food')], desc: '안 맞는 동안 체력이 차올라요' },
  { id: 'field_meal', kind: 'food', item: ItemId.FieldMeal, name: '원정 도시락', parts: [part('밥', 'food', 2), part('반찬', 'food', 2)], need: ['cook', 20], desc: '금방 먹고, 한동안 빨리 걸어요' },
  { id: 'team_pot', kind: 'food', item: ItemId.TeamPot, name: '팀 냄비', parts: [part('건더기', 'food', 4), part('국물', 'food', 3)], need: ['cook', 35], desc: '내가 먹으면 4칸 안의 동료도 함께 먹어요' },
  { id: 'feast', kind: 'food', item: ItemId.Feast, name: '특식', parts: [part('주재료', 'food', 3), part('곁들임', 'food', 3), part('양념', 'food', 2)], need: ['cook', 50], desc: '가장 든든해요. 덜 다치고, 자주 구르고, 쉬면 빨리 나아요' },
  { id: 'stew', kind: 'food', item: ItemId.Stew, name: '버섯 스튜', parts: [part('건더기', 'food'), part('국물', 'food')], desc: '한동안 밤눈이 밝아져요' },
];

/** 날: 피해 배율. 자루: 휘두르는 간격 배율과 더 닿는 거리. 끈: 내구도. 판·옷감: 막아 주는 정도. cost는 한 몫에 드는 수. */
export interface Blade { readonly cost: number; readonly damage: number }
export interface Haft { readonly cost: number; readonly speed: number; readonly reach: number }
export interface Binding { readonly cost: number; readonly dur: number }
export interface Cover { readonly cost: number; readonly guard: number }
/** 음식 재료: 회복량과, 요리 효과가 이어지는 배율. */
export interface Meal { readonly cost: number; readonly heal: number; readonly keep: number }

const blade = (damage: number, cost = 1): Blade => ({ damage, cost });
const haft = (speed: number, reach = 0, cost = 1): Haft => ({ speed, reach, cost });
const binding = (dur: number, cost = 1): Binding => ({ dur, cost });
const cover = (guard: number, cost = 1): Cover => ({ guard, cost });
const meal = (heal: number, keep = 1): Meal => ({ heal, keep, cost: 1 });

export const BLADES: Partial<Record<ItemId, Blade>> = {
  [ItemId.Pebble]: blade(0.9, 2), [ItemId.Wood]: blade(0.85, 4), [ItemId.Stone]: blade(1, 4), [ItemId.SharpStone]: blade(1.15, 2), [ItemId.CopperOre]: blade(1.05, 8), [ItemId.IronOre]: blade(1.2, 8),
  [ItemId.Bronze]: blade(1.28, 3), [ItemId.SteelPlate]: blade(1.42, 3), [ItemId.IronIngot]: blade(1.3, 4), [ItemId.RareOre]: blade(1.35, 8), [ItemId.RareIngot]: blade(1.45, 4), [ItemId.AlloyPlate]: blade(1.5, 3), [ItemId.BlackIron]: blade(1.6, 3), [ItemId.BlackPlate]: blade(1.72, 2), [ItemId.FrostIron]: blade(1.8, 3), [ItemId.HeartStone]: blade(2, 3),
  [ItemId.Claw]: blade(1.2), [ItemId.Fang]: blade(1.2), [ItemId.Tusk]: blade(1.4), [ItemId.BigBone]: blade(1.15),
  [ItemId.Carapace]: blade(1.1), [ItemId.Crystal]: blade(1.15), [ItemId.NestCrystal]: blade(1.35),
  [ItemId.FineStone]: blade(1.15), [ItemId.FineCrystal]: blade(1.2), [ItemId.FineIron]: blade(1.4), [ItemId.FineTitanium]: blade(1.55),
  [ItemId.ChargeHorn]: blade(1.6), [ItemId.QueenSac]: blade(1.4), [ItemId.ColossusPlate]: blade(1.5), [ItemId.MotherCore]: blade(1.6),
};
export const HAFTS: Partial<Record<ItemId, Haft>> = {
  [ItemId.Twig]: haft(1.06, 0, 2), [ItemId.Wood]: haft(1, 0, 4), [ItemId.GlowWood]: haft(0.98, 0, 4), [ItemId.CrystalWood]: haft(1, 0.05, 4), [ItemId.Plank]: haft(0.92, 0.1, 2),
  [ItemId.FineWood]: haft(0.88, 0.1), [ItemId.BigBone]: haft(1.08, 0.3),
  [ItemId.IronIngot]: haft(1.05, 0.1, 4), [ItemId.RareIngot]: haft(0.95, 0.15, 4), [ItemId.Carapace]: haft(1.04, 0.1), [ItemId.StormFeather]: haft(0.75, 0.1),
};
export const BINDINGS: Partial<Record<ItemId, Binding>> = {
  [ItemId.Fiber]: binding(100, 2), [ItemId.Rope]: binding(150), [ItemId.Hide]: binding(170), [ItemId.FireHide]: binding(190), [ItemId.Leather]: binding(230), [ItemId.DarkHide]: binding(280), [ItemId.FrostHide]: binding(330), [ItemId.MagmaHide]: binding(380), [ItemId.Carapace]: binding(200), [ItemId.VenomSac]: binding(90),
  [ItemId.Meat]: binding(80), [ItemId.Crystal]: binding(110), [ItemId.NestCrystal]: binding(150), [ItemId.QueenSac]: binding(180),
  [ItemId.StormFeather]: binding(160), [ItemId.MotherCore]: binding(260),
};
export const PLATES: Partial<Record<ItemId, Cover>> = {
  [ItemId.Wood]: cover(0.6, 12), [ItemId.Stone]: cover(0.7, 12), [ItemId.BigBone]: cover(0.85, 2), [ItemId.Carapace]: cover(0.95, 2),
  [ItemId.IronIngot]: cover(1, 7), [ItemId.Bronze]: cover(1.05, 4), [ItemId.SteelPlate]: cover(1.18, 4), [ItemId.RareIngot]: cover(1.15, 5), [ItemId.AlloyPlate]: cover(1.25, 4), [ItemId.BlackIron]: cover(1.35, 3), [ItemId.BlackPlate]: cover(1.48, 2), [ItemId.FrostIron]: cover(1.52, 3), [ItemId.HeartStone]: cover(1.68, 3),
  [ItemId.FineStone]: cover(0.85, 2), [ItemId.FineIron]: cover(1.15, 2), [ItemId.FineTitanium]: cover(1.25, 2), [ItemId.ColossusPlate]: cover(1.5),
};
export const SHEETS: Partial<Record<ItemId, Cover>> = {
  [ItemId.Fiber]: cover(0.7, 10), [ItemId.Hide]: cover(1, 2), [ItemId.FireHide]: cover(1.15, 2), [ItemId.Leather]: cover(1.25, 2), [ItemId.DarkHide]: cover(1.38, 2), [ItemId.FrostHide]: cover(1.52, 2), [ItemId.MagmaHide]: cover(1.65, 2), [ItemId.Carapace]: cover(1.1, 2),
  [ItemId.VenomSac]: cover(0.8, 2), [ItemId.QueenSac]: cover(1.2), [ItemId.StormFeather]: cover(1.3),
};
export const MEALS: Partial<Record<ItemId, Meal>> = {
  [ItemId.Grain]: meal(6), [ItemId.Mushroom]: meal(6), [ItemId.Berry]: meal(8), [ItemId.Meat]: meal(8),
  [ItemId.RoastMeat]: meal(20), [ItemId.DriedMeat]: meal(10, 1.5), [ItemId.Herb]: meal(16),
};
/** 괴수검의 날: 보스마다 깃드는 힘이 다르다. 값은 초안이다. */
export interface BossEdge { readonly cost: number; readonly damage: number; readonly name: string; readonly effect: string; readonly pace?: number; readonly push?: number; readonly slow?: number; readonly pierce?: true; readonly poison?: number; readonly leech?: number; readonly reach?: number }
export const BOSS_EDGES: Partial<Record<ItemId, BossEdge>> = {
  [ItemId.ChargeHorn]: { cost: 1, damage: 1.25, push: 3, name: '돌진의 힘', effect: '피해 +25%, 적을 크게 날려요' },
  [ItemId.QueenSac]: { cost: 1, damage: 1, poison: 14, slow: 1.2, name: '여왕의 독', effect: '지독한 독으로 적을 중독시키고 늦춰요' },
  [ItemId.StormFeather]: { cost: 1, damage: 0.95, pace: 0.7, name: '폭풍의 날갯짓', effect: '훨씬 빨리 휘둘러요' },
  [ItemId.ColossusPlate]: { cost: 1, damage: 1.1, reach: 0.5, pierce: true, name: '거신의 무게', effect: '더 멀리 닿고 중장갑을 뚫어요' },
  [ItemId.MotherCore]: { cost: 1, damage: 1.1, leech: 5, name: '모체의 갈증', effect: '때릴 때마다 체력을 크게 회복해요' },
};
export const PROPS: Record<Prop, Partial<Record<ItemId, { readonly cost: number }>>> = {
  boss: BOSS_EDGES, hard: BLADES, long: HAFTS, string: BINDINGS, plate: PLATES, sheet: SHEETS, food: MEALS,
};
/** 넣으면 도구가 티타늄까지 캐는 쇠붙이. */
const METALS: ReadonlySet<ItemId> = new Set([ItemId.IronOre, ItemId.IronIngot, ItemId.Bronze, ItemId.SteelPlate, ItemId.BlackIron, ItemId.BlackPlate, ItemId.FrostIron, ItemId.HeartStone, ItemId.FineIron, ItemId.RareOre, ItemId.RareIngot, ItemId.FineTitanium, ItemId.AlloyPlate, ItemId.ColossusPlate, ItemId.ChargeHorn, ItemId.MotherCore]);

/** 예전에 만든 무기에 남아 있는 가공 비트의 효과. 새로 만들 때는 손질한 재료를 넣는다. */
export const PREP = { DAMAGE: 1.12, SPEED: 0.93, DUR: 1.3, COST: 1.5, TRAIT: 1.5 } as const;

/** 손질: 재료를 미리 다듬어 더 좋은 재료로 바꾼다. 레벨은 넣은 재료를 그대로 따른다. */
export interface ProcessSpec {
  readonly id: string; readonly name: string; readonly from: readonly ItemId[]; readonly cost: number; /** 함께 드는 재료. 아무 레벨이나 낮은 것부터 쓴다. */ readonly also?: readonly { readonly id: ItemId; readonly count: number }[]; readonly to: ItemId;
  readonly seconds: number; /** 필요한 가공(요리 손질은 요리) 해금의 레벨. */ readonly level: number; /** 요리의 해금으로 하는 손질. 없으면 가공. */ readonly skill?: 'cook'; readonly effect: string;
}
export const PROCESSES: readonly ProcessSpec[] = [
  { id: 'trim', name: '나무 다듬기', from: [ItemId.Wood, ItemId.GlowWood, ItemId.CrystalWood], cost: 2, to: ItemId.Plank, seconds: 2, level: 5, effect: '자루에 쓰면 더 빠르고 길어요' },
  { id: 'twist', name: '끈 꼬기', from: [ItemId.Fiber], cost: 3, to: ItemId.Rope, seconds: 2, level: 5, effect: '끈에 쓰면 오래가요' },
  { id: 'roast', name: '고기 굽기', from: [ItemId.Meat], cost: 1, to: ItemId.RoastMeat, seconds: 3, level: 1, skill: 'cook', effect: '그냥 먹어도 되고, 요리하면 많이 회복해요' },
  { id: 'grind', name: '돌 갈기', from: [ItemId.Stone], cost: 2, to: ItemId.SharpStone, seconds: 2, level: 10, effect: '날에 쓰면 더 아프고 날카로워요' },
  { id: 'dry', name: '고기 말리기', from: [ItemId.Meat], cost: 1, to: ItemId.DriedMeat, seconds: 5, level: 10, skill: 'cook', effect: '요리하면 효과가 오래가요' },
  { id: 'tan', name: '가죽 무두질', from: [ItemId.Hide], cost: 2, to: ItemId.Leather, seconds: 4, level: 15, effect: '끈·옷감에 쓰면 가장 질겨요' },
  { id: 'bronze', name: '청동 녹이기', from: [ItemId.CopperOre], cost: 3, also: [{ id: ItemId.TinOre, count: 1 }, { id: ItemId.Coal, count: 1 }], to: ItemId.Bronze, seconds: 5, level: 10, effect: '날에 쓰면 뜨겁고, 판에도 써요' },
  { id: 'steel', name: '강철 두드리기', from: [ItemId.IronIngot], cost: 2, also: [{ id: ItemId.Coal, count: 1 }], to: ItemId.SteelPlate, seconds: 6, level: 15, effect: '날과 판에 쓰면 철보다 강해요' },
  { id: 'blacksteel', name: '흑철 벼리기', from: [ItemId.BlackIron], cost: 2, also: [{ id: ItemId.Coal, count: 2 }], to: ItemId.BlackPlate, seconds: 8, level: 45, effect: '날과 판에 쓰면 흑철보다 강하고 덜 들어요' },
];
export const PROCESS_MAX = 20;
export const findProcess = (id: unknown): ProcessSpec | undefined => PROCESSES.find((p) => p.id === id);

/** 만든 사람의 제작 스탯이 주는 덤(statBoost 1마다). forge.part.level에는 1 + 그 덤을 적는다. */
export const MASTERY = { DAMAGE: 0.05, DUR: 0.1 } as const;
/** 걸작: 다 만들었을 때의 확률과 덤(피해·도구 힘, 내구, 특성, 옷). 값은 초안이다. */
export const MASTERWORK = { CHANCE: 0.2, POWER: 1.2, DUR: 1.5, TRAIT: 1.2, WEAR: 1.12 } as const;
/** 재료 레벨이 1 오를 때마다의 덤. */
export const QUALITY = { POWER: 0.08, DUR: 0.15, TRAIT: 0.1, FOOD: 0.12, BUFF: 0.15 } as const;

export function findCrafted(type: unknown): CraftedSpec | undefined {
  return CRAFTED.find((c) => c.id === type);
}
export const craftedByItem = (item: ItemId): CraftedSpec | undefined => CRAFTED.find((c) => c.item === item || c.metal === item);
export const craftedItem = (spec: CraftedSpec, mats: readonly ItemId[]): ItemId => (spec.metal !== undefined && METALS.has(mats[0]!) ? spec.metal : spec.item);
/** 만들고 고칠 때 필요한 제작대. 돌·나무·뼈로 만드는 창과 도구는 처음부터 어디서든 만든다. */
export const stationOf = (spec: CraftedSpec, mats: readonly ItemId[]): CraftedSpec['station'] =>
  spec.station ?? ((spec.kind === 'weapon' || spec.kind === 'tool') && METALS.has(mats[0]!) ? 'workshop' : undefined);
/** 제작대에서 두드려 만들어 작업 망치가 드는가. 옷은 망치 없이 짓는다. */
export const needsHammer = (spec: CraftedSpec, mats: readonly ItemId[]): boolean => !!stationOf(spec, mats) && (spec.kind === 'weapon' || spec.kind === 'tool');
/** 닳고 고칠 수 있는가. 화살·요리·배낭은 닳지 않는다. */
export const wearsOut = (spec: CraftedSpec): boolean => spec.kind === 'weapon' || spec.kind === 'tool' || (spec.kind === 'wear' && spec.id !== 'backpack');
export const fitsPart = (spec: CraftedSpec, i: number, id: ItemId): boolean => !!spec.parts[i] && !!PROPS[spec.parts[i]!.prop][id];
export const partCost = (p: PartSpec, id: ItemId): number => Math.max(1, Math.ceil((PROPS[p.prop][id]?.cost ?? 0) * p.size));

/** 만든 것의 레벨. 첫 칸(날·판·옷감)을 두 배로 친다. */
export function forgeLevel(forge: Forge | undefined): number {
  const lvs = forge?.lvs;
  if (!lvs?.length) return 1;
  return (lvs[0]! * 2 + lvs.slice(1).reduce((a, b) => a + b, 0)) / (lvs.length + 1);
}

/** lvs를 주면 칸마다 고른 레벨을 쓰고, 없으면 아무 레벨이나 센다. */
export function assembleCost(spec: CraftedSpec, mats: readonly ItemId[], lvs?: readonly number[], more?: LevelCost | null): LevelCost[] {
  const need = new Map<string, { id: ItemId; count: number; lv?: number }>();
  const add = (id: ItemId, count: number, lv?: number): void => {
    const key = `${id}:${lv ?? ''}`, old = need.get(key);
    if (old) old.count += count; else need.set(key, { id, count, ...(lv === undefined ? {} : { lv }) });
  };
  mats.forEach((id, i) => { if (fitsPart(spec, i, id)) add(id, partCost(spec.parts[i]!, id), lvs ? lvs[i] ?? 1 : undefined); });
  if (more) add(more.id, more.count, more.lv);
  for (const e of spec.extra ?? []) add(e.id, e.count);
  return [...need.values()];
}

export function durabilityOf(spec: CraftedSpec, forge: Pick<Forge, 'mats' | 'lvs'>, level: number): number {
  const at = spec.parts.findIndex((p) => p.prop === 'string');
  const base = BINDINGS[forge.mats[at]!]?.dur ?? 100;
  return Math.round(base * (1 + QUALITY.DUR * ((forge.lvs?.[at] ?? 1) - 1)) * (1 + MASTERY.DUR * (level - 1)));
}

/** 닳은 물건을 고치는 값: 첫 칸과 끈 재료를 만들 때의 절반. 레벨은 가리지 않는다. */
export function repairCost(spec: CraftedSpec, forge: Forge): { id: ItemId; count: number }[] {
  const need = new Map<ItemId, number>();
  spec.parts.forEach((p, i) => {
    const id = forge.mats[i]!;
    if ((i === 0 || p.prop === 'string') && PROPS[p.prop][id]) need.set(id, (need.get(id) ?? 0) + Math.max(1, Math.ceil(partCost(p, id) / 2)));
  });
  return [...need].map(([id, count]) => ({ id, count }));
}
