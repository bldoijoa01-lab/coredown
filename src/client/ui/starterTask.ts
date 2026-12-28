import { CORE_OUT, CORE_UPGRADE_COSTS, ItemId, LESSON, type LessonStep, findBuilding, getItemDefinition, nextPrologueWave, PROLOGUE_START, prologueWaveFlag, type FirstNightAct } from '../../core';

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
  /** 지금 밤인지. */
  readonly night?: boolean;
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
  /** 앞 할 일을 말하는 도중에 끝냈을 때, 이 말로 받아 넘긴다. */
  readonly quick?: string;
}

const GATHER = '나무·돌·풀을 눌러 채집해. 멀리 있어도 걸어가서 캐.';
const CRATE_COUNT = 3;
const SALVAGE = '추락한 함선 옆 화물 상자를 가리키고 우클릭을 눌러 열어. 안에 든 건 Shift+클릭으로 가방에 담아. 나무나 바위를 눌러 육각형 칸이 뜨면 거기서 하나씩 주워도 돼.';
const NAMES: Partial<Record<ItemId, string>> = {
  [ItemId.Twig]: '나뭇가지', [ItemId.Pebble]: '잔돌', [ItemId.Wood]: '목재', [ItemId.Stone]: '돌', [ItemId.Fiber]: '섬유', [ItemId.CopperOre]: '붉은 크리스탈',
};

export const SPEARS = [ItemId.WoodSpear, ItemId.CopperSword, ItemId.IronSword, ItemId.BattleAxe, ItemId.Club, ItemId.Bow, ItemId.StormSpear, ItemId.FrostBlade, ItemId.BurstRifle, ItemId.GreatSword];
const PICKAXES = [ItemId.StonePickaxe, ItemId.CopperPickaxe, ItemId.IronPickaxe, ItemId.BronzePickaxe, ItemId.ResonantPickaxe];
const HATCHETS = [ItemId.StoneAxe, ItemId.CopperAxe, ItemId.IronAxe];
const KNIVES = [ItemId.StoneKnife, ItemId.IronKnife];

export function hasStarterGear(count: (id: ItemId) => number): boolean {
  return [SPEARS, PICKAXES].every((ids) => ids.some((id) => count(id) > 0));
}

