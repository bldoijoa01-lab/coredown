import { tileTools, toolLabel } from '../../core/simulation/gathering';
import { BAG } from '../../core/items/bag';
import {
  BENCH, MAX_LEVEL, FOCUSES, FOCUS_CHANGE_COST, RICH, FOCUS_KINDS, ADVANCEMENTS, BENCH_NAMES, BUILDINGS, CORE_UPGRADE_COSTS, openedByCore, CORE_LEVEL_LOCKS, DIRECT_BUILDINGS, ERA_LOCKS, RESEARCH, isParkedCard, isParkedItem, researchFor, ELEVATOR_COST, DEEP, LAKE, LORD_LOOT, HEART, KEEPER_LOOT, GATHER_FX, PET, PET_HELP, petFoodName, ANIMALS, type WildKind, SKILLS, WARDEN_LOOT, BALANCE, CraftingSystem, 
  ITEM_REGISTRY, ItemCategory, ItemId, CARD_IDS, CARDS, NAMED_RAIDS, ROCKET_STAGE_SPECS,
  RELICS, findRelic, SATIETY, FOODS, TileObjectType, WEAPON_CATALOG, getObjectDefinition, MODS, modText } from '../../core';
import { FARM } from '../../core/simulation/farming';
import { MATERIALS, TRAIT_NAMES } from '../../core/combat/forge';
import { BOOK, ENH, nodesOf, processNeed, unlockText } from '../../core/simulation/skillBook';
import { CATS, CAT_IDS, CAT_TOP } from '../../core/simulation/skillCats';
import { PLAYER_LEVEL, JOB_LEVEL } from '../../core/simulation/skills';
import { CRAFTED, MASTERWORK, PROCESSES, PROPS, PROP_NAMES, craftedByItem, type Prop } from '../../core/combat/crafted';
import { LEVEL_RINGS, SURFACE_TOP, TOP_LEVEL } from '../../core/items/materialLevel';
import { REGIONS } from '../../core/simulation/outposts';
import { TOOL_GEAR } from '../../core/simulation/tools';
import { POWER_USE, currentUses } from './materialHints';

/** 본문 한 줄. 문자열 사이에 다른 항목으로 가는 링크를 끼운다. */
export type Segment = string | { readonly text: string; readonly to: string };
export type Line = readonly Segment[];

export interface Entry {
  readonly id: string;
  readonly chapter: string;
  readonly title: string;
  readonly icon?: ItemId;
  readonly what: readonly Line[];
  readonly from: readonly Line[];
  readonly uses: readonly Line[];
  readonly tips: readonly Line[];
  /** 전설·수첩. lore 조건이 채워져야 읽힌다. */
  readonly legend?: { readonly lore: string; readonly text: string };
}

export const CHAPTERS = ['살아남기', '자원과 광물', '도구·무기', '전설 장비', '설비', '농사와 요리', '적과 습격', '원정지', '함선과 귀환', '첫 개척단의 수첩'] as const;
type Chapter = typeof CHAPTERS[number];

/** 제작소와 로켓은 따로 쓴 항목이 있으므로 그리로 보낸다. */
export const itemEntryId = (id: ItemId): string => id === ItemId.WorkbenchItem ? 'workshop' : id === ItemId.RocketPadItem ? 'rocket' : `item:${id}`;
const link = (id: ItemId): Segment => ({ text: ITEM_REGISTRY[id].displayName, to: itemEntryId(id) });
const goto = (to: string, text: string): Segment => ({ text, to });

/** "구리 주괴 6 · 돌 5" 꼴의 재료 목록. */
const cost = (list: readonly { id: ItemId; count?: number; need?: number }[]): Segment[] =>
  list.flatMap((c, i) => [...(i ? [' · '] : []), link(c.id), ` ${c.count ?? c.need}`]);

const recipes = new CraftingSystem().recipes;
const SMELT: readonly (readonly [ItemId, ItemId])[] = [
  [ItemId.IronOre, ItemId.IronIngot], [ItemId.RareOre, ItemId.RareIngot],
];

/** 제작·제련·채집 데이터에서 읽은 "어디서 얻나". */
function sourcesOf(id: ItemId): Line[] {
  const lines: Line[] = [];
  for (const type of Object.values(TileObjectType).filter((t): t is TileObjectType => typeof t === 'number')) {
    const def = getObjectDefinition(type);
    if (def.isPlayerBuilt || (def.primaryDrop !== id && def.secondaryDrop !== id)) continue;
    const need = tileTools(type, def.requiredToolTier, [{ id, count: 1 }])[0]!;
    lines.push([`채집: ${def.displayName} (${!need.tool || need.bare ? '맨손으로도 돼요' : `${toolLabel(need)}가 필요해요`})`]);
  }
  const spec = BUILDINGS.find((b) => b.item === id);
  if (spec) {
    const need = [spec.need ? `${unlockText('build', spec.need)}` : '', CORE_LEVEL_LOCKS[spec.id] ? `코어 Lv.${CORE_LEVEL_LOCKS[spec.id]}` : '', ERA_LOCKS[spec.id] ? `${ERA_LOCKS[spec.id]}시대` : '',
      spec.id === 'rocket' ? '5시대' : '', researchFor(spec.id) ? `${researchFor(spec.id)!.name} 연구` : ''].filter(Boolean).join('·');
    lines.push([`${DIRECT_BUILDINGS.has(spec.id) ? '가방 화면(C)' : BENCH_NAMES[spec.bench ?? 1]}에서 만들기${need ? ` (${need} 필요)` : ''}: `,
      ...cost(spec.cost), ...(spec.chips ? [` · 고대 칩 ${spec.chips}`] : [])]);
  }
  if (id === ItemId.MechanicalPart) lines.push(['연결된 조립기가 알아서 만들어요']);
  if (id === ItemId.AlloyPlate) lines.push(['‘첨단’ 시대부터 연결된 조립기가 만들어요 (철 주괴 2·티타늄 주괴 1)']);
  if (id === ItemId.Glass) lines.push(['연결된 용광로가 창고의 ', link(ItemId.Quartz), '으로 구워요']);
  for (const [ore, ingot] of SMELT) {
    if (ingot === id) lines.push(['연결된 ', goto(itemEntryId(ItemId.FurnaceItem), '용광로'), '가 창고의 ', link(ore), '을 구워요']);
  }
  for (const r of recipes.filter((r) => r.outputId === id)) {
    const place = r.station === 'elite' ? BENCH_NAMES[3] : r.station === 'advanced' ? BENCH_NAMES[2] : r.station ? BENCH_NAMES[1] : '가방 화면(C)';
    const need = r.requiredEra ? ` (${r.requiredEra}시대 필요)` : r.requiredCoreLevel ? ` (코어 Lv.${r.requiredCoreLevel} 필요)` : '';
    lines.push([`${place}에서 ${r.outputCount}개${need}: `, ...cost(r.ingredients), ...(r.chips ? [` · 고대 칩 ${r.chips}`] : [])]);
  }
  const made = craftedByItem(id);
  if (made) {
    const place = made.station === 'elite' ? BENCH_NAMES[3] : made.station === 'advanced' ? BENCH_NAMES[2] : made.station ? BENCH_NAMES[1] : '가방 화면(C)';
    lines.push([`${place}의 `, goto('forge', '골라 만들기'), `: ${made.parts.map((p) => p.name).join('·')} 재료를 골라요${made.need ? ` (${unlockText(...made.need)} 필요)` : ''}`, ...(made.extra ? [' · ', ...cost(made.extra)] : []), ...(made.chips ? [` · 고대 칩 ${made.chips}`] : [])]);
    if (made.metal === id) lines.push([`${made.parts[0]!.name}에 `, link(ItemId.IronOre), ' 같은 쇠붙이를 넣으면 이것이 돼요']);
  }
  for (const p of PROCESSES.filter((p) => p.to === id)) lines.push([`${BENCH_NAMES[1]}의 `, goto('prepare', '손질'), ` ‘${p.name}’: `, ...p.from.flatMap((f, i): Segment[] => [...(i ? [' 또는 '] : []), link(f)]), ` ${p.cost}개`, ...(p.also ?? []).flatMap((a): Segment[] => [' + ', link(a.id), ` ${a.count}개`]), `${p.level > 1 ? ` (${processNeed(p)})` : ''}`]);
  const relic = findRelic(id);
  if (relic) lines.push([`${RELIC_PLACES[relic.from]}에서 먼저 나와요. 만들 수 없고 월드마다 하나뿐이에요.`], [goto('relics', '전설 장비가 나오는 곳')]);
  for (const extra of EXTRA_SOURCES[id] ?? []) lines.push(extra);
  if (!lines.length) lines.push(['지금은 만들 수 없어요. 찾은 것은 그대로 쓸 수 있어요.']);
  return lines;
}

/** 예전 규칙에서 쓰던 재료. 아직 캘 수는 있지만 들어가는 곳이 없다. */
const UNUSED: ReadonlySet<ItemId> = new Set([ItemId.GrainSeed, ItemId.Spore]);

/** 이 아이템이 재료로 들어가는 곳. */
function usesOf(id: ItemId): Line[] {
  const has = (list: readonly { id: ItemId }[]): boolean => list.some((c) => c.id === id);
  const lines: Line[] = [];
  const now = currentUses(id);
  if (now.auto.length) lines.push([now.auto.join(' · ')]);
  if (now.build.length) lines.push([`짓기: ${now.build.join(' · ')}`]);
  if (now.research.length) lines.push([`연구: ${now.research.join(' · ')}`]);
  const made = [...new Set([...recipes.filter((r) => has(r.ingredients)).map((r) => r.outputId), ...CRAFTED.filter((c) => has(c.extra ?? [])).map((c) => c.item)])];
  if (made.length) lines.push(['재료로 만드는 것: ', ...made.flatMap((m, i) => [...(i ? [', '] : []), link(m)])]);
  if (has(ELEVATOR_COST)) lines.push([goto('site-underground', '지하 승강기'), ' 고치기']);
  const stages = ROCKET_STAGE_SPECS.filter((s) => has(s.ingredients)).map((s) => s.stage);
  if (stages.length) lines.push([goto('rocket', '탈출 로켓'), ` ${stages.join('·')}단계 조립`]);
  const forge = MATERIALS[id];
  const fits = (Object.keys(PROPS) as Prop[]).filter((p) => PROPS[p][id]);
  if (fits.length) lines.push([goto('forge', '골라 만들기'), `: ${fits.map((p) => PROP_NAMES[p]).join(', ')}${forge ? ` · 특성 ‘${TRAIT_NAMES[forge.trait]}’` : ''}`]);
  const mods = MODS.filter((x) => x.cost.some((c) => c.id === id));
  if (mods.length) lines.push([goto('modify', '개조'), `: ${mods.map((x) => x.name).join(', ')}`]);
  for (const p of PROCESSES.filter((p) => p.from.includes(id) || (p.also ?? []).some((a) => a.id === id))) lines.push([goto('prepare', '손질'), ` ‘${p.name}’ → `, link(p.to)]);
  if (!lines.length && UNUSED.has(id)) lines.push(['지금은 쓰는 곳이 없어요. 일부러 모으지 않아도 돼요.']);
  return lines;
}

const RELIC_PLACES = { hold: '화물칸·낮 사건·전초기지', old_chest: '지하 1층의 옛 광부 상자', nest: '대형 둥지' } as const;

