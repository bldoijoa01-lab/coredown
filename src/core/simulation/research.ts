/** 개편 4단계 ④: 연구와 다섯 시대. 한 번 연 연구와 시대는 잃지 않는다. */
import { ItemId } from '../items/itemTypes';

export type ResearchId = 'repair_tower' | 'furnace' | 'planter' | 'better_miner' | 'assembler' | 'cannon' | 'ammo' | 'frost' | 'flame' | 'turret_tune' | 'sniper' | 'long_link' | 'outpost';
export interface ResearchSpec {
  readonly id: ResearchId;
  readonly era: number;
  readonly name: string;
  readonly desc: string;
  readonly optional?: boolean;
  readonly cost: readonly { readonly id: ItemId; readonly count: number }[];
  /** 이 연구로 열리는 건물. */
  readonly unlocks: readonly string[];
}

const c = (id: ItemId, count: number) => ({ id, count });

export const RESEARCH: readonly ResearchSpec[] = [
  { id: 'repair_tower', era: 1, name: '수리 탑', desc: '주변 건물을 천천히 고치는 탑', cost: [c(ItemId.Wood, 150), c(ItemId.Stone, 150), c(ItemId.CopperOre, 40)], unlocks: ['repair_tower'] },
  { id: 'furnace', era: 1, name: '용광로', desc: '광석을 주괴로 구워요', cost: [c(ItemId.Wood, 100), c(ItemId.Stone, 100)], unlocks: ['furnace'] },
  { id: 'planter', era: 1, name: '텃밭', desc: '작물을 길러요', cost: [c(ItemId.Wood, 120), c(ItemId.Stone, 60)], unlocks: ['planter'] },
  { id: 'better_miner', era: 1, name: '나은 채굴기', desc: '채굴기·채집기가 30% 빨라져요. 시대를 올리는 데는 필요 없어요.', cost: [c(ItemId.Wood, 250), c(ItemId.Stone, 200), c(ItemId.CopperOre, 80)], unlocks: [], optional: true },
  { id: 'assembler', era: 2, name: '조립기', desc: '주괴로 기계 부품을 만들어요', cost: [c(ItemId.Stone, 400), c(ItemId.IronIngot, 80)], unlocks: ['assembler'] },
  { id: 'cannon', era: 2, name: '강철 포탄', desc: '대포의 피해 +25%', cost: [c(ItemId.Stone, 400), c(ItemId.CopperOre, 120), c(ItemId.IronIngot, 60)], unlocks: [] },
  { id: 'ammo', era: 2, name: '특수탄', desc: '제작소에서 관통탄·화염탄·냉기탄을 만들어요', cost: [c(ItemId.CopperOre, 100), c(ItemId.IronIngot, 120)], unlocks: [] },
  { id: 'frost', era: 2, name: '냉각 포탑', desc: '적을 느리게 해요', cost: [c(ItemId.IronIngot, 100), c(ItemId.Glass, 50)], unlocks: ['frost'] },
  { id: 'outpost', era: 2, name: '전초기지', desc: '먼 곳에 기지를 세워 새 자원을 캐요', cost: [c(ItemId.Wood, 300), c(ItemId.Stone, 300), c(ItemId.IronIngot, 40)], unlocks: ['outpost'] },
  { id: 'flame', era: 3, name: '화염 포탑', desc: '짧은 거리에서 떼를 태워요', cost: [c(ItemId.IronIngot, 200), c(ItemId.Glass, 100)], unlocks: ['flame'] },
  { id: 'turret_tune', era: 3, name: '포탑 조율', desc: '모든 포탑의 피해 +15%', cost: [c(ItemId.CopperOre, 300), c(ItemId.MechanicalPart, 80)], unlocks: [] },
  { id: 'sniper', era: 4, name: '저격 포탑', desc: '대장과 중장갑을 뚫어요', cost: [c(ItemId.MechanicalPart, 250), c(ItemId.Glass, 200)], unlocks: ['sniper'] },
  { id: 'long_link', era: 4, name: '장거리 연결기', desc: '연결 거리가 8칸에서 11칸으로', cost: [c(ItemId.MechanicalPart, 200), c(ItemId.Glass, 150), c(ItemId.IronIngot, 300)], unlocks: [] },
];

export const ERA_NAMES = ['개척', '제련', '정밀', '첨단', '우주'] as const;
/** 대습격은 시대에 맞춰 다섯 번이다. */
export const MAX_TIER = 5;
export const RESEARCH_EFFECT = { MINER: 1.3, TURRET: 1.15, CANNON: 1.25, LONG_LINK: 11 } as const;
/** 연구소 하나가 1초에 자원 종류마다 넣는 양. */
export const LAB_PER_SECOND = 2;

export interface TechState {
  /** 연구 목록 판. 2부터 냉각·화염이 나뉘었고, 3부터 수리 탑이 있다. */
  v?: 2 | 3;
  done: ResearchId[];
  current: ResearchId | null;
  /** 연구마다 지금까지 넣은 자원. 바꿔도 남는다. */
  paid: Partial<Record<ResearchId, Partial<Record<ItemId, number>>>>;
}
export const createTech = (): TechState => ({ v: 3, done: [], current: null, paid: {} });
/** 옛 저장의 '냉각·화염'은 둘로 나누고, 이미 넘은 시대를 잃지 않게 한다. */
export const cloneTech = (t: TechState): TechState => {
  const old = t.done as string[];
  let done = old.flatMap((id) => id === 'frost_flame' ? ['frost', 'flame'] : [id]) as ResearchId[];
  if (!t.v && ['assembler', 'cannon', 'ammo', 'outpost'].every((id) => old.includes(id)) && !done.includes('frost')) done = [...done, 'frost'];
  // 1시대를 이미 마친 팀은 새로 생긴 1시대 연구 때문에 시대가 내려가지 않는다.
  if ((t.v ?? 0) < 3 && ['furnace', 'planter', 'better_miner'].every((id) => done.includes(id as ResearchId)) && !done.includes('repair_tower')) done = [...done, 'repair_tower'];
  return { v: 3, done, current: (t.current as string | null) === 'frost_flame' ? 'frost' : t.current,
    paid: Object.fromEntries(Object.entries(t.paid).map(([k, v]) => [k, { ...v }])) };
};

export const findResearch = (id: string): ResearchSpec | undefined => RESEARCH.find((r) => r.id === id);
export const researchFor = (buildingId: string): ResearchSpec | undefined => RESEARCH.find((r) => r.unlocks.includes(buildingId));

/** 지금 시대(1~5). 앞 시대의 연구를 모두 마치고 그만큼 대습격을 이겨야 넘어간다. */
/** 그 시대에서 넘어가려면 지금까지 찾았어야 하는 고대 칩 수. 원정에서만 나오고 쓰이지 않고 남는다. */
export const ERA_CHIPS = [0, 0, 1, 3, 5] as const;

export function currentEra(done: readonly ResearchId[], tier: number, data = 0): number {
  let era = 1;
  while (era < ERA_NAMES.length && tier >= era && data >= ERA_CHIPS[era]! && RESEARCH.every((r) => r.era !== era || r.optional || done.includes(r.id))) era += 1;
  return era;
}