export function starterTask(s: StarterState): StarterTask | null {
  // 첫 두 번의 습격이 있는 월드는 포탑을 선물로 받으므로, 용광로까지를 팀 진도로 본다.
  const prologue = s.flags.has(PROLOGUE_START);
  const defense = prologue ? prologueTask(s) : null;
  if (defense) return defense;
  if (s.teamBuild && s.shipBase) {
    const first = teamTask(s);
    if (first) return first;
  }
  // 팀이 첫 포탑을 넘어선 뒤에는, 늦게 온 사람의 개인 장비만 챙긴다.
  const teamAhead = (s.teamBuild && s.shipBase) || s.coreLevel > 1 || (prologue ? s.furnaces > 0 || s.flags.has('built:furnace') : s.turrets > 0);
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
    const need: readonly [ItemId, number][] = [[ItemId.Twig, 2], [ItemId.Pebble, 2], [ItemId.Fiber, 2]];
    const materials = need.map(([id, n]) => ({ name: NAMES[id] ?? '', have: Math.min(n, s.count(id)), need: n }));
    const craft = materials.every((m) => m.have >= m.need);
    return {
      step: spear ? 2 : 1, total: 2, materials, craft,
      title: `합류 준비: ${spear ? '곡괭이' : '창'} 만들기`,
      how: `왔구나! 팀은 벌써 코어 Lv${s.coreLevel}, 포탑 ${s.turrets}개야. 네 장비부터 챙겨. ${craft ? `C를 눌러 ‘골라 만들기’에서 만들어.` : s.crates ? SALVAGE : GATHER}`,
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
      [[ItemId.Twig, 2], [ItemId.Pebble, 2], [ItemId.Fiber, 2]], '재료는 다 모였네. C를 눌러 ‘골라 만들기’에서 ‘창’을 만들어.');
    case 1:
      if (s.players > 1) {
        return task('기지 코어 설치하기', s.count(ItemId.CoreKit) > 0
          ? '네가 코어 키트를 갖고 있어. 1번을 누르고 빈 땅을 클릭해 후보를 잡아. 모두 가까이에서 OK해야 설치돼.'
          : '코어 키트는 동료에게 있어. 후보가 잡히면 가까이 가서 ‘OK 동의’를 눌러.');
      }
      return task('기지 코어 설치하기', '이제 버틸 자리가 필요해. 1번을 누르고 빈 땅을 클릭해. 코어를 켜기 전엔 그놈들이 안 오니까 천천히 골라.');
    case 2: return task('돌 곡괭이 만들기', `코어 신호 잡혔어, 잘했어. 광석을 캐려면 곡괭이가 있어야 해. ${GATHER}`,
      [[ItemId.Twig, 2], [ItemId.Pebble, 2], [ItemId.Fiber, 2]], '됐다. C를 눌러 ‘골라 만들기’에서 ‘곡괭이’를 만들어.');
    case 3: if (teammateMade('workbench', ItemId.WorkbenchItem)) {
        return task('작업대 기다리기', '동료가 작업대를 갖고 있어. 놓을 때까지 돌이랑 목재를 더 모아 둬.');
      }
      return s.count(ItemId.WorkbenchItem) > 0
      ? task('작업대 놓기', '아래 칸에서 작업대를 골라 코어 근처 땅에 놔.')
      : task('작업대 만들기', `제대로 된 장비를 만들려면 작업대부터야. ${GATHER}`, [[ItemId.Wood, 4], [ItemId.Stone, 2]], 'C를 눌러 ‘작업대’를 만들어.');
    case 4: if (teammateMade('furnace', ItemId.FurnaceItem)) {
        return task('용광로 기다리기', '동료가 용광로를 갖고 있어. 함선 옆에서 붉은 크리스탈을 캐 둬.');
      }
      return s.count(ItemId.FurnaceItem) > 0
      ? task('용광로 놓기', '아래 칸에서 용광로를 골라 땅에 놔.')
      : task('용광로 만들기', `광석을 녹일 불이 필요해. ${GATHER}`, [[ItemId.Stone, 10], [ItemId.Wood, 4]], '작업대 옆에서 C를 눌러 ‘용광로’를 만들어.');
    default: return s.count(ItemId.TurretItem) > 0
      ? task('포탑 세우기', '코어 근처에 세워. 세우면 탄약 없이 알아서 쏴.')
      : task('첫 포탑 만들기', '함선 옆 붉은 광맥을 눌러 캐 와.',
        [[ItemId.CopperOre, 6], [ItemId.Stone, 5], [ItemId.Wood, 3]], '작업대 옆에서 C를 눌러 ‘기본 포탑’을 만들어. 거의 다 왔어.');
  }
}

/** 함선 월드의 첫 걸음: 움직이기 → 화물 상자 → 기지 가동. */
function landingTask(s: StarterState, total: number): StarterTask {
  const fall = '찾았다! 여기가 네 구조선 본체야. 신호를 맞고도 코어는 살아 있어.';
  const radio = (order: number, title: string, how: string): StarterTask => ({ step: order, total, title, how, materials: [], craft: false });
  const crates = s.crates ?? 0;
  if (s.flags.has(CORE_OUT)) {
    return radio(3, '기지 자리 고르기', s.count(ItemId.CoreKit) > 0
      ? '코어를 뽑아 들었네! 이제 네가 고르는 거야. 나무랑 바위가 가깝고 놈들이 한쪽으로만 올 만한 곳이면 더 좋아. 마음에 들면 코어를 손에 들고 빈 땅을 눌러. 급할 건 없어. 세우기 전엔 해가 안 져.'
      : '동료가 코어를 들고 나갔어. 같이 다니면서 기지 자리를 골라 봐. 마음이 바뀌면 함선을 우클릭해서 여기에 켜도 돼.');
  }
  if (!s.moved) return radio(1, '몸부터 움직여 보기', `${fall} WASD로 움직여 봐.`);
  if (crates > 0) {
    return {
      ...radio(2, '화물 상자 비우기', `${SPEARS.some((id) => s.count(id) > 0) ? `${crates === CRATE_COUNT ? `${fall} ` : ''}기지를 켜기 전에 챙길 게 있어. 쓸 만한 물건이` : crates === CRATE_COUNT ? `${fall} 우선 창부터 만들자. 재료가` : '좋아, 그렇게. 창을 만들 재료가'} 상자에 있어. ${SALVAGE}`),
      materials: [{ name: '화물 상자', have: CRATE_COUNT - crates, need: CRATE_COUNT }],
    };
  }
  return radio(3, '함선을 기지로 바꾸기', `이 함선은 다시 못 날아. 그래도 코어를 켜면 그 둘레에선 신호가 막혀서 기계가 돌아가. 함선을 가리키고 우클릭을 눌러. 여기서 바로 켜도 되고, 코어만 들고 가서 마음에 드는 데 세워도 돼.${s.players > 1 ? ' 한 명만 누르면 돼.' : ''}`);
}