const EXTRA_SOURCES: Partial<Record<ItemId, readonly Line[]>> = {
  [ItemId.MechanicalPart]: [['함선 잔해를 처음 열 때, 화물칸과 ', goto('wreck', '추락선'), ' 상자, ', goto('raid-siege', '공성 행렬'), ' 대장 처치']],
  [ItemId.NestCrystal]: [[goto('nest', '외계 둥지'), ' 파괴 (클수록 많이 나와요), ', goto('den', '괴수 굴'), '의 주인, 대습격 승리, 공성 대장']],
  [ItemId.BossHeart]: [['대습격을 이기면 창고에 1개 들어와요'], [goto('hive', '거대 둥지'), '의 여왕 잡기 (3시대부터)']],
  [ItemId.Hide]: [['풀뜯이·갈퀴늑대·독꼬리 사체를 칼로 채집']],
  [ItemId.FireHide]: [['화산의 불갈기 사체를 칼로 채집']],
  [ItemId.BlackIron]: [[goto('site-deep', '지하 2층 검은 굴'), '의 푸른 줄이 비치는 광맥. 채집 ‘흑철 캐기’를 배우고 쇠날 곡괭이로 캐요']],
  [ItemId.FrostIron]: [[goto('site-lake', '지하 3층 얼음 호수'), '의 하늘빛 광맥. 채집 ‘심층 광맥’을 배우고 쇠날 곡괭이로 캐요']],
  [ItemId.HeartStone]: [[goto('site-heart', '지하 4층 행성의 심장'), '의 붉게 달아오른 광맥. 채집 ‘전설 재료’를 배우고 쇠날 곡괭이로 캐요. 심장지기를 잡아도 나와요']],
  [ItemId.MagmaHide]: [[goto('site-heart', '지하 4층 행성의 심장'), '의 용암아귀 사체를 칼로 채집, 심장지기 잡기']],
  [ItemId.Tusk]: [[goto('site-lake', '지하 3층 얼음 호수'), '의 서리뿔 사체를 칼로 채집']],
  [ItemId.FrostHide]: [[goto('site-lake', '지하 3층 얼음 호수'), '의 서리뿔 사체를 칼로 채집, 호수 주인 잡기']],
  [ItemId.DarkHide]: [[goto('site-deep', '지하 2층 검은 굴'), '의 굴곰 사체를 칼로 채집, 굴 주인 잡기']],
  [ItemId.Meat]: [['들의 풀뜯이 사체를 채집']],
  [ItemId.Claw]: [['들의 갈퀴늑대 사체를 채집']],
  [ItemId.Fang]: [['갈퀴늑대·불갈기 사체에서 가끔']],
  [ItemId.ChargeHorn]: [['5번째 밤의 돌진 왕 사체를 우클릭해 채집']],
  [ItemId.QueenSac]: [['10번째 밤의 땅굴 여왕 사체를 우클릭해 채집']],
  [ItemId.StormFeather]: [['15번째 밤의 폭풍 날개 사체를 우클릭해 채집']],
  [ItemId.ColossusPlate]: [['20번째 밤의 철갑 거신 사체를 우클릭해 채집']],
  [ItemId.MotherCore]: [['25번째 밤의 모체 사체를 우클릭해 채집']],
  [ItemId.Carapace]: [['사람이 잡은 적의 사체를 우클릭해 채집']],
  [ItemId.VenomSac]: [['사람이 잡은 적의 사체를 우클릭해 채집']],
  [ItemId.BigBone]: [['사람이 잡은 적의 사체를 우클릭해 채집']],
  [ItemId.Twig]: [['채집: 나무에서 맨손으로 주워요']],
  [ItemId.Pebble]: [['채집: 바위에서 맨손으로 주워요']],
  [ItemId.FineWood]: [['캐다 보면 가끔 나와 창고에 들어와요']],
  [ItemId.FineStone]: [['캐다 보면 가끔 나와 창고에 들어와요']],
  [ItemId.FineCrystal]: [['캐다 보면 가끔 나와 창고에 들어와요']],
  [ItemId.FineIron]: [['캐다 보면 가끔 나와 창고에 들어와요']],
  [ItemId.FineTitanium]: [['캐다 보면 가끔 나와 창고에 들어와요']],
  [ItemId.Crystal]: [['밤에 노려진 전초기지를 곁에서 지키면 새벽에 창고로 들어와요'], ['결정 동굴의 광맥을 캐기 (2시대부터)']],
  [ItemId.RareOre]: [[goto('nest', '큰 외계 둥지'), ' 파괴']],
  [ItemId.BatteryItem]: [['함선 잔해 보상, 화물칸 상자']],
  [ItemId.GrainSeed]: [['야생 곡물을 거둘 때']],
  [ItemId.Spore]: [['야생 발광 버섯을 거둘 때']],
  [ItemId.Grain]: [[goto('farm', '텃밭'), '에서 재배']],
  [ItemId.Mushroom]: [[goto('farm', '텃밭'), '에서 재배']],
  [ItemId.CoreKit]: [['예전 배치의 월드에서만 시작할 때 받아요. 새 월드에서는 추락한 함선을 우클릭해 꺼낼 수 있어요']],
  [ItemId.ScannerModuleItem]: [['유적 단말기를 처음 조사하면 하나 받아요']],
};

