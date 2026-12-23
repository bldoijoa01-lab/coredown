import { FEATURES, ItemId, findBuilding, nextPrologueWave, PROLOGUE_START, prologueWaveFlag } from '../../core';

/** 불시착한 개척자에게 관제사가 무전으로 지금 할 일 하나만 알려 준다. */
export const RADIO_CALLER = '관제사 도담';

export interface StarterState {
  readonly hasCore: boolean;
  readonly turrets: number;
  readonly coreLevel: number;
  readonly flags: ReadonlySet<string>;
  /** 접속한 인원. 2명 이상이면 코어 설치에 모두의 동의가 필요하다. */
  readonly players: number;
  /** 내 가방. 창·곡괭이 같은 개인 장비는 이것만 본다. */
  count(id: ItemId): number;
  readonly furnaces: number;
  /** 추락 지점에 아직 안 연 화물 상자 수. 남아 있으면 채집보다 먼저 안내한다. */
  readonly crates?: number;
  /** 기지 자리가 추락한 함선으로 정해진 월드인지. */
  readonly shipBase?: boolean;
  /** 내가 한 번이라도 걸어 봤는지. 조작은 사람마다 익힌다. */
  readonly moved?: boolean;
  /** 협동 월드인지. 늦게 합류한 사람에게만 따로 안내한다. */
  readonly shared: boolean;
  /** 이 월드에서 창과 곡괭이를 한 번 갖춘 적이 있는지. */
  readonly geared: boolean;
  /** 지금 첫 습격을 막는 중인지(적이 남아 있음). */
  readonly underAttack?: boolean;
  /** 건물 목록으로 짓는 규칙인지. */
  readonly teamBuild?: boolean;
  /** 채굴기를 놓았는지, 하나라도 이어졌는지, 만들어 둔 탄약이 있는지. */
  readonly minerBuilt?: boolean;
  readonly minerLinked?: boolean;
  readonly ammoReady?: boolean;
  /** 첫 밤을 넘겼는지. */
  readonly firstNightDone?: boolean;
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
const CRATE_COUNT = 3;
const SALVAGE = '추락한 함선 옆 화물 상자를 가리키고 우클릭을 눌러 열어. 안에 든 건 Shift+클릭으로 가방에 담아.';
const NAMES: Partial<Record<ItemId, string>> = {
  [ItemId.Wood]: '목재', [ItemId.Stone]: '돌', [ItemId.Fiber]: '섬유', [ItemId.CopperIngot]: '구리 주괴', [ItemId.CopperOre]: '구리 광석',
};

const SPEARS = [ItemId.WoodSpear, ItemId.CopperSword, ItemId.IronSword, ItemId.BoltRifle, ItemId.Shotgun, ItemId.StormSpear, ItemId.FrostBlade, ItemId.BurstRifle];
const PICKAXES = [ItemId.StonePickaxe, ItemId.CopperPickaxe, ItemId.IronPickaxe];

export function hasStarterGear(count: (id: ItemId) => number): boolean {
  return [SPEARS, PICKAXES].every((ids) => ids.some((id) => count(id) > 0));
}

export function starterTask(s: StarterState): StarterTask | null {
  // 첫 두 번의 습격이 있는 월드는 포탑을 선물로 받으므로, 용광로까지를 팀 진도로 본다.
  const prologue = s.flags.has(PROLOGUE_START);
  const defense = prologue ? prologueTask(s) : null;
  if (defense) return defense;
  if (s.teamBuild && s.shipBase) return teamTask(s);
  // 팀이 첫 포탑을 넘어선 뒤에는, 늦게 온 사람의 개인 장비만 챙긴다.
  const teamAhead = s.coreLevel > 1 || (prologue ? s.furnaces > 0 || s.flags.has('built:furnace') : s.turrets > 0);
  if (teamAhead && (!s.shared || s.geared || hasStarterGear((id) => s.count(id)))) return null;
  // 팀 설비는 설치 기록으로 본다. 참가자 화면에는 동료의 가방이 전달되지 않는다.
  const furnace = s.furnaces > 0 || s.flags.has('built:furnace');
  const bench = furnace || s.flags.has('built:workbench');
  const teammateMade = (recipe: string, item: ItemId): boolean => s.players > 1 && s.flags.has(`craft:${recipe}`) && s.count(item) === 0;
  const has = (...ids: ItemId[]): boolean => ids.some((id) => s.count(id) > 0);
  // 개인 장비는 늦게 합류한 사람도 각자 만들도록 내 가방만 본다.
  const spear = has(...SPEARS);
  const pickaxe = has(...PICKAXES);
  const done = [spear, s.hasCore, pickaxe, bench, furnace];
  if (teamAhead) {
    const need: readonly [ItemId, number][] = spear
      ? [[ItemId.Wood, 3], [ItemId.Fiber, 2]]
      : [[ItemId.Wood, 4], [ItemId.Stone, 2], [ItemId.Fiber, 2]];
    const materials = need.map(([id, n]) => ({ name: NAMES[id] ?? '', have: Math.min(n, s.count(id)), need: n }));
    const craft = materials.every((m) => m.have >= m.need);
    const item = spear ? '돌 곡괭이' : '목재/돌 창';
    return {
      step: spear ? 2 : 1, total: 2, materials, craft,
      title: `합류 준비: ${spear ? '곡괭이' : '창'} 만들기`,
      how: `왔구나! 팀은 벌써 코어 Lv${s.coreLevel}, 포탑 ${s.turrets}개야. 네 장비부터 챙겨. ${craft ? `C를 눌러 ‘${item}’를 만들어.` : s.crates ? SALVAGE : GATHER}`,
    };
  }
  const step = done.indexOf(false) < 0 ? done.length : done.indexOf(false);
  // 함선 월드는 움직이기 → 화물 상자 → 기지 가동으로 조작부터 익힌 뒤 장비를 만든다.
  const total = s.shipBase ? 8 : done.length + 1;
  if (s.shipBase && !s.hasCore && !teamAhead) return landingTask(s, total);

  const task = (title: string, how: string, needs: readonly [ItemId, number][] = [], ready = how): StarterTask => {
    const materials = needs.map(([id, need]) => ({ name: NAMES[id] ?? '', have: Math.min(need, s.count(id)), need }));
    const enough = materials.length > 0 && materials.every((m) => m.have >= m.need);
    return { step: s.shipBase ? (step === 0 ? 4 : step + 3) : step + 1, total, title, how: enough ? ready : how.includes(GATHER) && s.crates ? how.replace(GATHER, SALVAGE) : how, materials, craft: enough };
  };
  if (prologue && step >= done.length) return null;
  switch (step) {
    case 0: return task('몸을 지킬 창 만들기', `${s.shipBase ? '기지가 켜졌어, 잘했어.' : '들려? 살아 있구나! WASD로 움직여 봐.'} 뭐가 나올지 모르니 창부터 만들자. ${GATHER}`,
      [[ItemId.Wood, 4], [ItemId.Stone, 2], [ItemId.Fiber, 2]], '재료는 다 모였네. C를 눌러 ‘목재/돌 창’을 만들어.');
    case 1:
      if (s.players > 1) {
        return task('기지 코어 설치하기', s.count(ItemId.CoreKit) > 0
          ? '네가 코어 키트를 갖고 있어. 1번을 누르고 빈 땅을 클릭해 후보를 잡아. 모두 가까이에서 OK해야 설치돼.'
          : '코어 키트는 동료에게 있어. 후보가 잡히면 가까이 가서 ‘OK 동의’를 눌러.');
      }
      return task('기지 코어 설치하기', '이제 버틸 자리가 필요해. 1번을 누르고 빈 땅을 클릭해. 코어를 켜기 전엔 그놈들이 안 오니까 천천히 골라.');
    case 2: return task('돌 곡괭이 만들기', `코어 신호 잡혔어, 잘했어. 광석을 캐려면 곡괭이가 있어야 해. ${GATHER}`,
      [[ItemId.Wood, 3], [ItemId.Fiber, 2]], '됐다. C를 눌러 ‘돌 곡괭이’를 만들어.');
    case 3: if (teammateMade('workbench', ItemId.WorkbenchItem)) {
        return task('작업대 기다리기', '동료가 작업대를 갖고 있어. 놓을 때까지 돌이랑 목재를 더 모아 둬.');
      }
      return s.count(ItemId.WorkbenchItem) > 0
      ? task('작업대 놓기', '아래 칸에서 작업대를 골라 코어 근처 땅에 놔.')
      : task('작업대 만들기', `제대로 된 장비를 만들려면 작업대부터야. ${GATHER}`, [[ItemId.Wood, 4], [ItemId.Stone, 2]], 'C를 눌러 ‘작업대’를 만들어.');
    case 4: if (teammateMade('furnace', ItemId.FurnaceItem)) {
        return task('용광로 기다리기', '동료가 용광로를 갖고 있어. 북동쪽에서 구리 광석을 캐 둬.');
      }
      return s.count(ItemId.FurnaceItem) > 0
      ? task('용광로 놓기', '아래 칸에서 용광로를 골라 땅에 놔.')
      : task('용광로 만들기', `광석을 녹일 불이 필요해. ${GATHER}`, [[ItemId.Stone, 10], [ItemId.Wood, 4]], '작업대 옆에서 C를 눌러 ‘용광로’를 만들어.');
    default: return s.count(ItemId.TurretItem) > 0
      ? task('포탑 세우기', '코어 근처에 세워. 세우면 탄약 없이 알아서 쏴.')
      : task('첫 포탑 만들기', '북동쪽에 구리 반응이 있어. 곡괭이로 캐 와서 용광로(우클릭)에 광석이랑 목재를 넣고 주괴를 구워.',
        [[ItemId.CopperIngot, 6], [ItemId.Stone, 5], [ItemId.Wood, 3]], '작업대 옆에서 C를 눌러 ‘기본 포탑’을 만들어. 거의 다 왔어.');
  }
}

/** 함선 월드의 첫 걸음: 움직이기 → 화물 상자 → 기지 가동. */
function landingTask(s: StarterState, total: number): StarterTask {
  const radio = (order: number, title: string, how: string): StarterTask => ({ step: order, total, title, how, materials: [], craft: false });
  const crates = s.crates ?? 0;
  if (!s.moved) return radio(1, '몸부터 움직여 보기', '들려? 살아 있구나! 여긴 놈들의 땅이야. 버티면서 기지를 키워야 해. 일단 WASD로 움직여 봐.');
  if (crates > 0) {
    return {
      ...radio(2, '화물 상자 비우기', `좋아, 멀쩡하네. ${FEATURES.teamBuild ? '창을 만들 재료가' : '무기 재료랑 비상 포탑, 먹을 빵이'} 상자에 있어. ${SALVAGE}`),
      materials: [{ name: '화물 상자', have: CRATE_COUNT - crates, need: CRATE_COUNT }],
    };
  }
  return radio(3, '함선을 기지로 바꾸기', `이제 버틸 자리가 필요해. 추락한 함선을 가리키고 우클릭을 눌러. 그대로 비상 기지로 접힐 거야.${s.players > 1 ? ' 한 명만 누르면 돼.' : ''}`);
}

/** 건물 목록으로 짓는 규칙의 첫날: 창 → 대포 → 탄약 공장 → 채굴기 → 연결기로 회로를 잇고 첫 밤을 맞는다. */
function teamTask(s: StarterState): StarterTask | null {
  const total = 9;
  if (s.firstNightDone || s.coreLevel > 1) return null;
  const say = (step: number, title: string, how: string, needs: readonly [ItemId, number][] = [], craft = false): StarterTask => {
    const materials = needs.map(([id, need]) => ({ name: NAMES[id] ?? '', have: Math.min(need, s.count(id)), need }));
    return { step, total, title, how, materials, craft: craft && materials.every((m) => m.have >= m.need) };
  };
  const costs = (id: string): [ItemId, number][] => (findBuilding(id)?.cost ?? []).map((c) => [c.id, c.count]);
  const landing = s.hasCore ? null : landingTask(s, total);
  if (landing && landing.step < 3) return landing;
  if (!SPEARS.some((id) => s.count(id) > 0)) {
    return say(3, '몸을 지킬 창 만들기', '서두를 것 없어. 준비가 끝날 때까지 해는 안 져. C를 눌러 ‘목재/돌 창’부터 만들어. 재료는 화물 상자에서 챙긴 걸로 충분해.',
      [[ItemId.Wood, 4], [ItemId.Stone, 2], [ItemId.Fiber, 2]], true);
  }
  if (landing) return { ...landing, step: 4 };
  if (!s.turrets) {
    return say(5, '대포 깔기', '이제 기지를 지킬 차례야. T를 눌러 ‘대포’를 고르고 기지 곁 땅을 눌러. 재료는 팀 창고에 넣어 뒀어.', costs('cannon'));
  }
  if (!s.flags.has('build:ammo')) {
    return say(6, '탄약 공장 짓기', '대포는 그냥도 쏘지만 탄약이 있으면 더 세. T에서 ‘탄약 공장’을 골라 기지 곁에 지어. 기지 8칸 안에 있으면 저절로 이어져.', costs('ammo'));
  }
  if (!s.ammoReady && !s.minerLinked) {
    return say(6, '탄약 만들기', '공장이 창고의 구리로 탄약을 만들고 있어. 구리가 없으면 멈춰. 공장을 우클릭하면 남은 탄약이 보여.', [[ItemId.CopperOre, 1]]);
  }
  if (!s.minerBuilt) {
    return say(7, '채굴기 놓기', '창고의 구리는 곧 떨어져. 캐는 것도 맡기자. 동쪽 바위의 구리 광맥으로 가서 T에서 ‘채굴기’를 고르고 광맥 위를 눌러.', costs('miner'));
  }
  if (!s.minerLinked) {
    if (s.flags.has('build:connector')) {
      return say(8, '연결기로 잇기', '아직 끊겨 있어. 기지에서부터 8칸 안에 하나, 거기서 또 8칸 안에 하나씩 채굴기까지 이어 놔. 놓을 때 보이는 원이 닿는 거리야.', costs('connector'));
    }
    return say(8, '연결기로 잇기', '채굴기가 멀어서 멈춰 있어. T에서 ‘연결기’를 골라 기지와 채굴기 사이에 놔. 8칸 안에 닿으면 이어져서 구리가 알아서 흘러. 기지 가까운 쪽부터 놔.', costs('connector'));
  }
  if (!s.ammoReady) return say(8, '탄약 기다리기', '구리가 들어오고 있어. 공장이 첫 탄약을 만들 때까지 잠깐만 기다려.');
  return say(9, '첫 밤 막기', '회로 완성! 구리가 탄약이 되고 대포로 가. 이제 해가 져. 위쪽 알림의 방향에 벽이랑 포탑을 더 세워. 재료가 모자라면 캐서 코어(우클릭)에 넣어.');
}

/** 첫 두 번의 습격 동안의 교신. 창으로 한 번, 포탑으로 한 번 막는다. */
function prologueTask(s: StarterState): StarterTask | null {
  const next = nextPrologueWave(s.flags);
  const first = next === 0 || (next === 1 && !!s.underAttack && !s.flags.has(prologueWaveFlag(1)));
  const second = next === 1 || (next === null && !!s.underAttack);
  const say = (title: string, how: string, needs: readonly [ItemId, number][] = []): StarterTask => {
    const materials = needs.map(([id, need]) => ({ name: NAMES[id] ?? '', have: Math.min(need, s.count(id)), need }));
    return { step: 0, total: 0, title, how, materials, craft: materials.length > 0 && materials.every((m) => m.have >= m.need) };
  };
  if (first) {
    return SPEARS.some((id) => s.count(id) > 0)
      ? say('첫 습격: 창으로 막기', '온다! 창을 고르고 놈을 향해 클릭해서 찔러. 기지 곁에 있으면 기지도 같이 쏴 줘.')
      : say('첫 습격: 창부터 만들기', '놈들이 신호를 잡았어! C를 눌러 ‘목재/돌 창’을 만들어. 재료는 화물 상자에 있었어.',
        [[ItemId.Wood, 4], [ItemId.Stone, 2], [ItemId.Fiber, 2]]);
  }
  if (second) {
    return s.turrets === 0
      ? say('두 번째 습격: 포탑 세우기', s.teamBuild ? '더 온다! 화물 상자의 포탑을 골라 기지 옆에 세우거나, T를 눌러 ‘화살 포탑’을 지어.' : '더 온다! 화물 상자에서 챙긴 포탑을 골라 기지 옆 땅에 클릭해 세워.')
      : say('두 번째 습격: 포탑 곁에서 버티기', '좋아! 포탑은 알아서 쏴. 새는 놈은 창으로 막아.');
  }
  return null;
}