/** 도담이 말하는 사이에 다 주웠을 때 먼저 하는 말. */
const QUICK = '어, 벌써 다 주웠어? 손 빠르네!';

/** 처음 온 사람의 배우기: 구조선에서 함께 탄 사람들과 인사하고 직업을 고른 뒤, 떨어진 본체 곁에서 창과 도끼를 만들어 작은 적을 잡는다. */
export function lessonTask(s: { readonly step: LessonStep; readonly progress: number; readonly moved: boolean; readonly crates: number; readonly night: boolean; /** 구조선 안. */ readonly training?: boolean; readonly base?: boolean; count(id: ItemId): number }): StarterTask {
  const total = 5, say = (step: number, title: string, how: string, materials: StarterTask['materials'] = []): StarterTask => ({ step, total, title, how, materials, craft: false });
  if (s.step === 'talk') {
    if (!s.moved && !s.progress) return say(1, '자리에서 일어나기', '일어났어? 난 관제사 도담이야. 꼬박 하루를 잤어. 조금 있으면 저 별에 내려. WASD로 움직여서 몸부터 풀어.');
    return say(2, '함께 탄 사람들과 인사하기', s.progress ? '좋아, 그렇게. 한 사람 더 눌러 봐. 옆 칸에도 있어.' : '사라진 다섯 사람, 우리가 꼭 찾자. 같이 갈 사람들이랑 인사부터 해. 가까이 가서 눌러 봐.', [
      { name: '말 걸기', have: s.progress, need: LESSON.HELLO }]);
  }
  if (s.step === 'job') {
    if (!s.training) return say(3, '직업 고르기', '네가 맡을 일을 하나 골라. 그다음엔 가방의 ‘스킬’에서 하나씩 배우면 돼.');
    return { ...say(3, '장비함에서 맡을 일 고르기', '이제 장비함에서 네가 맡을 일을 골라. 급할 건 없어. 식당칸이랑 조종실도 둘러보고, 사람들한테 말도 걸어 봐.'), quick: QUICK };
  }
  if (s.step === 'spear') {
    const needs = [{ id: ItemId.Twig, count: 2 }, { id: ItemId.Pebble, count: 2 }, { id: ItemId.Fiber, count: 2 }];
    const ready = needs.every((n) => s.count(n.id) >= n.count);
    if (SPEARS.some((id) => s.count(id) > 0)) {
      return taskOf(s, 4, total, '벌목 도끼 만들기', ready ? '창 좋네! 이번엔 도끼야. C를 눌러 ‘골라 만들기’의 도구에서 ‘벌목 도끼’를 만들어. 그러면 나무에서 목재가 나와.' : '창 좋네! 이번엔 도끼를 만들자. 도끼는 나무, 곡괭이는 바위, 칼은 사체를 캐. 가지랑 잔돌이랑 섬유를 더 주워 와.', needs, true);
    }
    // 막 떨어졌을 때는 일을 시키기 전에 살아 있는지부터 묻는다.
    const how = !s.moved ? `살아 있구나, 다행이다! ${s.base ? '저 불빛 보여? 먼저 온 동료들 기지야. 이제 혼자가 아니야.' : '배가 칸칸이 쪼개져서 네가 있던 데만 여기 떨어졌어. 다른 사람들은 내가 찾아볼게.'} WASD로 천천히 움직여 봐.`
      : ready ? '재료는 다 모였네. C를 눌러 ‘골라 만들기’에서 ‘창’을 골라. 날엔 잔돌, 자루엔 나뭇가지, 끈엔 섬유를 넣고 ‘만들기’를 누르면 돼.' : s.crates ? '이제 창을 만들자. 모자란 건 함선 옆 화물 상자에 있어. 상자를 우클릭해 열고 Shift+클릭으로 가방에 담아.' : '창부터 만들 거야. 가지는 나무에서, 잔돌은 바위에서, 섬유는 풀에서 나와. 하나씩 눌러 봐. 육각형 칸이 뜨면 주울 것을 고르면 돼.';
    return taskOf(s, 4, total, '창 만들기', how, needs, true);
  }
  return say(5, '작은 적 하나 잡기', s.night ? '놈들이 와 있어! 창을 들고 하나만 향해 클릭해서 찔러.' : '쉿, 뭔가 와! 무리에서 떨어진 작은 놈이야. 창을 고르고 놈을 향해 클릭해서 찔러. 겁먹지 마.');
}