/** 아이템마다 "무엇인가". 새 아이템을 추가하면 여기도 채워야 타입 검사를 통과한다. */
const ITEM_TEXT: Record<Exclude<ItemId, ItemId.None>, string> = {
  [ItemId.Herb]: '먹으면 상처가 낫고, 요리에 넣으면 더 든든해요. 농사 30부터 밭에서 키워요.',
  [ItemId.FieldMeal]: '금방 먹고, 5분 동안 빨리 걸어요.',
  [ItemId.TeamPot]: '내가 먹으면 4칸 안의 동료도 함께 낫고 덜 다쳐요.',
  [ItemId.Feast]: '가장 든든한 음식이에요. 덜 다치고, 자주 구르고, 쉬면 빨리 나아요.',
  [ItemId.MushroomBedItem]: '버섯만 키우는 밭이에요. 텃밭보다 빠르고 두 배로 거둬요.',
  [ItemId.BigGardenItem]: '텃밭 네 칸만큼 거두는 2×2 밭이에요.',
  [ItemId.Wood]: '가장 먼저 모으는 재료예요. 건축, 도구, 용광로와 발전기 연료로 써요.',
  [ItemId.GlowWood]: '스스로 빛나는 나무에서 얻는 목재예요.',
  [ItemId.CrystalWood]: '결정이 박힌 단단한 목재예요.',
  [ItemId.Fiber]: '풀과 덩굴에서 뽑는 섬유예요. 도구 자루를 묶어요.',
  [ItemId.Stone]: '암벽에서 캐는 기본 재료예요.',
  [ItemId.CopperOre]: '기지와 포탑 탄약에 쓰는 기본 자원이에요. 함선 바로 옆 붉은 광맥을 곡괭이로 캐요.',
  [ItemId.IronOre]: '제련하면 철 주괴가 돼요. 암석 지대에 있어요.',
  [ItemId.Twig]: '나무에서 맨손으로 꺾는 가지예요. 첫 도구의 자루로 써요.',
  [ItemId.Pebble]: '바위에서 맨손으로 줍는 돌이에요. 첫 도구의 날로 써요.',
  [ItemId.StoneKnife]: '사체에서 가죽·발톱·껍질·뼈를 발라내는 칼이에요. 가방에 있으면 돼요.',
  [ItemId.IronKnife]: '날에 쇠붙이를 넣은 칼이에요. 사체를 더 빨리 발라내요.',
  [ItemId.StoneHammer]: '제작대에서 무기와 도구를 두드리는 망치예요. 가방에 있으면 되고, 망치보다 한 단계 높은 재료까지 다뤄요.',
  [ItemId.IronHammer]: '머리에 쇠붙이를 넣은 작업 망치예요. 레벨은 넣은 재료를 따라요.',
  [ItemId.StonePickaxe]: '바위와 광석을 캐는 첫 도구예요. 가방에 있으면 돼요.',
  [ItemId.CopperPickaxe]: '철 광맥까지 캘 수 있는 곡괭이예요.',
  [ItemId.IronPickaxe]: '티타늄 광맥까지 캘 수 있는 곡괭이예요. 날에 쇠붙이를 넣어 만들어요.',
  [ItemId.WoodWallItem]: '가장 값싼 벽이에요. 적의 길을 늦춰요.',
  [ItemId.StoneWallItem]: '나무 벽보다 두 배 튼튼한 벽이에요.',
  [ItemId.WorkbenchItem]: '놓아 두면 곁에서 더 많은 것을 만들 수 있어요.',
  [ItemId.ChestItem]: '팀 누구나 여는 상자예요.',
  [ItemId.CoreKit]: '기지 코어를 세우는 장치예요.',
  [ItemId.TorchItem]: '전력 없이 주변을 밝혀요.',
  [ItemId.CopperIngot]: '전선·포탑에 쓰는 핵심 금속이에요.',
  [ItemId.IronIngot]: '상위 도구와 설비, 코어 성장에 쓰는 금속이에요.',
  [ItemId.BasicAmmo]: '예전 탄약이에요. 지금은 화살이 됐어요.',
  [ItemId.StoneAxe]: '나무에서 목재를 얻는 도끼예요. 가방에 있으면 돼요.',
  [ItemId.StoneShovel]: '높은 레벨의 섬유를 캐고 땅을 고르는 삽이에요.',
  [ItemId.StoneWrench]: '설비를 수리하고 회수해요. 들고 좌클릭하면 수리, 우클릭하면 회수예요.',
  [ItemId.CopperAxe]: '돌 도끼보다 빠른 도끼예요.',
  [ItemId.CopperShovel]: '돌 삽보다 빠른 삽이에요.',
  [ItemId.CopperWrench]: '돌 렌치보다 빨리 고치는 렌치예요.',
  [ItemId.IronAxe]: '가장 좋은 도끼예요.',
  [ItemId.WoodSpear]: '앞을 길게 찌르는 첫 무기예요.',
  [ItemId.BattleAxe]: '세게 내려찍는 도끼예요. 제작소에서 도끼날·자루·끈을 골라 만들어요.',
  [ItemId.Club]: '적을 멀리 밀치는 둔기예요. 제작소에서 머리·자루·끈을 골라 만들어요.',
  [ItemId.Bow]: '화살을 쏘는 활이에요. 제작소에서 장식·활대·시위를 골라 만들어요.',
  [ItemId.Arrow]: '활로 쏘는 화살이에요. C를 눌러 만들고, ‘골라 만들기’에서는 재료를 골라 더 아픈 화살을 만들어요. 가방에서 앞에 있는 것부터 쏴요.',
  [ItemId.CopperSword]: '앞을 넓게 베는 검이에요.',
  [ItemId.BoltRifle]: '예전 총이에요. 지금은 활이 됐어요.',
  [ItemId.FragGrenade]: '예전 폭탄이에요. 지금은 없어요.',
  [ItemId.Molotov]: '예전 폭탄이에요. 지금은 없어요.',
  [ItemId.FurnaceItem]: `광석을 주괴로 구워요. 목재 1개로 ${BALANCE.FURNACE_WOOD_FUEL_SMELTS}번, 석탄 1개로 ${BALANCE.FURNACE_WOOD_FUEL_SMELTS * 3}번 제련해요.`,
  [ItemId.TurretItem]: '가까운 적을 스스로 쏴요.',
  [ItemId.RelayItem]: '둘레 8칸의 설비를 코어와 이어요. 연결기를 따라가면 기지가 넓어져요.',
  [ItemId.GeneratorItem]: `목재를 태워 ${BALANCE.POWER_GENERATOR_WATTS}W를 만들어요.`,
  [ItemId.BatteryItem]: '남는 전력을 모았다가 모자랄 때 내줘요.',
  [ItemId.SolarPanelItem]: `낮에 ${BALANCE.POWER_SOLAR_DAY_WATTS}W를 만들어요. 밤에는 0이고 비가 오면 줄어요.`,
  [ItemId.OxygenTank]: '가방에 있으면 산소가 옅은 곳에서 훨씬 오래 버텨요.',
  [ItemId.OxygenGeneratorItem]: '주변에 산소를 채우는 설비예요.',
  [ItemId.FuseItem]: '전선이 과부하될 때 전선 대신 끊어져요.',
  [ItemId.NestCrystal]: '직접 싸워서 얻어요. 검·갑옷에 들어가요.',
  [ItemId.RareOre]: '제련하면 티타늄 주괴가 돼요.',
  [ItemId.RareIngot]: '코어 Lv3와 로켓에 쓰는 귀한 금속이에요.',
  [ItemId.GeothermalGeneratorItem]: `지열 간헐천 위에 놓으면 밤낮 없이 ${BALANCE.POWER_GEOTHERMAL_WATTS}W를 만들어요.`,
  [ItemId.ScannerModuleItem]: '코어에 달면 멀리 있는 둥지와 습격을 일찍 알아채요.',
  [ItemId.BarrierModuleItem]: '코어에 달면 방벽이 피해를 대신 받아요.',
  [ItemId.RepairDroneModuleItem]: '코어에 달면 드론이 설비를 스스로 고쳐요.',
  [ItemId.ArmoredConnectorItem]: '벽 속에 숨겨 잘 부서지지 않는 연결기예요. 들고 땅을 눌러 놓아요.',
  [ItemId.CannonItem]: '범위 공격 포탑이에요. 들고 땅을 눌러 놓아요. 좀비 떼에 강해요.',
  [ItemId.FrostTurretItem]: '적을 느리게 하는 포탑이에요. 들고 땅을 눌러 놓아요.',
  [ItemId.FlameTurretItem]: '짧은 거리에서 떼를 태우는 포탑이에요. 들고 땅을 눌러 놓아요.',
  [ItemId.SniperTurretItem]: '멀리서 대장과 중장갑을 뚫는 포탑이에요. 들고 땅을 눌러 놓아요.',
  [ItemId.AmmoFactoryItem]: '크리스탈로 기본탄만 천천히 만들어요. 같은 기지의 탄약고와 공장 모두 연결기가 닿아야 해요. 급한 기본탄과 특수탄은 제작소에서 만들어요.',
  [ItemId.AmmoDepot]: '본진과 각 전초기지에 하나씩 세워요. 연결된 포탑이 탄약을 공유해요. 최대 500발, 탄약이 없으면 기본 피해의 40%로 쏴요.',
  [ItemId.TurretRounds]: '제작소 곁에서 크리스탈 2개와 돌 1개로 20발을 만들어요. 탄약고를 열어 넣으세요.',
  [ItemId.PierceRounds]: '특수탄 연구 뒤 제작소에서 만들어요. 탄약고에 넣으면 포탑의 피해를 높여요.',
  [ItemId.FlameRounds]: '특수탄 연구 뒤 제작소에서 만들어요. 탄약고에 넣으면 적에게 불이 붙어요.',
  [ItemId.FrostRounds]: '특수탄 연구 뒤 제작소에서 만들어요. 탄약고에 넣으면 적이 느려져요.',
  [ItemId.AdvancedBenchItem]: '2단계 제작대예요. 들고 땅을 눌러 놓아요.',
  [ItemId.EliteBenchItem]: '3단계 제작대예요. 들고 땅을 눌러 놓아요.',
  [ItemId.AlloyPlate]: '첨단 시대의 조립기가 만드는 판이에요. 마지막 단계 건물과 장비에 써요.',
  [ItemId.MortarItem]: '멀리 뭉친 적을 폭격해요. 가까운 적과 좀비 새에는 약해요.',
  [ItemId.LaserItem]: '한 놈을 오래 지질수록 세져요. 보스에 강해요.',
  [ItemId.ShieldTowerItem]: '코어 둘레가 맞으면 잠깐 보호막을 쳐요. 연결기가 닿아야 해요.',
  [ItemId.Backpack]: '착용하면 가방이 20칸 늘고, 코어에서 30칸 넘게 나가 캔 것과 낮 사건 보상이 늘어요. 좋은 옷감일수록 많이 늘어요. 손에 들고 좌클릭해 착용해요.',
  [ItemId.Detector]: '착용하면 큰 지도(M)에 원정지와 낮 사건의 이름·거리가 보여요.',
  [ItemId.SignalBeacon]: '착용하면 H 키나 가방 화면에서 기지로 돌아와요. 2분마다 한 번이에요.',
  [ItemId.RocketBoots]: '착용하면 25% 빨리 걷고 구르기가 1.4배 멀리 가요.',
  [ItemId.GateItem]: '우리만 지나가는 문이에요. 벽 사이에 놓아요.',
  [ItemId.SpikeTrapItem]: '밟은 적이 다치는 함정이에요. 좀비 새는 안 밟아요.',
  [ItemId.StickyBogItem]: '밟은 적이 느려지는 늪이에요.',
  [ItemId.StoneThrowerItem]: '가까운 떼에 돌을 던지는 함정이에요. 연결기가 없어도 되고, 적은 밟고 지나가요.',
  [ItemId.SteelWallItem]: `체력 ${BALANCE.STEEL_WALL_MAX_HP}의 벽이에요. 강화 벽을 우클릭해 바꿀 수도 있어요.`,
  [ItemId.BlackIron]: '가장 깊은 곳의 쇠예요. 날과 판에서 어떤 쇠보다 강하고, 무기에는 ‘예리함’ 특성을 줘요.',
  [ItemId.DarkHide]: '굴곰의 두꺼운 가죽이에요. 쌍검·모자·장갑·신발에 꼭 들어가고, 옷에 넣으면 추위를 막고 무기에는 ‘흡혈’ 특성을 줘요.',
  [ItemId.BlackPlate]: '흑철을 석탄과 벼린 판이에요. 날과 판에 쓰면 흑철보다 강하고 덜 들어요. 전초기지를 강화할 때도 들어가요.',
  [ItemId.FrostIron]: '얼음 호수의 쇠예요. 심장석 다음으로 좋은 날과 판이고, 무기에는 급소를 노리는 ‘날카로움’ 특성을 줘요.',
  [ItemId.Tusk]: '서리뿔의 희고 단단한 상아예요. 무기에 상아 장식을 달거나 날로 써요.',
  [ItemId.FrostHide]: '서리뿔의 희고 두꺼운 가죽이에요. 추위를 다 막아요. 탐험복에 꼭 들어가요.',
  [ItemId.HeartStone]: '행성의 심장에서 자란 전설의 돌이에요. 가장 좋은 날과 판이고, 무기에는 센 ‘예리함’ 특성을 줘요.',
  [ItemId.MagmaHide]: '용암아귀의 식지 않는 가죽이에요. 가장 질기고 더위를 다 막아요.',
  [ItemId.Crossbow]: '느리지만 아주 센 활이에요. 화살 하나가 줄지은 적을 꿰뚫고 중장갑도 뚫어요. 원거리 ‘석궁’을 배워야 써요.',
  [ItemId.BeastBlade]: '보스의 부위를 날로 쓴 검이에요. 어느 보스의 것인지에 따라 다른 힘이 깃들어요. 만드는 데만 무기·도구 ‘보스 무기’가 필요하고 누구나 써요.',
  [ItemId.GreatWallItem]: `체력 ${BALANCE.GREAT_WALL_MAX_HP}의 2×2 방벽이에요. 네 칸이 한 덩어리라 한꺼번에 무너지거나 한꺼번에 버텨요.`,
  [ItemId.Halberd]: '긴 자루에 도끼날을 단 무기예요. 가장 멀리, 가장 넓게 휩쓸어요. 근접전 ‘미늘창’을 배워야 써요.',
  [ItemId.Coat]: '안감도 겉감처럼 날씨를 온전히 막아요. 불가죽과 서리 가죽을 함께 쓰면 더위와 추위를 모두 막아요.',
  [ItemId.SteamTurretItem]: '가까운 앞쪽에 뜨거운 김을 뿜어 한꺼번에 밀쳐요. 중장갑도 뚫고 탄약을 안 먹어요.',
  [ItemId.TwinBlades]: '양손의 짧은 검이에요. 가장 빠르지만 가까이 붙어야 해요. 근접전 ‘쌍검’을 배워야 써요.',
  [ItemId.Hat]: '옷 위에 쓰는 모자예요. 가방에 있으면 덜 다치고 날씨도 조금 막아요.',
  [ItemId.Gloves]: '가방에 있으면 더 빨리 캐요. 옷과 함께 껴요.',
  [ItemId.Shoes]: '가방에 있으면 더 빨리 걸어요. 옷과 함께 신어요.',
  [ItemId.RepairTowerItem]: '둘레의 다친 건물을 아주 천천히 고쳐요. 연결기가 닿아야 해요.',
  [ItemId.WatchTowerItem]: '습격을 일찍 알리고 둘레 포탑의 사거리를 늘려요. 연결기가 닿아야 해요.',
  [ItemId.OutpostItem]: '먼 지역에 놓으면 새 기지가 돼요. 코어에서 40칸 넘게 떨어져야 해요.',
  [ItemId.GathererItem]: '나무나 바위 2칸 안에 지으면 목재·돌이 팀 창고로 들어와요. 연결기로 코어까지 이어야 해요.',
  [ItemId.BossHeart]: '대습격이나 거대 둥지 여왕에게서 얻는 심장이에요. 3단계 장비와 로켓 엔진에 들어가요.',
  [ItemId.Hide]: '동물에게서 채집해요. 옷과 끈에 써요.',
  [ItemId.FireHide]: '화산의 불갈기에게서 채집해요. 질긴 옷감과 끈이에요. 옷에 넣으면 더위를 막고, 무기에는 ‘뜨거움’ 특성을 줘요.',
  [ItemId.Meat]: '풀뜯이에게서 채집해요. 구워 먹거나 요리에 넣어요.',
  [ItemId.HideArmor]: '가방에 있으면 덜 다쳐요. 1시대부터 만들 수 있는 옷이에요.',
  [ItemId.Plank]: '손질한 나무예요. 자루에 쓰면 더 빠르고 길어요.',
  [ItemId.SharpStone]: '날을 세운 돌이에요. 날에 쓰면 더 아파요.',
  [ItemId.Rope]: '섬유를 꼬아 만든 끈이에요. 오래가요.',
  [ItemId.Leather]: '부드럽고 질긴 가죽이에요. 옷감과 끈에 가장 좋아요.',
  [ItemId.RoastMeat]: '그냥 먹어도 되고, 요리에 넣으면 많이 회복해요.',
  [ItemId.DriedMeat]: '오래 두고 먹는 고기예요. 요리에 넣으면 효과가 오래가요.',
  [ItemId.Claw]: '갈퀴늑대에게서 채집해요. 무기에 ‘날카로움’ 특성을 줘요.',
  [ItemId.Fang]: '갈퀴늑대나 불갈기에게서 가끔 나와요. 무기에 ‘날카로움’ 특성을 줘요.',
  [ItemId.ChargeHorn]: '돌진 왕에게서 채집해요. 무기에 ‘밀치기’ 특성을 줘요.',
  [ItemId.QueenSac]: '땅굴 여왕에게서 채집해요. 무기에 강한 ‘독’ 특성을 줘요.',
  [ItemId.StormFeather]: '폭풍 날개에게서 채집해요. 무기에 아주 강한 ‘가벼움’ 특성을 줘요.',
  [ItemId.ColossusPlate]: '철갑 거신에게서 채집해요. 무기에 강한 ‘방어’ 특성을 줘요.',
  [ItemId.MotherCore]: '모체에게서 채집해요. 무기에 강한 ‘흡혈’ 특성을 줘요.',
  [ItemId.Carapace]: '사람이 잡은 좀비나 바위등에게서 채집해요. 좀비 몸에 돋은 딱지예요. 옷에 넣으면 독기를 막고, 무기에는 ‘방어’ 특성을 줘요.',
  [ItemId.VenomSac]: '좀비에게서 가끔, 버섯 좀비와 독꼬리에게서 늘 나와요. 옷감으로 넣으면 독기를 막고, 무기에는 ‘독’ 특성을 줘요.',
  [ItemId.BigBone]: '중장갑 좀비와 공성 대장에게서 채집해요. 무기에 ‘묵직함’ 특성을 줘요.',
  [ItemId.FineWood]: '나무를 채집하다 보면 가끔 나와요. 더 강한 ‘가벼움’ 특성이에요.',
  [ItemId.FineStone]: '바위를 채집하다 보면 가끔 나와요. 더 강한 ‘묵직함’ 특성이에요.',
  [ItemId.FineCrystal]: '크리스탈을 채집하다 보면 가끔 나와요. 더 강한 ‘뜨거움’ 특성이에요.',
  [ItemId.FineIron]: '철 광맥을 채집하다 보면 가끔 나와요. 더 강한 ‘단단함’ 특성이에요.',
  [ItemId.FineTitanium]: '티타늄 광맥을 채집하다 보면 가끔 나와요. 더 강한 ‘예리함’ 특성이에요.',
  [ItemId.Crystal]: '전초기지를 지키거나 결정 동굴에서 얻어요. 로켓 연료와 무기의 ‘전기’ 특성에 들어가요.',
  [ItemId.MechanicalPart]: '고급 설비와 로켓에 들어가는 부품이에요.',
  [ItemId.RocketPadItem]: '행성을 떠나는 로켓의 발사대예요.',
  [ItemId.AssemblerItem]: '옆 상자의 재료로 물건을 자동 생산해요.',
  [ItemId.ResearchStationItem]: '재료를 써서 새 기술을 해금해요.',
  [ItemId.ReinforcedWallItem]: `체력 ${BALANCE.REINFORCED_WALL_MAX_HP}의 튼튼한 벽이에요.`,
  [ItemId.ElectricLampItem]: '전력으로 넓게 밝히는 조명이에요.',
  [ItemId.VibrationSensorItem]: '땅속으로 오는 땅굴 좀비를 느리게 하고 끌어내요.',
  [ItemId.DecoyBeaconItem]: '불빛 좀비를 대신 끌어들여요.',
  [ItemId.Shotgun]: '예전 총이에요. 지금은 활이 됐어요.',
  [ItemId.ShotgunAmmo]: '예전 탄약이에요. 지금은 화살이 됐어요.',
  [ItemId.ShockMine]: '예전 지뢰예요. 지금은 없어요.',
  [ItemId.IronSword]: '앞을 넓게 베는 검이에요. 근접전 ‘검’을 배우면 제작소에서 날·손잡이·끈을 골라 만들어요.',
  [ItemId.GreatSword]: '가장 강한 검이에요. 맞은 적을 멀리 밀쳐요.',
  [ItemId.PierceRifle]: '예전 총이에요. 지금은 활이 됐어요.',
  [ItemId.IronArmor]: '가방에 있으면 받는 피해가 줄어요. 판과 안감이 좋을수록 많이 막아요. 옷은 겹치지 않아요.',
  [ItemId.CoreArmor]: '가방에 있으면 피해가 많이 줄고, 하루에 한 번은 쓰러지지 않아요.',
  [ItemId.IronShovel]: '가장 좋은 삽이에요.',
  [ItemId.IronWrench]: '가장 빨리 고치는 렌치예요.',
  [ItemId.PowerSwitchItem]: '우클릭으로 그 아래 가지의 전력을 끊고 이어요.',
  [ItemId.ElectricFenceItem]: '연결기가 닿으면 닿은 적을 감전시키고 늦춰요.',
  [ItemId.DischargeCoilItem]: '연결기가 닿으면 주변에 큰 전기를 뿜어요. 아군도 맞아요.',
  [ItemId.PlanterItem]: '씨앗이나 포자를 심는 밭이에요. 전력이 필요 없어요.',
  [ItemId.GrainSeed]: '텃밭에 심으면 곡물이 돼요.',
  [ItemId.Spore]: '텃밭에 심으면 발광 버섯이 돼요.',
  [ItemId.Grain]: '빵과 요리의 재료예요.',
  [ItemId.Mushroom]: '밤에도 자라는 버섯이에요. 스튜와 요리에 써요.',
  [ItemId.Berry]: '따서 바로 먹는 열매예요.',
  [ItemId.Bread]: '체력을 회복하는 빵이에요.',
  [ItemId.Stew]: '먹으면 5분 동안 밤눈이 밝아져요.',
  [ItemId.GrowTrayItem]: '텃밭보다 30% 빠른 재배판이에요. 전력이 필요해요.',
  [ItemId.CookTableItem]: '더 좋은 요리를 만드는 곳이에요.',
  [ItemId.MinerPie]: '먹으면 5분 동안 채굴이 15% 빨라져요.',
  [ItemId.Lunchbox]: '먹으면 5분 동안 구르기 대기가 25% 줄어요.',
  [ItemId.HealSoup]: '먹으면 5분 동안 안 맞을 때 체력이 차올라요.',
  [ItemId.PotItem]: '땅에 놓고 4명까지 한 번씩 먹어요. 받는 피해가 10% 줄어요.',
  [ItemId.Coal]: '암석 지대의 검은 광맥에서 캐요. 제작소 ‘손질’에서 청동과 강철을 만들 때 들어가요.',
  [ItemId.TinOre]: '암석 지대에서 캐는 광석이에요. 크리스탈과 섞어 청동을 만들어요.',
  [ItemId.Quartz]: '암석 지대에서 캐는 맑은 광물이에요. 유리의 재료예요.',
  [ItemId.Bronze]: '크리스탈·주석·석탄으로 만드는 합금이에요. 날에 넣으면 ‘뜨거움’ 특성을 줘요.',
  [ItemId.SteelPlate]: '철 주괴를 석탄으로 단련한 판이에요. 날과 갑옷 판에 넣으면 철보다 강해요.',
  [ItemId.Glass]: '석영을 구워 만든 유리예요.',
  [ItemId.AlloyFurnaceItem]: '곁에서 청동 합금과 강철판을 만드는 설비예요.',
  [ItemId.MinerItem]: '일반 광맥 바로 옆에 놓고 기지에 이으면 기본 5초마다 Lv1 광석을 1개 캐요. 티타늄은 직접 캐고, 전초기지에서 캔 광석은 그곳에 먼저 쌓여요.',
  [ItemId.PipeItem]: '자동 채굴기에서 상자까지 광물을 옮겨요.',
  [ItemId.GlassWallItem]: '창이 달린 벽이에요.',
  [ItemId.BronzePickaxe]: '청동으로 만든 곡괭이예요.',
  [ItemId.MinerHelmet]: '가방에 있으면 주위가 밝아져요.',
  [ItemId.StormSpear]: '끝에서 번개가 치는 창이에요.',
  [ItemId.FrostBlade]: '날에 서리가 낀 검이에요.',
  [ItemId.BurstRifle]: '터지는 화살을 쏘는 활이에요.',
  [ItemId.ResonantPickaxe]: '바위를 울려 깨는 곡괭이예요.',
  [ItemId.JetBoots]: '발바닥에서 불을 뿜는 신발이에요.',
  [ItemId.SporeMask]: '이끼가 숨을 걸러 주는 방독면이에요.',
  [ItemId.GuardianHeart]: '멈추지 않는 기계 심장이에요.',
  [ItemId.SwiftGloves]: '손이 저절로 움직이는 장갑이에요.',
};

