/** 제작 화면의 설명: 건물의 능력치, 재료 칸이 정하는 것, 모자란 재료를 얻는 법. 수치는 게임 데이터에서 읽는다. */
import { AMMO, ARMORED_HP, BUILDINGS, DEFENSE, ItemId, TURRET_STATS, TileObjectType, getItemDefinition, getObjectDefinition, type TurretKind } from '../../core';
import type { CraftedSpec, Prop } from '../../core/combat/crafted';
import { findEntry, itemEntryId, type Line } from './handbookData';
import { getItemIconUrl } from './pixelUiSprites';

type Building = (typeof BUILDINGS)[number];
const plain = (line: Line | undefined): string => (line ?? []).map((s) => (typeof s === 'string' ? s : s.text)).join('');

/** 안내서의 첫 문단. */
export const whatIs = (item: ItemId): string => plain(findEntry(itemEntryId(item))?.what[0]);

/** 연결기가 없어도 되는 건물. 나머지는 이어야 움직인다. */
const FREE: ReadonlySet<string> = new Set(['workshop', 'workshop_adv', 'workshop_elite', 'connector', 'armored_connector', 'wood_wall', 'stone_wall', 'reinforced_wall', 'steel_wall', 'great_wall', 'gate', 'spikes', 'bog', 'stone_thrower', 'torch', 'chest', 'outpost']);
const STURDY: ReadonlySet<string> = new Set(['wood_wall', 'stone_wall', 'reinforced_wall', 'steel_wall', 'great_wall', 'gate', 'connector', 'armored_connector']);
const round = (n: number): number => Math.round(n * 10) / 10;

/** 건물의 능력치. 견줄 것이 없으면 빈 문자열. */
export function buildingStats(b: Building): string {
  if (b.object === TileObjectType.Turret) {
    const t = TURRET_STATS[(b.kind as TurretKind | undefined) ?? 'arrow'];
    return `피해 ${t.damage} · ${round(t.interval)}초마다\n사거리 ${round(t.range)}칸`;
  }
  if (b.id === 'stone_thrower') return `피해 ${DEFENSE.THROW_DAMAGE} · ${DEFENSE.THROW_SECONDS}초마다\n사거리 ${DEFENSE.THROW_RANGE}칸`;
  if (b.id === 'spikes') return `피해 ${DEFENSE.SPIKE_DAMAGE} · ${DEFENSE.SPIKE_SECONDS}초마다`;
  return STURDY.has(b.id) ? `체력 ${getObjectDefinition(b.object).maxHp * (b.kind === 'armored' ? ARMORED_HP : 1)}` : '';
}
/** 놓고 나서 멈춰 있지 않게 미리 알려 줄 것. */
export function buildingNeeds(b: Building): string {
  if (FREE.has(b.id)) return '';
  const thirsty = b.object === TileObjectType.Turret && b.kind !== 'laser' && b.kind !== 'steam';
  return `연결기가 닿아야 움직여요${thirsty ? `. 탄약고가 비면 피해가 ${Math.round(AMMO.DRY_DAMAGE * 100)}%로 줄어요` : ''}`;
}

/** 재료 칸이 물건의 무엇을 정하는지. */
export function partRole(spec: CraftedSpec, prop: Prop): string {
  if (spec.kind === 'food') return '회복량과 효과가 가는 시간을 정해요';
  if (prop === 'boss') return '넣은 보스의 힘이 깃들어요';
  if (spec.id === 'backpack') return prop === 'sheet' ? '질길수록 멀리서 캔 것이 더 많아져요' : '질길수록 조금 더 많아져요';
  if (spec.kind === 'arrow') return prop === 'hard' ? '피해와 적에게 옮는 특성을 정해요' : prop === 'long' ? '사거리를 정해요' : '재료 레벨만 보태요';
  if (prop === 'string') return '내구를 정해요. 높을수록 오래 써요';
  if (spec.kind === 'wear') return prop === 'plate' ? '좋을수록 옷의 효과가 커져요' : '좋을수록 효과가 커지고, 날씨를 막는 재료도 있어요';
  if (prop === 'hard') return spec.kind === 'weapon' ? '피해를 정해요' : spec.id === 'wrench' ? '고치는 힘을 정해요' : spec.id === 'hammer' ? '레벨이 높을수록 더 좋은 재료를 두드려요' : '캐는 힘을 정해요';
  return spec.kind === 'weapon' ? '빠르기와 닿는 거리를 정해요' : '일하는 빠르기를 정해요';
}