/** 함께 탄 사람들이 직업을 다 고르기를 기다리는 동안. */
export const partyTask = (ready: number, total: number): StarterTask => ({ step: 3, total: 5, title: `일행 기다리기 ${ready}/${total}`, materials: [], craft: false,
  how: '좋아, 잘 어울려. 이제 일행이 고를 차례야. 다 고르면 곧 도착이니까, 그동안 배 안을 더 둘러보고 있어.' });

/** 첫 밤을 넘긴 아침, 도담의 교신이 끊긴다. 첫 줄은 그 밤을 함께 넘긴 사람만 듣는다. */
export const LOST_WORDS: readonly string[] = [
  '아침이야……! 네가 버텨 냈어. 나 밤새 한숨도 못 잤다니까.',
  '어? 잠깐만. 관제실 불이 전부 꺼졌어. ……문 밖에 누가 있나 봐.',
  '……여긴, 나 혼자인데.',
  '두드리고 있어. 셋. 하나. 셋.',
];

/** 신호를 쫓는 동안 도담에게서 들리는 말. 열쇠는 방금 이른 곳이다(흔적의 번호, 두드린 문, 열린 문). */
export const DODAM_WORDS: Readonly<Record<string, readonly [title: string, line: string]>> = {
  open: ['문 너머의 도담', '……박자가 틀렸어. 너구나. 진짜 너지?'],
  knock: ['문 너머의 도담', '두드리지 마! 너까지…… 세게 하지 마.'],
  3: ['교신기에 남은 말', '세고 있어. 멈추면, 문이 열려.'],
  1: ['교신기에 남은 말', '문을 열었는데, 복도가 없어. 나무만 있어.'],
  2: ['교신기에 남은 말', '밖에서 누가 내 목소리로 날 불러.'],
};

const taskOf = (s: Pick<StarterState, 'count'>, step: number, total: number, title: string, how: string, needs: readonly { id: ItemId; count: number }[] = [], craft = false): StarterTask => {
  const materials = needs.map(({ id, count }) => ({ name: getItemDefinition(id).displayName, have: Math.min(count, s.count(id)), need: count }));
  return { step, total, title, how, materials, craft: craft && materials.every((m) => m.have >= m.need) };
};
const costs = (id: string): readonly { id: ItemId; count: number }[] => findBuilding(id)?.cost ?? [];

/** 첫 밤의 장면마다 도담이 속삭이는 말. 싸우는 동안에는 '첫 밤은 창으로!'가 대신한다. */
export const NIGHT_WORDS: Partial<Record<FirstNightAct, readonly [title: string, how: string]>> = {
  hush: ['불빛 곁으로 돌아오기', '잠깐, 들려? …아무 소리도 안 나. 벌레가 전부 그쳤어. 기지 불빛 곁으로 와. 창은 손에 쥐고.'],
  eyes: ['불빛 밖으로 나가지 않기', '저기, 어둠 속에… 눈이야. 하나가 아니야. 우릴 보고 있어. 다가가지 말고 등을 기지에 붙여.'],
  still: ['숨죽이기', '…눈이 다 꺼졌어. 온다.'],
  lull: ['다친 몸 추스르기', '물러간 게 아니야. 다시 모이고 있어. 숨 돌리고 창 고쳐 쥐어.'],
  calm: ['아침까지 버티기', '…벌레가 다시 울어. 갔나 봐. 첫 개척단의 교신은 이런 밤에 끊겼어. 넌 아직 내 말 듣고 있지? 그럼 됐어.'],
};

