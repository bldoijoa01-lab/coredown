import { ItemId } from '../../core';

/** 불시착한 개척자에게 관제사가 무전으로 지금 할 일 하나만 알려 준다. */
export const RADIO_CALLER = '관제사 도담';

export interface StarterState {
  readonly hasCore: boolean;
  readonly turrets: number;
  readonly coreLevel: number;
  readonly flags: ReadonlySet<string>;
  count(id: ItemId): number;
}

export interface StarterTask {
  readonly step: number;
  readonly total: number;
  readonly title: string;
  readonly how: string;
  readonly materials: readonly { readonly name: string; readonly have: number; readonly need: number }[];
  readonly craft: boolean;
}

const GATHER = '2번 칸을 누르고 나무·돌·풀을 마우스로 꾹 눌러 캐.';
const NAMES: Partial<Record<ItemId, string>> = {
  [ItemId.Wood]: '목재', [ItemId.Stone]: '돌', [ItemId.Fiber]: '섬유', [ItemId.CopperIngot]: '구리 주괴',
};

export function starterTask(s: StarterState): StarterTask | null {
  if (s.turrets > 0 || s.coreLevel > 1) return null;
  const made = (recipe: string, item: ItemId): boolean => s.flags.has(`craft:${recipe}`) || s.count(item) > 0;
  const placed = (recipe: string, item: ItemId): boolean => s.flags.has(`craft:${recipe}`) && s.count(item) === 0;
  const furnace = placed('furnace', ItemId.FurnaceItem);
  const bench = furnace || placed('workbench', ItemId.WorkbenchItem);
  const pickaxe = bench || made('stone_pickaxe', ItemId.StonePickaxe);
  const spear = pickaxe || made('wood_spear', ItemId.WoodSpear);
  const done = [spear || s.hasCore, s.hasCore, pickaxe, bench, furnace];
  const step = done.indexOf(false) < 0 ? done.length : done.indexOf(false);

  const task = (title: string, how: string, needs: readonly [ItemId, number][] = [], ready = how): StarterTask => {
    const materials = needs.map(([id, need]) => ({ name: NAMES[id] ?? '', have: Math.min(need, s.count(id)), need }));
    const enough = materials.length > 0 && materials.every((m) => m.have >= m.need);
    return { step: step + 1, total: done.length + 1, title, how: enough ? ready : how, materials, craft: enough };
  };
  switch (step) {
    case 0: return task('몸을 지킬 창 만들기', `들려? 살아 있구나! WASD로 움직여 봐. 뭐가 나올지 모르니 창부터 만들자. ${GATHER}`,
      [[ItemId.Wood, 4], [ItemId.Stone, 2], [ItemId.Fiber, 2]], '재료는 다 모였네. C를 눌러 ‘목재/돌 창’을 만들어.');
    case 1: return task('기지 코어 설치하기', '이제 버틸 자리가 필요해. 1번을 누르고 빈 땅을 클릭해. 코어를 켜기 전엔 그놈들이 안 오니까 천천히 골라.');
    case 2: return task('돌 곡괭이 만들기', `코어 신호 잡혔어, 잘했어. 광석을 캐려면 곡괭이가 있어야 해. ${GATHER}`,
      [[ItemId.Wood, 3], [ItemId.Fiber, 2]], '됐다. C를 눌러 ‘돌 곡괭이’를 만들어.');
    case 3: return s.count(ItemId.WorkbenchItem) > 0
      ? task('작업대 놓기', '아래 칸에서 작업대를 골라 코어 근처 땅에 놔.')
      : task('작업대 만들기', `제대로 된 장비를 만들려면 작업대부터야. ${GATHER}`, [[ItemId.Wood, 4], [ItemId.Stone, 2]], 'C를 눌러 ‘작업대’를 만들어.');
    case 4: return s.count(ItemId.FurnaceItem) > 0
      ? task('용광로 놓기', '아래 칸에서 용광로를 골라 땅에 놔.')
      : task('용광로 만들기', `광석을 녹일 불이 필요해. ${GATHER}`, [[ItemId.Stone, 10], [ItemId.Wood, 4]], '작업대 옆에서 C를 눌러 ‘용광로’를 만들어.');
    default: return s.count(ItemId.TurretItem) > 0
      ? task('포탑 세우기', '코어 근처에 세워. 그다음 기본 탄약을 만들어서 포탑을 보고 E로 넣어.')
      : task('첫 포탑 만들기', '북동쪽에 구리 반응이 있어. 곡괭이로 캐 와서 용광로(E)에 광석이랑 목재를 넣고 주괴를 구워.',
        [[ItemId.CopperIngot, 6], [ItemId.Stone, 5], [ItemId.Wood, 3]], '작업대 옆에서 C를 눌러 ‘기본 포탑’을 만들어. 거의 다 왔어.');
  }
}