/** 전설이 붙는 아이템. 값은 [열리는 조건, 전설]. */
const ITEM_LEGEND: Partial<Record<ItemId, readonly [string, string]>> = {
  [ItemId.Wood]: ['wood', '베어도 다시 자라는 것은 나무가 서로 뿌리를 나눠 쓰기 때문이라고 한다.'],
  [ItemId.Fiber]: ['fiber', '첫 개척단은 마지막 밧줄을 여기에 묶어 두고 떠났다고 한다.'],
  [ItemId.Stone]: ['stone', '오래된 돌에는 누군가 손톱으로 새긴 날짜가 있다고 한다.'],
  [ItemId.CopperOre]: ['copper', '붉은 빛을 처음 찾은 자는 길을 잃지 않는다고 한다.'],
  [ItemId.IronOre]: ['iron', '철맥은 무너진 옛 배의 뼈라는 말이 있다.'],
  [ItemId.Coal]: ['coal', '폐광의 석탄은 아직 따뜻하다고 한다.'],
  [ItemId.TinOre]: ['tin', '주석이 우는 소리를 들으면 벽을 살피라고 했다.'],
  [ItemId.Quartz]: ['quartz', '석영에 비친 얼굴은 하루 늦게 웃는다고 전해진다.'],
  [ItemId.RareOre]: ['rare', '어둠 속에서만 제 색을 낸다고 한다.'],
  [ItemId.NestCrystal]: ['crystal', '둥지의 심장이며, 밤이면 희미하게 뛴다고 한다.'],
  [ItemId.StoneWrench]: ['wrench', '첫 정비공의 렌치는 고친 것의 이름을 모두 기억했다고 한다.'],
  [ItemId.WorkbenchItem]: ['workbench', '첫 개척단의 제작소에는 다음 사람을 위한 자리가 늘 비어 있었다고 한다.'],
  [ItemId.FurnaceItem]: ['furnace', '불이 꺼지지 않는 화덕 곁에서는 악몽을 꾸지 않는다고 한다.'],
  [ItemId.GeothermalGeneratorItem]: ['geothermal', '지열 균열은 행성의 숨구멍이라고 전해진다.'],
  [ItemId.PowerSwitchItem]: ['switch', '불을 끌 줄 아는 자가 가장 오래 살았다고 한다.'],
  [ItemId.DecoyBeaconItem]: ['decoy', '미끼에 먼저 인사를 하면 잘 속아 준다는 미신이 있다.'],
  [ItemId.Grain]: ['grain', '첫 개척단이 가져온 씨앗이 이 땅에서 모양을 바꾼 것이라 한다.'],
  [ItemId.Mushroom]: ['mushroom', '길 잃은 대원의 발자국에서 처음 피었다고 전해진다.'],
  [ItemId.Stew]: ['stew', '이것을 먹은 밤에는 먼 곳의 불빛이 하나 더 보인다고 한다.'],
  [ItemId.PotItem]: ['pot', '함께 먹은 팀은 한 명도 빠지지 않고 아침을 맞았다고 한다.'],
};

const FARM_ITEMS = new Set<ItemId>([ItemId.PlanterItem, ItemId.GrainSeed, ItemId.Spore, ItemId.Grain, ItemId.Mushroom,
  ItemId.GrowTrayItem, ItemId.CookTableItem, ItemId.PotItem]);
const RESOURCE_ITEMS = new Set<ItemId>([ItemId.Bronze, ItemId.SteelPlate, ItemId.AlloyPlate, ItemId.Glass, ItemId.CopperIngot, ItemId.IronIngot, ItemId.RareIngot, ItemId.NestCrystal, ItemId.MechanicalPart,
  ItemId.Carapace, ItemId.VenomSac, ItemId.BigBone, ItemId.Tusk, ItemId.FineWood, ItemId.FineStone, ItemId.FineCrystal, ItemId.FineIron, ItemId.FineTitanium, ItemId.ChargeHorn, ItemId.QueenSac, ItemId.StormFeather, ItemId.ColossusPlate, ItemId.MotherCore, ItemId.Hide, ItemId.FireHide, ItemId.BlackIron, ItemId.BlackPlate, ItemId.FrostIron, ItemId.FrostHide, ItemId.HeartStone, ItemId.MagmaHide, ItemId.DarkHide, ItemId.Meat, ItemId.Claw, ItemId.Fang]);

function chapterOf(id: ItemId): Chapter {
  const { category } = ITEM_REGISTRY[id];
  if (findRelic(id)) return '전설 장비';
  if (FARM_ITEMS.has(id) || category === ItemCategory.Food) return '농사와 요리';
  if (RESOURCE_ITEMS.has(id) || category === ItemCategory.Resource) return '자원과 광물';
  if (category === ItemCategory.Tool || category === ItemCategory.Weapon || category === ItemCategory.Ammo) return '도구·무기';
  return '설비';
}

function itemTips(id: ItemId): Line[] {
  const tips: Line[] = [];
  const relic = findRelic(id);
  if (relic) tips.push([relic.effect]);
  const weapon = WEAPON_CATALOG.find((w) => w.itemId === id);
  if (weapon) tips.push([`피해 ${weapon.damage}${weapon.pelletCount ? `×${weapon.pelletCount}` : ''}${weapon.blastRadius ? ` · 폭발 반경 ${weapon.blastRadius}` : ''}`]);
  const food = FOODS[id];
  if (food) tips.push([`체력 +${food.fullness}. 손에 들고 좌클릭을 눌러 1.5초 동안 먹어요. 맞으면 끊겨요.`]);
  return tips;
}

interface TopicInit {
  what: Line[]; from?: Line[]; uses?: Line[]; tips?: Line[]; legend?: readonly [string, string]; icon?: ItemId;
}
const topic = (chapter: Chapter, id: string, title: string, t: TopicInit): Entry => ({
  id, chapter, title, icon: t.icon, what: t.what, from: t.from ?? [], uses: t.uses ?? [], tips: t.tips ?? [],
  legend: t.legend ? { lore: t.legend[0], text: t.legend[1] } : undefined,
});
/** 새 월드에서 그 습격을 처음 만나는 밤. */
const RAID_NIGHTS: Partial<Record<keyof typeof NAMED_RAIDS, string>> = { rush: '둘', tunnel: '셋', blackout: '넷', siege: '다섯' };
const raid = (type: keyof typeof NAMED_RAIDS, legend: string): Entry => topic('적과 습격', `raid-${type}`, NAMED_RAIDS[type].name, {
  what: [[NAMED_RAIDS[type].hint], [RAID_NIGHTS[type] ? `${RAID_NIGHTS[type]}째 밤에 처음 와요.` : '여섯째 밤부터 와요. 처음 만나면 규모가 작아요.']],
  legend: [`raid-${type}`, legend],
});
/** 설계 9-6의 수첩. [쓴 사람, 열리는 때, 내용]. */
const LATER = '아직 갈 수 없는 곳';
const unlockList = (pick: (b: (typeof BUILDINGS)[number]) => boolean): string => BUILDINGS.filter(pick).map((b) => b.name).join('·');

const NOTEBOOK: readonly (readonly [string, string, string])[] = [
  ['한서', '처음부터', '"다섯 명 모두 살았다. 세 번 세었다."'],
  ['미르', '첫 용광로', '"발전기 \'뚱이\'가 기침을 한다. 연료를 뺐는데도."'],
  ['솔', '첫 수확', '"첫 싹이 텄다. 심지 않은 칸에서."'],
  ['윤', '첫 습격을 막은 뒤', '"밤의 잡음에 박자가 있다. 셋, 하나, 셋."'],
  ['한서', '추락한 화물칸', '"벽 안쪽에 발자국이 있다. 바깥에는 없다."'],
  ['솔', '첫 전초기지', '"그릇이 여섯 개 비어 있었다. 모두 배불렀다고 했다."'],
  ['타오', '승강기 발견', '"돌이 대답했다. 내 목소리였다."'],
  ['미르', '지하 입구', '"승강기에 탄 건 둘인데, 무게는 셋이다."'],
  ['타오', LATER, '"결정이 내일 내가 할 말을 먼저 했다."'],
  ['윤', LATER, '"박자를 풀었다. 부르는 게 아니다. 세고 있다."'],
  ['한서', LATER, '"타오가 문을 두드린다. 타오는 내 옆에서 자고 있다."'],
  ['미르', LATER, '"배는 고쳤다. 타기 전에 서로를 확인해라. 꼭 수를 세라."'],
  ['이름 없음', '이륙에 성공한 뒤', '마지막 쪽에 이름이 적혀 있다. 그 아래에 이름이 하나 더 있다.'],
];