/** 첫날에는 짓는 것을 시키지 않는다: 창을 만들고 기지를 켠 뒤, 재료를 모으다가 첫 밤을 창으로 직접 막는다. */
function teamTask(s: StarterState): StarterTask | null {
  const total = 6;
  if (s.firstNightDone || s.coreLevel > 1) return null;
  const landing = s.hasCore ? null : landingTask(s, total);
  if (landing && landing.step < 3) return landing;
  if (!SPEARS.some((id) => s.count(id) > 0)) {
    return taskOf(s, 3, total, '몸을 지킬 창 만들기', s.night ? '창이 없잖아! C를 눌러 ‘골라 만들기’에서 ‘창’부터 만들어. 그동안 기지 곁을 떠나지 마.' : '서두를 것 없어. 창을 만들 때까지 해는 안 져. C를 눌러 ‘골라 만들기’에서 ‘창’부터 만들어. 재료는 화물 상자에 있던 걸로 충분해.',
      [{ id: ItemId.Twig, count: 2 }, { id: ItemId.Pebble, count: 2 }, { id: ItemId.Fiber, count: 2 }], true);
  }
  if (landing) return { ...landing, step: 4 };
  if (s.night) return taskOf(s, 6, total, '첫 밤은 창으로!', '온다! 마지막 교신 그대로야. 화살표가 가리키는 쪽이야. 창을 들고 놈을 향해 클릭해서 찔러. 기지 곁에서 싸우면 기지도 같이 쏴 줘.');
  const tools = [['곡괭이', PICKAXES], ['벌목 도끼', HATCHETS], ['칼', KNIVES]] as const;
  const got = tools.map(([name, ids]) => ({ name, have: ids.some((id) => s.count(id) > 0) ? 1 : 0, need: 1 }));
  if (got.some((t) => !t.have)) {
    return { step: 5, total, title: '첫 도구 셋 갖추기', how: '곡괭이는 돌, 벌목 도끼는 목재, 칼은 가죽. C를 눌러 ‘골라 만들기’에서 만들어. 재료는 상자랑 창고에 있어.', materials: got, craft: true };
  }
  return taskOf(s, 5, total, '해 지기 전에 재료 모으기', '기지 가까이의 붉은 크리스탈을 캐 둬. 내일 이걸로 기지를 올리면 대포가 열려. 첫 밤은 약하니까 창으로 막을 수 있어.', CORE_UPGRADE_COSTS[2]);
}

export interface GrowthState {
  readonly coreLevel: number;
  readonly turrets: number;
  readonly labs: number;
  readonly flags: ReadonlySet<string>;
  readonly ammoBuilt: boolean;
  readonly ammoLoaded: boolean;
  /** 지금 시대(1~5)와 로켓을 놓았는지. */
  readonly era: number;
  readonly rocketBuilt: boolean;
  /** 도담이 기지에 돌아왔다. 메모가 아니라 곁에서 하는 말이다. */
  readonly dodamHome?: boolean;
  /** 아직 고르지 않은 기지 특화의 수. */
  readonly focusLeft?: number;
  count(id: ItemId): number;
}