/** 안내서의 말이 길거나 여러 곳인 재료는 가장 쉬운 길 하나만 짧게. */
const EASY: Partial<Record<ItemId, string>> = {
  [ItemId.Wood]: '벌목 도끼로 나무를 베어요',
  [ItemId.Stone]: '곡괭이로 바위를 캐요',
  [ItemId.Fiber]: '풀을 맨손으로 뜯어요',
  [ItemId.Twig]: '나무에서 맨손으로 주워요',
  [ItemId.Pebble]: '바위에서 맨손으로 주워요',
  [ItemId.CopperOre]: '붉은 크리스탈 광맥을 곡괭이로 캐요. 곁에 채굴기를 놓아도 돼요',
  [ItemId.IronOre]: '암석 지대의 철 광맥을 곡괭이로 캐요. 곁에 채굴기를 놓아도 돼요',
  [ItemId.RareOre]: '티타늄 광맥을 쇠날 곡괭이로 캐요',
  [ItemId.IronIngot]: '이어진 용광로가 창고의 철 광석을 구워요',
  [ItemId.RareIngot]: '이어진 용광로가 창고의 티타늄 광석을 구워요',
  [ItemId.Glass]: '이어진 용광로가 창고의 석영을 구워요',
  [ItemId.MechanicalPart]: '이어진 조립기가 철 주괴와 크리스탈로 만들어요',
  [ItemId.AlloyPlate]: '4시대부터 이어진 조립기가 만들어요',
  [ItemId.NestCrystal]: '외계 둥지를 부수거나 괴수 굴의 주인을 잡아요',
  [ItemId.BossHeart]: '대습격을 이기거나 거대 둥지의 여왕을 잡아요',
  [ItemId.Crystal]: '결정 동굴의 광맥을 캐요. 2시대부터 생겨요',
  [ItemId.BlackIron]: '지하 2층의 광맥을 쇠날 곡괭이로 캐요. 스킬 ‘흑철 캐기’가 필요해요',
  [ItemId.FrostIron]: '지하 3층의 광맥을 쇠날 곡괭이로 캐요. 스킬 ‘심층 광맥’이 필요해요',
  [ItemId.HeartStone]: '지하 4층의 광맥을 쇠날 곡괭이로 캐요. 스킬 ‘전설 재료’가 필요해요',
  [ItemId.Herb]: '텃밭에서 길러요',
  [ItemId.Mushroom]: '야생 발광 버섯을 맨손으로 따요',
  [ItemId.GlowWood]: '빛나는 나무를 벌목 도끼로 베어요',
  [ItemId.CrystalWood]: '결정수를 벌목 도끼로 베어요',
};
/** 그 재료를 얻는 법 한 줄. */
export const whereFrom = (id: ItemId): string => EASY[id] ?? plain(findEntry(itemEntryId(id))?.from[0]).replace(/^채집: /, '');

/** 모자란 재료마다 얻는 법. 창이 길어지지 않게 둘까지만 적는다. */
export function lackHints(ids: readonly ItemId[]): HTMLElement | null {
  const lines = [...new Set(ids)].map((id) => [id, whereFrom(id)] as const).filter(([, text]) => text).slice(0, 2);
  if (!lines.length) return null;
  const list = document.createElement('ul');
  list.className = 'craft-lack';
  for (const [id, text] of lines) {
    const row = document.createElement('li'), img = document.createElement('img'), words = document.createElement('span'), name = document.createElement('b');
    img.src = getItemIconUrl(id); img.alt = ''; img.draggable = false;
    name.textContent = getItemDefinition(id).displayName;
    words.append(name, text);
    row.append(img, words);
    list.append(row);
  }
  return list;
}