Object.assign(ITEM_TEXT, {
  [ItemId.Wood]: '가장 먼저 모으는 재료예요. 건물과 도구에 써요.',
  [ItemId.TorchItem]: '주변을 밝혀요.',
  [ItemId.RelayItem]: '둘레 8칸의 설비를 코어와 이어요.',
  [ItemId.ElectricLampItem]: '넓게 밝히는 조명이에요.',
  [ItemId.ElectricFenceItem]: '닿은 적을 감전시켜요.',
  [ItemId.DischargeCoilItem]: '주변에 큰 전기를 뿜어요. 아군도 맞아요.',
  [ItemId.PlanterItem]: '연결기로 이어 두면 작물이 저절로 창고에 쌓여요.',
  [ItemId.GrowTrayItem]: '텃밭보다 30% 빠른 재배판이에요.',
  [ItemId.Coal]: '암석 지대의 광맥에서 캐요.',
});
Object.assign(ITEM_TEXT, {
  [ItemId.FurnaceItem]: '연결기로 이어 두면 4초마다 창고의 광석을 알아서 구워요. 재료를 넣는 창은 없어요.',
  [ItemId.NestCrystal]: '직접 싸워서 얻어요. 검·갑옷에 들어가요.',
  [ItemId.RareIngot]: '로켓에 쓰는 귀한 금속이에요.',
});
Object.assign(ITEM_TEXT, {
  [ItemId.ChestItem]: '팀 누구나 여는 상자예요.',
  [ItemId.BasicAmmo]: '예전 탄약이에요. 지금은 화살이 됐어요.',
  [ItemId.IronIngot]: '고급 제작대와 2시대부터의 건물·장비에 쓰는 금속이에요.',
  [ItemId.IronOre]: '코어를 Lv.3으로 올릴 때 쓰고, 용광로에서 철 주괴가 돼요. 암석 지대에 있어요.',
  [ItemId.TinOre]: '암석 지대에서 캐는 광석이에요.',
  [ItemId.GrainSeed]: '야생 곡물의 씨앗이에요. 텃밭은 씨앗 없이도 길러요.',
  [ItemId.Spore]: '야생 버섯의 포자예요. 텃밭은 포자 없이도 길러요.',
  [ItemId.ResearchStationItem]: '이어 두고 우클릭해 연구를 골라요. 창고 자원이 들어가며 새 건물이 열려요.',
  [ItemId.AssemblerItem]: '이어 두면 창고의 재료로 기계 부품을, 4시대부터는 합금판도 만들어요.',
  [ItemId.TurretItem]: '코어 곁이나 연결기가 닿는 곳에 놓으면 가까운 적을 스스로 쏴요. 탄약고에 탄약이 있으면 제 힘을 내고, 없으면 피해가 40%로 줄어요.',
});

const items: Entry[] = (Object.keys(ITEM_TEXT).map(Number) as ItemId[]).filter((id) => itemEntryId(id).startsWith('item:')).filter((id) => !isParkedItem(id) || BUILDINGS.some((b) => b.item === id)).map((id) => {
  const legend = ITEM_LEGEND[id];
  return {
    id: itemEntryId(id), chapter: chapterOf(id), title: ITEM_REGISTRY[id].displayName, icon: id,
    what: [[ITEM_TEXT[id as Exclude<ItemId, ItemId.None>]]],
    from: sourcesOf(id), uses: usesOf(id), tips: itemTips(id),
    legend: legend ? { lore: legend[0], text: legend[1] } : undefined,
  };
});