/** 첫 밤 뒤로는 도담이 없다. 교신기에 미리 남겨 둔 메모로 읽힌다: 기지를 올려 하나가 열릴 때마다 그것을 짓게 하고, 연구소까지 지으면 맡긴다. */
/** 연구소 뒤로는 시키지 않고, 시대가 바뀔 때 새로 열린 것과 다음 시대 조건만 알려 준다. */
const ERA_WORDS: readonly (readonly [string, string])[] = [
  ['이제부턴 네 마음대로', `급할 것 없이 키워 봐. 제작소 곁에서 C의 ‘골라 만들기’를 열면 네가 고른 재료로 무기·도구·옷을 만들 수 있어. 연구소의 연구를 다 마치고, 낮에 코어에서 대습격을 불러 이기면 2시대가 열려. 막히면 안내서(B)의 ‘열리는 순서’를 봐.`],
  ['2시대가 열렸어', '이제 ‘고급 제작대’를 만들 수 있어. 강화 벽이랑 감시탑이 거기서 나와. ‘전초기지’를 연구하면 먼 곳에 두 번째 기지도 세울 수 있어. 다음 시대 조건은 연구소에 적혀 있어.'],
  ['3시대가 열렸어', '박격포와 방전 코일이 열렸어. 이제 먼 곳에 거대 둥지도 생겨. 여왕이 품은 보스의 심장은 3단계 장비와 로켓에 들어가. 다음 시대로 가려면 고대 칩도 모아 둬.'],
  ['4시대가 열렸어', '고대 칩 하나로 ‘첨단 제작대’를 만들어. 레이저 포탑과 보호막이 거기서 나와. 이제 조립기가 합금판도 만들어.'],
  ['로켓을 만들 때야', '여기까지 올 줄 알고 적어 둬. 첫 개척단이 끝내 타지 못한 배, 이번엔 네가 띄우자. 첨단 제작대 곁에서 C를 눌러 ‘탈출 로켓’을 만들고, 연결기가 닿는 곳에 놓아. 부품 다섯을 조립하면 집에 갈 수 있어.'],
];
export function growthTask(s: GrowthState): StarterTask {
  const say = (title: string, how: string, needs?: readonly { id: ItemId; count: number }[]): StarterTask => taskOf(s, 0, 0, title, how, needs);
  const built = (...ids: string[]): boolean => ids.some((id) => s.flags.has(`build:${id}`));
  if (s.coreLevel <= 1) return say('기지 올리기', `${s.dodamHome ? '' : '이 메모를 읽고 있다면 첫 밤은 넘긴 거네. 역시! '}다음 밤부턴 창만으론 벅차. 재료를 모아 코어를 우클릭하고 ‘올리기’를 눌러. 그러면 대포가 열려.`, CORE_UPGRADE_COSTS[2]);
  if (s.focusLeft) return say('기지 특화 고르기', '기지를 올렸으니 이제 색깔을 정할 차례야. 코어를 우클릭해서 방어·생산·탐험 가운데 하나를 골라. 같은 걸 두 번 고르면 더 깊어져.');
  if (s.turrets === 0) {
    if (!built('workshop')) return say('제작소 짓기', '대포가 열렸어! 만들려면 제작소가 있어야 해. C를 눌러 ‘제작소’를 만들고, 손에 들고 기지 곁 땅을 눌러 놓아.', costs('workshop'));
    return say('첫 대포 세우기', '제작소 곁에서 C를 눌러 ‘대포’를 만들어. 기지 가까이에 놓으면 알아서 쏴.', costs('cannon'));
  }
  if (s.coreLevel === 2) {
    if (!s.ammoBuilt) return say('탄약고 세우기', '제작소에서 탄약고를 만들어 대포와 같은 연결기 그물이 닿는 곳에 둬. 포탑마다 넣을 필요는 없어.', costs('ammo'));
    if (!s.ammoLoaded) return say('포탑 탄약 넣기', '급하면 제작소 곁에서 크리스탈 2개와 돌 1개로 기본탄 20발을 만들어 탄약고에 넣어. 탄약 공장을 이어 두면 기본탄을 천천히 채워 줘.');
    if (!built('wood_wall', 'stone_wall', 'reinforced_wall')) return say('벽으로 막아 주기', '대포가 쏘는 동안 놈들을 붙잡아 둘 벽이 필요해. 제작소에서 ‘나무 벽’의 ‘×10’을 눌러 만들고, 손에 들고 대포 앞을 끌어서 둘러.', costs('wood_wall'));
    return say('기지 한 번 더 올리기', '코어를 한 번 더 올리면 비행형에 강한 화살 포탑이 열려. 철은 회색 암석 지대에 있어. 일반 광맥 옆 채굴기를 연결기로 이으면 기지 자원을 천천히 모아 줘.', CORE_UPGRADE_COSTS[3]);
  }
  if (!built('turret') && s.turrets < 2) return say('화살 포탑 세우기', '화살 포탑이 열렸어! 날아오는 놈은 이게 잡아. 제작소에서 만들어 기지 곁에 세워.', costs('turret'));
  if (!s.labs) return say('연구소 짓기', '더 센 건 연구해야 열려. 제작소에서 ‘연구소’를 만들어 기지 곁에 놓고, 우클릭해서 연구를 골라.', costs('lab'));
  if (s.rocketBuilt) return say('탈출 로켓 완성하기', '로켓은 우클릭해서 부품 조립을 시작해. 부품마다 정해진 지역의 전초기지가 있어야 해.');
  const [title, how] = ERA_WORDS[Math.min(ERA_WORDS.length, Math.max(1, s.era)) - 1]!;
  return say(title, s.dodamHome ? how.replace('여기까지 올 줄 알고 적어 둬. ', '') : how);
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
      : say('첫 습격: 창부터 만들기', '놈들이 신호를 잡았어! C를 눌러 ‘골라 만들기’에서 ‘창’을 만들어. 재료는 화물 상자에 있었어.',
        [[ItemId.Twig, 2], [ItemId.Pebble, 2], [ItemId.Fiber, 2]]);
  }
  if (second) {
    return s.turrets === 0
      ? say('두 번째 습격: 포탑 세우기', s.teamBuild ? '더 온다! 화물 상자의 포탑을 골라 기지 옆에 세우거나, 제작소에서 ‘화살 포탑’을 만들어.' : '더 온다! 화물 상자에서 챙긴 포탑을 골라 기지 옆 땅에 클릭해 세워.')
      : say('두 번째 습격: 포탑 곁에서 버티기', '좋아! 포탑은 알아서 쏴. 새는 놈은 창으로 막아.');
  }
  return null;
}