const topics: Entry[] = [
  topic('살아남기', 'start', '이 책을 읽는다면', {
    what: [['"이 책을 읽는다면 너도 떨어진 거겠지. 겁먹지 마. 우리도 그랬어."'],
      ['이 행성에는 우리보다 먼저 온 첫 개척단이 있었어요. 지금은 소식이 끊겼어요. 이 안내서는 그들의 수첩에 관제사 도담이 주석을 달아 엮은 거예요.'],
      ['왼쪽에서 항목을 고르거나 위에서 검색해요. 밑줄 친 낱말을 누르면 그 항목으로 가요.']],
  }),
  topic('살아남기', 'first-day', '첫날', {
    what: [['첫 밤은 창으로 막아요. 그 뒤에는 기지 Lv2 → 제작소 → 대포와 탄약고 → 벽 → 화살 포탑(Lv3) → 연구소 순서로 키워요. 낮에 캔 돌과 크리스탈로 탄약을 만들어 탄약고에 넣어요. 다친 건물은 우클릭을 꾹 눌러 고쳐요.']],
    tips: [['첫 붉은 크리스탈 광맥은 함선 바로 옆에 있어요.'], ['큰 바위산을 파면 숨은 광석 덩어리와 반짝이는 바위, 상자가 있는 방이 나와요.'], ['제작소에서 만들기: ', link(ItemId.CannonItem), ' → ', link(ItemId.WoodWallItem), ' → ', link(ItemId.RelayItem), ' → ', link(ItemId.MinerItem)]],
    legend: ['first-day', '첫 개척단은 첫날 밤 불을 끄지 않아 살았다고도, 그래서 들켰다고도 한다.'],
  }),
  topic('살아남기', 'controls', '조작', {
    what: [['PC: WASD 이동 · Shift 구르기 · 좌클릭 채집·공격·설치 · 우클릭 채집·사용 · E 가방 · C 제작 · Q 작업·전투 전환'],
      ['나무·바위·풀·광맥·사체를 누르면 육각형 칸이 펼쳐져요. 칸을 누른 만큼 예약되어 하나씩 캐요(하나에 기본 2초, 좋은 도구일수록 빨라요). 물건을 한 번 더 누르면 남은 것을 모두 예약하고, 아래에 뜬 차례를 누르면 하나 빠져요. 캐다 보면 가끔 좋은 재료가 나와요. 도구는 가방에만 있어도 알아서 꺼내 써요.'],
      ['도구마다 캐는 것이 달라요. 벌목 도끼는 목재, 곡괭이는 돌과 광석, 칼은 사체의 가죽·발톱·껍질이에요. 맨손으로는 나뭇가지·잔돌·풀·열매·고기만 챙겨요. 목재나 돌을 다 캐면 남은 가지와 잔돌은 함께 사라져요.'],
      ['야생 동물 발아래에 이름과 레벨이 보여요. 레벨은 기지에서 먼 곳일수록 높아요. 셀수록 사체의 재료 레벨도 높아요. 앞에서 안 되겠으면 달아나세요.'],
      ['먼 지역에는 험한 날씨가 있어요. 화산은 더위, 깊은 암석 지대는 추위, 발광 숲은 독기예요. 맞는 옷이 없으면 30초쯤 뒤부터 체력이 천천히 줄고, 벗어나면 멈춰요. 기지와 전초기지 둘레는 괜찮아요.'],
      ['옷은 넣은 재료대로 날씨를 막아요. 불가죽은 더위, 가죽·무두질 가죽은 추위, 껍질·독샘은 독기예요. 겉감은 온전히, 안감은 절반만 막아요. 옷이 여러 벌이면 그곳에 맞는 것을 알아서 입어요.'],
      ['지역마다 사는 동물이 달라요. 암석 지대의 바위등은 앞이 단단하니 뒤를 노리고, 발광 숲의 독꼬리는 멀리서 독을 뱉고, 화산의 불갈기는 붉은 길을 따라 돌진하니 옆으로 비키세요.'],
      ['무기가 없어도 적 가까이에서 좌클릭하면 맨손으로 때려요. 약하지만 빨라요. 창은 더 멀리, 더 세게 닿아요.'],
      ['마우스 없이: F 꾹 채집·공격·설치(좌클릭) · G 사용(우클릭). 바라보는 쪽을 알아서 겨누고, 마우스를 움직이면 마우스 조준으로 돌아와요.'],
      ['M 지도 · H 기지 귀환(신호기) · L 도전과제 · B 안내서 · F4 신호 원인 · V 몰입 모드 · P 핑 · Enter 팀 채팅 · Esc 메뉴'],
      ['폰·태블릿: 왼손은 조이스틱, 오른손은 버튼이에요. 걷는 쪽을 바라보고, 큰 버튼은 적이 있으면 공격하고 없으면 앞의 것을 캐요. 버튼에 지금 할 일이 적혀 있어요. 화면을 눌러 직접 골라도 돼요. 가로 화면에서 해요.']],
  }),
  topic('살아남기', 'den', '괴수 굴', {
    what: [['2일째부터 먼 곳에 괴수 굴이 생겨요. 지도(M)의 보라 마름모예요.'],
      ['바위로 둘러싸인 굴 안에 주인과 부하가 있어요. 다가가면 깨어나요.'],
      ['주인을 잡으면 괴수 핵이 팀 창고로 가요. 멀수록, 오래 둔 굴일수록 많이 줘요(3일마다 주인이 커져요).'],
      ['비운 굴은 3일 뒤 새 주인이 들고 모양도 바뀌어요.']],
    tips: [['주인은 앞이 단단해요. 한 명이 끌고 다른 사람이 뒤를 치세요. 해가 지기 전에 돌아올 시간을 남기세요.']],
  }),
  topic('살아남기', 'wreck', '추락선', {
    what: [['3일째부터 먼 곳에 추락선이 생겨요. 지도(M)의 하늘색 마름모예요.'],
      ['찢어진 끝으로 들어가요. 방이 셋이고 방마다 파수꾼이 있어요.'],
      ['파수꾼을 쓰러뜨리면 그 방의 상자(우클릭)와 다음 격벽이 열려요.'],
      ['첫 상자는 철 주괴와 기계 부품, 나머지 둘은 고대 칩이에요. 먼 배는 마지막 상자에 칩이 하나 더 있어요.'],
      ['다 뒤지면 3일 뒤 새 배가 떨어지고 안의 모양도 바뀌어요.']],
    tips: [['선체는 부술 수 없어요. 마지막 방의 큰 파수꾼은 앞이 단단해요.']],
  }),
  topic('살아남기', 'cave', '결정 동굴', {
    what: [['2시대부터 먼 곳에 결정 동굴이 생겨요. 지도(M)의 흰 마름모예요.'],
      ['두꺼운 바위 둔덕에 좁은 입구가 하나 있고, 안은 낮에도 어두워요.'],
      ['결정 광맥을 우클릭으로 세 번 치면 결정 1개가 창고로 가요. 광맥은 넷이에요. 먼 동굴은 마지막에 하나 더 줘요.'],
      ['칠 때마다 적이 몰려와요. 다 캘지 물러날지는 팀이 골라요.'],
      ['다 캐면 4일 뒤 다시 자라고 입구와 광맥 자리가 바뀌어요.']],
    tips: [['한 명이 캐는 동안 다른 사람이 지키면 편해요.']],
  }),
  topic('살아남기', 'hive', '거대 둥지', {
    what: [['3시대부터 먼 곳에 거대 둥지가 생겨요. 지도(M)의 분홍 마름모예요.'],
      ['넓은 바위 고리에 입구가 셋이고, 둥지 여왕과 부하가 있어요.'],
      ['여왕은 체력이 4분의 1 줄 때마다 돌진·땅굴·돌풍·내려찍기로 바꿔요. 빨간 선과 원을 보고 피하세요.'],
      ['여왕을 잡으면 보스의 심장이 창고로 가요. 먼 둥지와 오래 둔 둥지는 하나씩 더 줘요.'],
      ['7일 뒤 새 여왕이 들어와요.']],
    tips: [['여럿이 가세요. 죽더라도 동료가 일으킬 수 있어요. 해가 지기 전에 돌아올지 정하세요.']],
  }),
  topic('살아남기', 'forge', '골라 만들기', {
    what: [['C를 눌러 ‘골라 만들기’에서 물건을 고르고 칸마다 재료를 넣어요. 칸이 바라는 성질에 맞으면 무엇이든 들어가요.'],
      ...(Object.keys(PROPS) as Prop[]).map((p): Line => [`${PROP_NAMES[p]}: `, ...(Object.keys(PROPS[p]).map(Number) as ItemId[]).filter((id) => !isParkedItem(id)).slice(0, 9).flatMap((id, i): Segment[] => [...(i ? [', '] : []), link(id)])]),
      ['날은 피해, 자루는 속도와 길이, 끈은 내구도를 정해요. 옷은 판과 옷감이 막아 주는 정도를 정하고, 요리는 재료가 회복량과 효과 시간을 정해요.'],
      ['재료마다 특성이 있어요. 같은 특성이 겹치거나 짝이 맞으면 더 세져요.'],
      ['무기·도구·옷을 만들수록 ', goto('skills', '무기·도구와 옷 분류'), ' 레벨이 올라요. 강화를 배우면 내구와 옷 효과가 커져요.'],
      ['무기·도구·옷·화살·요리와 손질은 직접 손으로 만들어요. 만드는 동안에는 움직이거나 싸울 수 없고, 맞거나 ‘그만두기’를 누르면 재료를 돌려받아요. 건물은 제작소가 알아서 만들어요.'],
      ['무기·도구·옷은 쓸 때마다 닳아요. 다 닳으면 힘이 절반이 돼요. 제작소 곁에서 ‘내 물건 고치기’로 고쳐요.']],
    tips: [['창과 도구는 처음부터 재료를 골라 어디서든 만들어요. 날에 쇠붙이를 넣을 때만 제작소 곁이어야 해요.'], ['만든 무기를 들고 동료를 우클릭하면 선물해요. 만든 사람 이름이 남아요.']],
  }),
  topic('살아남기', 'modify', '개조', {
    what: [['다 만든 근접 무기와 옷, 배낭을 제작소 곁에서 고쳐 더 좋게 만들어요. C를 눌러 ‘개조’에서 물건과 개조를 골라요.'],
      ...MODS.map((x): Line => [`${x.name} (${unlockText(...x.need)}): ${modText(x)} — `, ...x.cost.flatMap((c, i): Segment[] => [...(i ? [', '] : []), link(c.id), ` ${c.count}`])]),
      ['물건 하나에 개조는 하나예요. 다시 개조하면 앞의 것이 사라져요. 첫 재료의 레벨이 높을수록 효과가 커요.'],
      ['가방에 칼이나 벌목 도끼가 있어야 하고 한 번에 1씩 닳아요. 활과 석궁은 개조하지 못해요. 멘 배낭은 벗어서 가방에 두고 개조해요.']],
  }),
  topic('살아남기', 'prepare', '재료 손질', {
    what: [['제작소 곁에서 C를 눌러 ‘손질’에서 재료를 다듬어요. 여러 개를 고르면 하나씩 이어서 다듬고, 중간에 그만둬도 다 한 것은 남아요.'],
      ...PROCESSES.map((p): Line => [`${p.name}: `, link(p.to), ` — ${p.effect}${p.level > 1 ? ` (${processNeed(p)})` : ''}`]),
      ['손질해도 재료의 레벨은 그대로예요. 다 되면 팀 창고로, 먹을 것은 가방으로 와요.']],
  }),
  topic('살아남기', 'skills', '직업·스킬과 옷차림', {
    what: [[`스킬은 ${CAT_IDS.map((id) => CATS[id].name).join('·')} ${CAT_IDS.length}분류예요. 분류마다 ${CAT_TOP}레벨까지 그 일을 하면 올라요. 사람마다 따로 쌓이고 쓰러져도 줄지 않아요.`],
      [`이름 옆의 ‘Lv.’은 플레이어 레벨이에요. 무엇을 해도, 밤을 버텨도 올라요. ${PLAYER_LEVEL.TOP}까지이고 오를 때마다 최대 체력이 ${PLAYER_LEVEL.HP} 늘고 체력이 가득 차요.`],
      [`스킬 포인트는 플레이어 레벨마다 ${BOOK.POINTS}점이에요. 분류 레벨은 배울 자격이고, 배우는 데는 포인트가 들어요. 모든 것을 다 배울 수는 없으니 골라요.`],
      [`가방의 ‘스킬’에서 배워요. 왼쪽에서 분류를 고르고, 네모는 새로 할 수 있게 되는 것, 동그라미는 다섯 단계 강화예요. 해금은 같은 분류의 앞 해금을 먼저 배워야 해요.`],
      [`배우면 기다리지 않고 바로 열려요.`],
      [`배운 것은 하루에 ${BOOK.FORGET}개까지 지우고 포인트를 돌려받아요. 뒤의 칸이 기대고 있으면 뒤부터 지워요.`],
      ['처음 들어오면 구조선에서 함께 탄 사람 두 명과 인사하고, 장비칸의 장비함을 열어 직업을 골라요. 배가 떨어진 뒤에는 도담이 창과 벌목 도끼 만들기, 작은 적 잡기를 차례로 알려 줘요. 배우기는 건너뛸 수 있어요.'],
      [`직업은 ${CAT_IDS.map((id) => `${CATS[id].job}(${CATS[id].name})`).join('·')} ${CAT_IDS.length}가지예요. 하나만 고르고 바꿀 수 없어요. 그 분류가 ${JOB_LEVEL}에서 시작해요. 값이나 속도의 혜택은 없어요.`],
      ...CAT_IDS.map((id): Line => [`${CATS[id].name}: ${CATS[id].how}. 해금은 ${nodesOf(id).filter((x) => x.kind === 'unlock').map((x) => `${x.level} ${x.name}(${x.desc})`).join(', ')}. 강화는 ${ENH[id].map((e) => `${e.name}(5단계: ${e.text(5)})`).join(', ')}.`]),
      [`막아내기(${SKILLS.parry.key})는 잠깐 동안 맞는 것을 막고 둘레를 크게 되받아쳐요. 막아 내면 더 빨리 다시 써요. 떨어지는 독과 날씨는 못 막아요.`],
      [`회오리(${SKILLS.whirl.key})는 걸으면서 도는 동안 둘레를 계속 베요. 무기를 바꾸면 멈춰요.`],
      [`별 떨구기(${SKILLS.star.key})는 뛰어올랐다가 떨어지며 넓은 곳을 내리쳐요. 떠 있는 동안 다치지 않고 걸어서 떨어질 곳을 고를 수 있어요. ${SKILLS.star.cooldown}초마다 한 번이에요.`],
      [`★가 붙은 것은 걸작이에요. 무기·도구 ‘걸작’을 배우면 ${Math.round(MASTERWORK.CHANCE * 100)}% 확률로 나오고 더 세고 오래가요.`],
      ['모자·장갑·신발은 옷과 따로 하나씩 걸쳐요. 가방에 두면 가장 좋은 것을 알아서 써요.'],
      ['내려찍기와 돌진 베기는 창·도끼·둔기·검·쌍검·대검을 들고 써요. 벽이 뚫리면 내려찍기로 잠깐 막고, 뒤에서 쏘는 적에게는 돌진 베기로 붙어요.'],
      ['재료를 덜 들여 만든 건물을 철거하면 실제로 든 만큼만 돌아와요.'],
      ['도끼·검·대검·쌍검·미늘창·석궁은 만들 때도 쓸 때도 근접전이나 원거리에서 그것을 배워야 해요. 아니면 들고 있어도 주먹으로 싸워요. 예전부터 갖고 있던 무기는 누구나 써요.'],
      ['가방에 둔 옷 가운데 가장 잘 막아 주는 것을 입어요. ', link(ItemId.HideArmor), '과 갑옷은 넣은 재료의 색으로 캐릭터에 보이고, 멘 배낭도 보여요.']],
    tips: [['옷을 만들기 전에 재료를 바꿔 보면 입은 모습이 미리 보여요.']],
  }),
  topic('살아남기', 'bag', '가방', {
    what: [[`가방은 ${BAG.SLOTS}칸이고, `, link(ItemId.Backpack), `을 메면 ${BAG.PACK}칸이 늘어요.`],
      [`재료는 하나가 한 칸이고 칸마다 레벨이 보여요. 씨앗은 ${BAG.BUNDLE}개, 건물과 화살은 여러 개가 한 칸이에요. 상자로 옮기면 같은 것이 모두 함께 가요.`],
      ['가득 차면 캔 것이 발밑에 떨어져요. 코어 창고나 상자에 비우고 다시 와서 주워요.']],
    tips: [['가방 화면의 ‘정리’는 숫자 키 칸을 그대로 두고 나머지를 종류별로 모아요.']],
  }),
  topic('살아남기', 'rich-veins', '풍부한 광맥', {
    what: [[`기지에서 ${RICH.FAR}칸 넘게 떨어진 곳에 드물게 있는 큰 광맥이에요. 크리스탈·철·티타늄이 있고, 보통 광맥처럼 마르지 않아요.`],
      [`캐는 양이 ${RICH.YIELD}배예요. 채굴기를 곁에 놓아도 똑같이 ${RICH.YIELD}배고, 손으로 캐면 광물의 레벨도 하나 높아요. 티타늄은 손으로만 캐요.`],
      ['멀리 나가면 함선 AI가 방향을 알려 주고, 지도(M)에 노란 표시가 생겨요.']],
    tips: [['가까이 가면 지키던 적이 깨어나요. 한 번 쓰러뜨리면 다시 오지 않아요.'], ['멀어서 기지의 연결기로는 닿기 어려워요. 곁에 전초기지를 세우면 채굴기를 이을 수 있어요.']],
  }),
  topic('살아남기', 'levels', '재료 레벨', {
    what: [[`모든 재료에는 Lv1부터 Lv${TOP_LEVEL}까지 있어요. 레벨이 높은 재료로 만들면 더 세고 오래가요.`],
      [`기지에서 멀수록 높아요. ${LEVEL_RINGS.map((far, i) => `${far}칸 밖은 Lv${i + 2}`).join(', ')}예요. 지하 1층은 하나 더 높고, 여기까지는 Lv${SURFACE_TOP}가 끝이에요. 그 위는 `, goto('site-deep', '지하 2층'), '부터 나와요.'],
      ['도구의 레벨보다 한 단계 높은 재료까지만 제 레벨로 나와요. Lv1 도구로는 Lv2까지예요. 캔 재료로 더 높은 레벨의 도구를 만들어 가요. 맨손이나 다 닳은 도구로는 레벨이 낮게 나와요.'],
      ['미니맵 아래에 지금 있는 곳의 재료 레벨이 보이고, 큰 지도(M)에는 레벨마다 고리가 있어요.'],
      ['밤이 갈수록 적에게서 나오는 재료의 레벨도 올라요.'],
      ['전초기지 둘레 광맥에서는 더 높은 레벨의 광물을 직접 캐요. 자동으로 모은 자원은 언제나 Lv1이고, 채굴형 전초기지는 자동 생산이 더 빨라요.'],
      ['창고에도 레벨마다 따로 쌓여요. 건물을 만들 때는 낮은 레벨부터 써요. 창고가 가득 차면 높은 레벨이 들어올 때 낮은 레벨을 밀어내요.']],
  }),
  topic('살아남기', 'day-night', '낮과 밤·날씨', {
    what: [['하루는 10분(낮 6분·밤 4분)이에요.'], [`밤에는 활동 신호 반경이 ${BALANCE.SIGNAL_NIGHT_MULTIPLIER}배가 되고 밤 배회 개체가 나와요.`]],
    tips: [['어두워지기 전에 ', link(ItemId.TorchItem), '이나 조명을 세워 둬요.']],
    legend: ['day-night', '이 행성의 밤은 소리를 더 멀리 실어 나른다고 한다.'],
  }),
  topic('살아남기', 'nights', '밤마다 오는 습격', {
    what: [['낮에 화면 위와 지도(M)에서 오늘 밤의 방향과 습격 이름을 봐요. 밤에는 2~3번에 나눠 와요.'],
      ['첫 밤은 약하고, 둘째~넷째 밤에 하나씩 새 습격을 만나요. 다섯째 밤마다 공성 행렬이 와요. 여섯째 밤부터는 두 방향이에요.'],
      ['해가 떠도 남은 적은 1분 뒤 물러가요.']],
    tips: [['낮에 그쪽 ', goto('nest', '외계 둥지'), '를 부수면 그 방향은 오지 않아요.']],
  }),
  topic('살아남기', 'cards', '새벽 보상 카드', {
    what: [['첫 밤과 다섯 번째 밤마다 카드 3장 중 1장을 골라요. 대습격을 이기면 전설 카드가 나와요. 기지가 안 다쳤으면 4장이에요. 효과는 그 월드에서 계속돼요.'],
      ['흰색은 일반, 파란색은 희귀, 금색은 전설이에요. 밤이 갈수록 희귀와 전설이 잘 나와요.'],
      ['도박 카드 가운데 올인·여섯 번째 그릇은 고르는 순간, 피의 신호·침묵은 다음 밤에만 쓰이고 사라져요.'],
      ['새벽마다 한 번 다시 뽑을 수 있어요. 협동은 투표로 정하고 동점이면 방장이 고른 카드예요.'],
      ...CARD_IDS.filter((id) => !isParkedCard(id)).map((id): Line => [`${CARDS[id].name}: ${CARDS[id].effect}`])],
  }),
  topic('살아남기', 'signal', '활동 신호', {
    what: [[`가동 설비·작업 소음이 활동 신호를 키워요. 신호가 클수록 그날 밤에 적이 더 많이 와요.`]],
    tips: [['F4를 켜고 색 타일을 가리키면 원인별로 반경이 얼마나 늘었는지 나와요.']],
    legend: ['signal', '땅이 귀를 가지고 있다고 전해진다.'],
  }),
  topic('살아남기', 'downed', '쓰러짐과 구조', {
    what: [[`쓰러지면 팀원이 우클릭을 ${BALANCE.REVIVE_HOLD_SECONDS}초 눌러 구해 줄 수 있어요.`],
      ['구조를 못 받으면 아침에 일어나요. 모두 쓰러지면 밤이 빠르게 지나가요.']],
    legend: ['downed', '서로를 두고 가지 않는 팀에게는 행성도 한 번 눈감아 준다고 한다.'],
  }),
  topic('살아남기', 'satiety', '포만감', {
    what: [[`${SATIETY.START}에서 시작해 분당 2씩 줄어요.`], [`${SATIETY.FULL_AT} 이상이면 이동·채굴이 빨라지고 체력이 차요. ${SATIETY.HUNGRY_AT} 이하면 느려져요. 굶어 죽지는 않아요.`]],
    tips: [['급하면 ', link(ItemId.Berry), ', 넉넉하면 ', link(ItemId.Bread), ' 같은 요리를 먹어요.']],
    legend: ['satiety', '첫 요리사는 배고픈 대원에게는 지도를 맡기지 않았다고 한다.'],
  }),
  topic('살아남기', 'map', '지도와 핀', {
    what: [['M으로 큰 지도를 열어요. 연 채로 걸을 수 있고 확대·축소할 수 있어요.'], ['지도에 개인 핀을 꽂으면 화면 밖에서도 방향과 거리가 보여요.']],
  }),
  topic('살아남기', 'tools', '탐험 도구와 고대 칩', {
    icon: ItemId.Backpack,
    what: [['고급·첨단 제작대에서 만들어 손에 들고 좌클릭해 착용해요. 두 개까지이고 가방 화면 맨 위에서 벗어요.'],
      TOOL_GEAR.flatMap((t, i): Segment[] => [...(i ? [' · '] : []), link(t.id)])],
    from: [['고대 칩: ', goto('wreck', '추락선'), ' 상자, 추락한 화물칸 상자 두 곳, 낮의 추락 화물, 조난 로봇 데려오기, 둥지 부수기, 상인 거래']],
    uses: [['시대 열기(모은 수), 첨단 제작대, 탐험 도구(쓴 만큼 줄어요)']],
  }),
  topic('살아남기', 'advancements', '도전과제', {
    what: [['L 또는 도전과제 버튼으로 열어요. 노란 테두리가 지금 노릴 수 있는 과제예요.'],
      [`'이야기' 탭 윗줄이 로켓 탈출까지의 줄기예요. 모두 ${ADVANCEMENTS.length}개이고 팀이 함께 채워요.`]],
  }),
  topic('설비', 'workshop', '제작소', {
    icon: ItemId.WorkbenchItem,
    what: [['건물을 만드는 곳이에요. 곁에서 C를 눌러 ‘제작’으로 예약해요. 시간이 걸리고, 다 되면 가방에 들어와요. 손에 들고 땅을 눌러 놓아요.'], ['무기·도구·옷은 ', goto('forge', '골라 만들기'), '에서 만들고, 재료는 ', goto('prepare', '손질'), '할 수 있어요. 건물보다 먼저 만들어요.']],
    from: [...sourcesOf(ItemId.WorkbenchItem), ['만든 것을 손에 들고 땅을 눌러 놓아요.']],
    uses: [[`제작대에도 레벨이 있어요. 우클릭해 올리면 Lv1마다 재료 레벨이 ${BENCH.PER_LEVEL}씩 더 열려요. Lv${MAX_LEVEL[2]}부터는 코어 Lv.3이 있어야 더 올려요. 고급 제작대는 Lv${BENCH.FROM.advanced}, 첨단 제작대는 Lv${BENCH.FROM.elite}에서 시작해요.`],
      ['무기와 도구를 만들 때는 ', link(ItemId.StoneHammer), '도 봐요. 망치보다 한 단계 높은 재료까지 넣고, 하나 만들 때마다 1 닳아요. 옷은 망치가 필요 없어요.'],
      ['제작소를 더 지으면 그만큼 동시에 만들어요. 예약을 물리면 재료가 돌아와요.'], ['갑옷은 가방에 있으면 입은 거예요. 장비는 코어가 깨져도 남아요.']],
    legend: ['workshop', '제작소의 망치 소리가 나면 누군가 밖에서 살아 돌아온 것이라고 한다.'],
  }),
  topic('설비', 'unlocks', '열리는 순서', {
    icon: ItemId.ResearchStationItem,
    what: [['만들기 화면에는 지금 만들 수 있는 것만 보여요. 나머지는 아래 순서로 열려요.']],
    uses: [
      ['처음: ', unlockList((b) => !b.need && !CORE_LEVEL_LOCKS[b.id] && !ERA_LOCKS[b.id] && !researchFor(b.id) && b.id !== 'rocket'), ', 창'],
      ['코어 Lv.2: ', unlockList((b) => CORE_LEVEL_LOCKS[b.id] === 2)],
      ['코어 Lv.3: ', unlockList((b) => CORE_LEVEL_LOCKS[b.id] === 3)],
      ...RESEARCH.filter((r) => r.unlocks.length).map((r) => [`${r.era}시대 연구 ‘${r.name}’: `, unlockList((b) => r.unlocks.includes(b.id))]),
      ['2시대: ', unlockList((b) => ERA_LOCKS[b.id] === 2), ', 검, 갑옷, 원정 배낭, 탐지기'],
      ['4시대: ', unlockList((b) => ERA_LOCKS[b.id] === 4), ', 대검, 핵 갑옷, 합금판, 귀환 신호기, 제트 부츠'],
      ['5시대: 탈출 로켓'],
      ['건설 35·40·45의 해금: ', unlockList((b) => !!b.need)],
      ['고급 제작대에서 만드는 건물: ', unlockList((b) => b.bench === 2)],
      ['첨단 제작대에서 만드는 건물: ', unlockList((b) => b.bench === 3)],
      ['위 단계 제작대는 아래 단계 것도 만들어요. 첨단 제작대에는 고대 칩 1개가 들어요.'],
    ],
  }),
  topic('설비', 'core', '기지 코어', {
    icon: ItemId.CoreKit,
    what: [['기지의 중심이에요. 우클릭하면 팀 창고에 넣고 꺼내요.'], ['코어가 깨져도 아침에 다시 켜져요. 처음은 부서진 것까지 돌아오고, 두 번째부터는 창고와 건물을 많이 잃어요. 하드코어는 거기서 끝나요.']],
    from: [['추락한 함선을 우클릭하면 그 자리에 켜거나 코어를 들고 갈 수 있어요. 코어를 손에 들고 빈 땅을 누르면 그곳이 기지예요. 한 번 세우면 옮길 수 없어요.']],
    uses: [['코어를 우클릭해 자원으로 올려요. Lv2는 ', ...cost(CORE_UPGRADE_COSTS[2]), `(${openedByCore(2).join('·')}), Lv3은 `, ...cost(CORE_UPGRADE_COSTS[3]), `(${openedByCore(3).join('·')})이에요.`], [`코어를 올리거나 대습격을 이길 때마다 코어 특화를 하나 골라요. 모두 일곱 번이고, 같은 것을 고를수록 다음 단계가 열려요. ${FOCUS_KINDS.map((k) => `${FOCUSES[k].name}: ${FOCUSES[k].ranks.join(' / ')}`).join('. ')}.`],
      ['고른 특화를 바꾸려면 ', ...cost(FOCUS_CHANGE_COST), '이 들어요.'], ['낮에 대습격을 불러 이기면 다음 시대가 가까워져요.']],
    legend: ['core', '코어가 뛰는 한 함선은 죽지 않은 것이라고 한다.'],
  }),
  topic('설비', 'power', '전선과 전력', {
    what: [['전기가 있어야 돌아가는 것: ', ...(Object.keys(POWER_USE).map(Number) as ItemId[]).flatMap((id, i) => [...(i ? [', '] : []), link(id), ` ${POWER_USE[id]}W`]), '. 로켓을 충전할 때도 써요.'],
      [`기지가 처음에 ${BALANCE.POWER_CORE_AUX_WATTS_LV1}W를 그냥 줘요. 포탑 두 대만큼이에요. 더 지으려면 발전 설비가 필요해요.`],
      ['화면 왼쪽 위 숫자는 쓰는 전기/만드는 전기예요. 모자라면 설비가 느려지거나 멈춰요.'],
      [`전선은 버티는 전력이 달라요. 구리선 ${BALANCE.POWER_COPPER_WIRE_WATTS}W, 철선 ${BALANCE.POWER_IRON_WIRE_WATTS}W, 고급선 ${BALANCE.POWER_ADVANCED_WIRE_WATTS}W.`],
      ['넘치면 전선이 끊어져요. ', link(ItemId.FuseItem), '가 있으면 대신 끊어져요.']],
    tips: [['철 주괴 2개를 고른 채 연결하면 철선을 써요.'], [link(ItemId.GeneratorItem), ' · ', link(ItemId.SolarPanelItem), ' · ', link(ItemId.GeothermalGeneratorItem)]],
  }),
  topic('농사와 요리', 'farm', '텃밭', {
    icon: ItemId.PlanterItem,
    what: [['1시대 연구 뒤에 만들어요. 연결기로 이어 두면 작물이 저절로 자라 창고에 ', `${FARM.YIELD}개씩 쌓여요. 우클릭하면 곡물과 버섯을 바꿔요.`],
      ['곡물은 낮에만 6분, 발광 버섯은 언제나 8분이 걸려요.'],
      [`해가 지면 접속한 사람마다 ${FARM.MEAL}개씩 창고에서 밤참을 먹어요. 곡물은 그 밤에 받는 피해를 줄이고, 버섯은 쉴 때 두 배로 빨리 낫게 해요.`]],
    tips: [['요리에도 같은 작물을 써요. 밤참을 먹고 남은 것으로 만들어요.']],
  }),
  topic('적과 습격', 'nest', '외계 둥지', {
    what: [['밤이 되면 여기서 좀비가 나와요. 부수면 괴수 핵을 주고 그 방향의 습격이 없어져요. 다시 생기지 않아요.'], ['큰 둥지일수록 튼튼하고 보상이 많아요.']],
  }),
  topic('적과 습격', 'charger', '달리는 좀비', {
    what: [['가까운 목표로 곧장 달려와요. 해가 뜨면 볕에 타서 쓰러져요.']], tips: [['벽으로 막고 ', link(ItemId.CannonItem), '로 쏴요.']],
    legend: ['charger', '바랜 옷에 이름표가 남아 있다. 읽을 수 있는 것은 하나도 없다.'],
  }),
  topic('적과 습격', 'burrower', '땅굴 좀비', {
    what: [['땅속으로 벽 밑을 지나와요.']], tips: [['코어 곁에도 ', link(ItemId.TurretItem), '을 둬요. 냉각 포탑이 붙잡기 좋아요.']],
    legend: ['burrower', '바닥이 조용할 때가 가장 가깝다고 한다.'],
  }),
  topic('적과 습격', 'attracted', '불빛 좀비', {
    what: [['설비에 끌려와 달라붙어요.']], tips: [['바깥쪽에 ', link(ItemId.TurretItem), '을 둬서 먼저 맞게 해요.']],
    legend: ['attracted', '빛을 먹으러 오는 것이 아니라 그리워서 온다는 말이 있다.'],
  }),
  topic('적과 습격', 'flyer', '좀비 새', {
    what: [[`벽과 울타리를 넘어와 포탑을 쪼고 물러나요.`], ['전기 울타리는 닿지 않아요.']],
    tips: [[link(ItemId.TurretItem), '을 서로 가까이 두고 ', link(ItemId.Bow), '로 떨어뜨려요.']],
    legend: ['flyer', '둥지 곁에서 잠든 새는 다시 날 때 울지 않는다고 한다.'],
  }),
  topic('적과 습격', 'tank', '중장갑 좀비', {
    what: [['앞에서 맞으면 피해가 4분의 1만 들어가고, 벽을 아주 빨리 부숴요.'], ['몸을 천천히 돌려서 뒤로 돌아갈 틈이 있어요.']],
    tips: [['한 명이 앞에서 끌고 다른 사람이 뒤를 쳐요.'], ['티타늄 날 무기와 저격 포탑은 앞판도 뚫어요.']],
    legend: ['tank', '두른 철판에 배의 등록 번호가 있다. 어느 명단에도 없는 번호다.'],
  }),
  topic('적과 습격', 'spore', '버섯 좀비', {
    what: [['멀리서 독 포자를 던져요. 떨어질 자리가 먼저 보여요.'], [`독구름 안에서는 조금씩 다쳐요. 죽은 자리에도 구름이 남아요.`]],
    tips: [['폭발로 흩을 수 있어요.']],
    legend: ['spore', '구름이 걷힌 자리에는 이듬해 꽃이 핀다고 한다.'],
  }),
  raid('rush', '발소리가 비처럼 들리면 이미 늦었다고 한다.'),
  raid('tunnel', '첫 개척단의 창고가 하룻밤에 비었다는 이야기가 있다.'),
  raid('blackout', '어둠을 만들 줄 아는 것들이라 한다.'),
  raid('siege', '대장에게는 오래전 상처가 있고, 그날을 잊지 않았다고 한다.'),
  raid('swoop', '하늘이 조용해지면 고개를 숙이라고 배웠다고 한다.'),
  raid('breach', '성벽이 무너지는 소리는 하나였지만 발소리는 여럿이었다고 한다.'),
  raid('miasma', '안개 속에서 부르는 이름에는 답하지 말라고 전해진다.'),
  topic('전설 장비', 'relics', '전설 장비', {
    icon: ItemId.StormSpear,
    what: [[`만들 수 없는 장비 ${RELICS.length}종이에요. 월드마다 하나씩만 나와요.`], RELICS.flatMap((r, i): Segment[] => [...(i ? [' · '] : []), link(r.id)])],
    from: [[goto('site-cargo', '추락한 화물칸'), ' 상자, 낮 사건의 추락 화물과 상인'],
      [goto('site-underground', '지하 1층'), '의 옛 광부 상자, 대형 ', goto('nest', '외계 둥지')]],
    tips: [['화물칸에는 파수꾼이 있어요. 한 번 쓰러뜨리면 다시 나오지 않아요.'], ['모두 찾은 월드에서는 대신 티타늄 주괴를 줘요.']],
  }),
  topic('원정지', 'site-wreck', '함선 잔해와 유적', {
    what: [['탐사하면 지도에 기록되고 팀이 함께 봐요. 우클릭해 조사하면 보상을 월드당 한 번 받아요.']],
    legend: ['site-wreck', '조사한 사람마다 잔해에서 다른 목소리를 들었다고 한다.'],
  }),
  topic('원정지', 'site-cargo', '추락한 화물칸', {
    what: [['높은 벽 안에 상자 3개가 있어요. 지도에 물음표로 보여요.']],
    legend: ['site-cargo', '상자를 실었던 배의 이름은 지워져 있다.'],
  }),
  topic('원정지', 'site-underground', '지하 1층', {
    what: [['대습격을 두 번 이기면 기지 근처에 고장 난 승강기가 나타나요. 그 아래 동굴이에요. 어둡고 위험해요. 코어와 로켓은 놓을 수 없어요.']],
    from: [['고장 난 승강기를 한 번 고치면 팀이 계속 써요: ', ...cost(ELEVATOR_COST)]],
    uses: [['티타늄 광맥, 발광 버섯, 옛 광부의 상자']],
    tips: [...([[link(ItemId.TorchItem), '을 챙겨요.']]),
      ['채굴기 소음이 쌓이면 ', goto('burrower', '땅굴 좀비'), '가 나오고, 지하를 비워 두면 지상으로 올라와요.']],
  }),
  topic('원정지', 'site-deep', '지하 2층 검은 굴', {
    what: [['지하 1층 승강기의 남동쪽에 깊은 갱도가 있어요. 그 아래예요.'], ['넓고 캄캄하고, 재료와 동물이 모두 Lv6부터예요. 갱도에서 멀면 Lv7이에요. 짓는 것은 횃불만 돼요.']],
    from: [[`채집·근접전·원거리 가운데 하나가 ${DEEP.OPEN_AT}인 사람이 한 번 길을 열면 팀이 모두 내려가요. 재료는 들지 않아요.`]],
    uses: [[link(ItemId.BlackIron), ' 광맥, 굴곰의 ', link(ItemId.DarkHide), ', 티타늄, 광부의 상자'],
      [`북서쪽 깊은 곳에 굴 주인이 있어요. 잡으면 `, ...cost(WARDEN_LOOT), `. ${DEEP.RESPAWN_DAYS}일 뒤 다시 나타나요.`]],
    tips: [['굴곰이 몸을 일으키면 빨간 원이 차요. 다 차기 전에 물러나거나 막아내기로 받아쳐요.'], ['흑철은 한 시간쯤 뒤 같은 자리에 다시 생겨요.']],
  }),
  topic('원정지', 'site-lake', '지하 3층 얼음 호수', {
    what: [['검은 굴의 남서쪽에 얼음 갱도가 있어요. 그 아래예요.'], ['재료와 동물이 Lv8부터이고 갱도에서 멀면 Lv9예요. 늘 추워요. 갱도와 횃불 곁만 따뜻해요. 짓는 것은 횃불만 돼요.']],
    from: [[`굴 주인을 한 번 쓰러뜨린 뒤, 채집·근접전·원거리 가운데 하나가 ${LAKE.OPEN_AT}인 사람이 길을 열면 팀이 모두 내려가요.`]],
    uses: [[link(ItemId.FrostIron), ' 광맥, 서리뿔의 ', link(ItemId.FrostHide), ', 흑철, 티타늄, 옛 상자'],
      ['북쪽의 언 호수 한가운데에 호수 주인이 있어요. 잡으면 ', ...cost(LORD_LOOT), `. ${LAKE.RESPAWN_DAYS}일 뒤 다시 나타나요.`]],
    tips: [['서리뿔이 노리면 빨간 줄이 차올라요. 옆으로 비키거나 바위 뒤에 서면 안 맞아요. 호수 주인은 세 줄을 보내니 줄 사이로 피해요.'], ['검은 가죽이나 서리 가죽 옷을 입고, 횃불을 넉넉히 챙겨요.']],
  }),
  topic('원정지', 'site-heart', '지하 4층 행성의 심장', {
    what: [['얼음 호수의 남서쪽에 심장 갱도가 있어요. 그 아래예요. 가장 깊은 곳이에요.'], [`재료와 동물이 모두 Lv${TOP_LEVEL}이에요. 갱도 곁만 빼고 늘 뜨거워요. 용암 웅덩이는 건널 수 없어요.`]],
    from: [[`호수 주인을 한 번 쓰러뜨린 뒤, 채집·근접전·원거리 가운데 하나가 ${HEART.OPEN_AT}인 사람이 길을 열면 팀이 모두 내려가요.`]],
    uses: [[link(ItemId.HeartStone), ' 광맥, 용암아귀의 ', link(ItemId.MagmaHide), ', 서리철, 흑철, 옛 상자'],
      ['남쪽의 빈 터에 마지막 주인 심장지기가 있어요. 잡으면 ', ...cost(KEEPER_LOOT), `. ${HEART.RESPAWN_DAYS}일 뒤 다시 나타나요.`]],
    tips: [['용암아귀가 노리면 발밑에 빨간 원이 여럿 생겨요. 원 밖으로 나가요. 심장지기는 불기둥, 세 갈래 갈라짐, 내려찍기를 돌려 쓰고 체력이 절반 아래면 덜 쉬어요.'], ['불가죽이나 용암 가죽 옷을 입고 내려가요.']],
  }),
  topic('살아남기', 'pets', '동물 길들이기', {
    what: [['생존 ‘동물 길들이기’를 배우면 야생 동물 한 마리를 데리고 다녀요. 다치거나 사라지지 않고, 새로 길들이면 전의 동물은 자연으로 돌아가요.']],
    from: [[`체력을 ${Math.round(PET.WEAK * 100)}% 아래로 줄인 뒤 가까이에서 우클릭하면 가방의 먹이 ${PET.FOOD}개를 줘요. 풀뜯이는 ${petFoodName('grazer')}, 나머지는 ${petFoodName('beast')}예요.`]],
    uses: Object.entries(PET_HELP).map(([kind, help]): Line => [`${ANIMALS[kind as WildKind].name}: ${help}`]),
    tips: [['레벨이 높은 동물일수록 세게 물어요. 굴곰·서리뿔·용암아귀는 길들지 않아요.'], [`채집 ${GATHER_FX.RIDE_AT}의 칸을 열면 J 키(터치는 ‘타기’ 버튼)로 올라타 ${Math.round((PET.RIDE_SPEED - 1) * 100)}% 빨리 다녀요. 맞거나 공격하거나 구르면 내려요.`]],
  }),
  topic('함선과 귀환', 'rocket', '탈출 로켓', {
    icon: ItemId.RocketPadItem,
    what: [['다섯 번째 ‘우주’ 시대에 첨단 제작대에서 만들어 놓아요. 코어 Lv.3이어야 하고 하나만 지을 수 있어요.'],
      ['부품은 동체 → 엔진 → 연료 → 항법 장치 → 발사대 순서예요. 연결기로 이은 로켓을 우클릭해 조립을 시작하면 창고 자원이 알아서 들어가요.'],
      [`다 만들고 발사를 걸면 ${BALANCE.ROCKET_CHARGE_SECONDS / 60}분 동안 사방에서 몰려와요. 버티면 타고 떠나요.`]],
    from: [...sourcesOf(ItemId.RocketPadItem), ...ROCKET_STAGE_SPECS.map((s): Line => [`${s.stage}단계 ${s.displayName}: `, ...cost(s.ingredients)])],
    tips: [['부품마다 정해진 지역의 전초기지가 있어야 해요. ', ROCKET_STAGE_SPECS.map((s) => `${s.displayName}: ${s.regions.map((r) => REGIONS[r].name).join('·')}`).join(' / '), '.'],
      ['발사 준비 중 로켓이 부서지거나 코어가 깨지면 방어전만 다시 해요. 만든 부품은 남아요.'], ['발사자는 자동 탑승하고 팀원은 이륙 전에 직접 타야 해요.']],
    legend: ['ending', '배가 다시 떠오르는 날, 첫 개척단이 왜 돌아가지 않았는지 알게 된다.'],
  }),
  topic('첫 개척단의 수첩', 'crew', '첫 개척단', {
    what: [['우리보다 먼저 온 다섯 사람이에요.'], ['한서 — 대장. 말수가 적고 모두를 먼저 챙긴다.'], ['미르 — 정비공. 뭐든 고치고, 고친 것에 이름을 붙인다.'],
      ['솔 — 요리사·농부. 밥을 안 먹으면 일을 안 시킨다.'], ['타오 — 지질학자. 돌에게 말을 건다.'], ['윤 — 통신사. 밤마다 신호를 듣고 기록한다.']],
  }),
  ...NOTEBOOK.map(([writer, when, text], i) => topic('첫 개척단의 수첩', `page-${i + 1}`, `수첩 ${i + 1}쪽`, {
    what: [[`${writer}의 기록`], [`열리는 때: ${when}`]], legend: [`page-${i + 1}`, text],
  })),
  topic('첫 개척단의 수첩', 'rumors', '괴담', {
    what: [['셋, 하나, 셋: 밤에 벽에서 이 소리가 나면 대답하지 말 것.'],
      ['여섯 번째 그릇: 요리할 때 하나를 더 차려 두면 그날 밤은 조용하다고 한다.'],
      ['돌아온 대원: 나갔다 온 사람이 자기 이름을 늦게 대답하면, 불 곁에서 기다리게 하라.']],
  }),
];

/** 끈 규칙의 항목은 펼치지 않는다. */
const PARKED_TOPICS = new Set(['power', 'satiety']);
const listed: readonly Entry[] = [...topics.filter((t) => !PARKED_TOPICS.has(t.id)), ...items];
const known = new Set(listed.map((e) => e.id));
/** 끈 항목으로 가는 링크는 글자만 남긴다. */
const unlink = (lines: readonly Line[]): Line[] => lines.map((line) => line.map((s) => (typeof s === 'string' || known.has(s.to) ? s : s.text)));
export const ENTRIES: readonly Entry[] = listed.map((e) => ({ ...e, what: unlink(e.what), from: unlink(e.from), uses: unlink(e.uses), tips: unlink(e.tips) }));
const BY_ID = new Map(ENTRIES.map((e) => [e.id, e]));
export const findEntry = (id: string): Entry | undefined => BY_ID.get(id);

const plain = (lines: readonly Line[]): string => lines.map((l) => l.map((s) => (typeof s === 'string' ? s : s.text)).join('')).join(' ');

/** 제목에 맞는 항목을 앞에, 본문에만 맞는 항목을 뒤에. 잠긴 전설은 찾지 않는다. */
export function searchEntries(query: string): Entry[] {
  const q = query.trim().replaceAll(' ', '').toLowerCase();
  if (!q) return [...ENTRIES];
  const has = (text: string): boolean => text.replaceAll(' ', '').toLowerCase().includes(q);
  const titled = ENTRIES.filter((e) => has(e.title));
  return [...titled, ...ENTRIES.filter((e) => !titled.includes(e) && has(plain([...e.what, ...e.tips, ...e.from])))];
}
