/**
 * 배우는 것(docs/GAME_DESIGN.md '스킬 12분류와 듀랑고식 스킬 창'). 스킬 포인트는 플레이어 레벨에서만 나오고
 * 분류 레벨은 배울 자격이다. 고른 것은 연구 시간이 실제 시각으로 지나면 열린다. 이름마다 `nights.books`에 남는다. 수치는 초안이다.
 */
import { MASTERWORK, type ProcessSpec } from '../combat/crafted';
import { modsFor } from '../combat/mods';
import { CAT_IDS, CATS, catXpFor, type CatId } from './skillCats';
import { PLOT } from './farming';
import { ARROW_FX, GUARD_FX, SURVIVAL_FX, BUILD_FX, CRAFT_FX, COMBAT_FX, SKILLS, cookLevelOf, playerLevelOf, type SkillId, type StatId } from './skills';

export const BOOK = { POINTS: 5, QUEUE: 5, FORGET: 5, DAY_MS: 24 * 3600_000 } as const;
/** 강화를 한 단계씩 찍는 값. */
const STEP_COST = [1, 1, 2, 2, 3] as const;
export const ENH_STEPS = STEP_COST.length;
/** 분류 레벨(5, 10 … 60)마다의 연구 시간(분): 해금과 강화. 전의 큰 칸·작은 칸의 값 그대로다. */
const BIG_TIME = [0, 10, 30, 120, 360, 720, 960, 1200, 1440, 1680, 1920, 2160] as const;
const SMALL_TIME = [0, 0, 5, 15, 30, 60, 90, 120, 150, 180, 210, 240] as const;
/** 해금 값. */
export const unlockCost = (level: number): number => (level <= 1 ? 0 : level <= 10 ? 2 : level <= 20 ? 3 : level <= 30 ? 4 : level <= 40 ? 5 : level <= 50 ? 6 : 8);
export const ROWS: readonly number[] = BIG_TIME.map((_, i) => (i + 1) * 5);

const pct = (n: number): number => Math.round(n * 100);

interface Plain { readonly level: number; readonly name: string; readonly desc: string; readonly key?: string }
const u = (level: number, name: string, desc: string): Plain => ({ level, name, desc });
const act = (id: SkillId, desc: string): Plain => ({ level: SKILLS[id].at, name: SKILLS[id].name, key: SKILLS[id].key, desc: `${SKILLS[id].key} 키. ${desc}. 근접 무기를 들고 ${SKILLS[id].cooldown}초마다` });
/** 개조는 해금에 딸려 열린다. */
const withMods = (cat: CatId, x: Plain): Plain => {
  const mods = modsFor(cat, x.level);
  return mods ? { ...x, desc: `${x.desc}. 개조 ‘${mods}’도 열려요` } : x;
};

const TABLE: Record<CatId, readonly Plain[]> = {
  melee: [u(1, '창·둔기', '창과 둔기를 만들고 써요'), u(5, '전투 도끼', '전투 도끼를 만들고 써요'), u(15, '검', '검을 만들고 써요'), act('slam', '둘레의 적을 때려 멀리 밀쳐요'), u(25, '대검', '대검을 만들고 써요'), act('rush', '앞으로 뛰며 지나는 적을 세게 베요'), u(35, '쌍검', '짧고 가장 빠른 쌍검을 만들고 써요'), u(45, '미늘창', '가장 길고 넓게 휩쓰는 미늘창을 만들고 써요'), act('whirl', `걸으면서 ${SKILLS.whirl.seconds}초 동안 돌며 둘레를 계속 베요`), act('star', '뛰어올라 떨어지며 넓은 곳을 내리쳐요. 떠 있는 동안 안 다쳐요')],
  ranged: [u(1, '활', '활과 화살을 만들고 써요'), u(10, '가시 화살', `내 화살에 맞은 적이 ${ARROW_FX.SLOW_SECONDS}초 동안 느려져요`), u(25, '꿰뚫는 화살', '내 화살이 적 하나를 더 꿰뚫어요'), u(40, '연달아 쏘기', `화살 하나를 쏠 때 곁으로 두 발이 더 나가요 (힘 ${pct(ARROW_FX.VOLLEY)}%)`), u(55, '석궁', '화살 하나로 줄지은 적을 꿰뚫는 석궁을 만들고 써요')],
  defense: [u(10, '구르기 자주', `구르기 대기 −${pct(1 - COMBAT_FX.DASH)}%`), u(20, '버티기', '맞아도 밀려나지 않고, 캐던 것이 끊기지 않아요'), u(30, '시선 끌기', '달려드는 적이 멀리서도 나부터 노려요'), act('parry', `맞기 직전에 누르면 ${SKILLS.parry.seconds}초 동안 막고, 막으면 둘레의 적을 되받아쳐요`), u(55, '감싸기', `${GUARD_FX.RADIUS}칸 안 동료가 받을 피해를 대신 받아요 (내 체력이 ${pct(GUARD_FX.MIN_HP)}% 넘을 때)`)],
  survival: [u(5, '날씨 견디기', `날씨에 ${pct(SURVIVAL_FX.WEATHER - 1)}% 더 오래 버텨요`), u(15, '함정 보기', '함정 둘레에 빨간 고리가 보이고, 밟아도 피해 지나가요'), u(25, '먼 지도', `지도가 ${pct(SURVIVAL_FX.SIGHT - 1)}% 더 멀리 밝혀져요`), u(45, '동물 길들이기', '힘 빠진 동물에게 먹이를 주면 한 마리가 따라다니며 도와요'), u(55, '타고 다니기', '길들인 동물을 타고 빨리 다녀요. J 키(터치는 버튼)')],
  gather: [u(1, '나무·돌', '나무와 돌, 풀을 캐요'), u(10, '좋은 광석', '돌·광석에서 좋은 재료가 더 잘 나와요'), u(30, '한 번에 두 배', '직접 캔 것과 사체의 재료가 2배 (보스 부위·가끔 나오는 것 빼고)'), u(40, '흑철 캐기', '지하 2층 검은 굴의 흑철을 캐요'), u(50, '심층 광맥', '지하 3층 얼음 호수의 서리철을 캐요'), u(60, '전설 재료', '행성의 심장의 심장석을 캐요')],
  butcher: [u(1, '가죽', '사체에서 가죽을 발라내요'), u(5, '가죽 더 많이', '사체에서 가죽 +1'), u(15, '발톱·송곳니', '발톱 +1, 송곳니는 꼭 나옴'), u(20, '희귀 재료', '중장갑·공성 대장 사체에서 괴수 핵이 더 잘 나와요'), u(25, '보스 부위 더', '보스 전용 재료 +1'), u(35, '큰 짐승 손질', '바위등·불갈기·굴곰·서리뿔 사체의 재료가 하나씩 더 나와요')],
  farm: [u(1, '텃밭', '텃밭에 곡물과 버섯을 키워요'), u(10, '버섯밭', '버섯만 빨리, 두 배로 거두는 밭을 만들어요'), u(20, '거름', `풀 ${PLOT.RICH_FIBER}개를 들고 밭을 우클릭하면 ${PLOT.RICH_HARVESTS}번 더 많이 거둬요`), u(30, '약초', '밭을 우클릭해 약초를 골라 키워요. 먹으면 상처가 낫고 요리에도 들어가요'), u(45, '큰 텃밭', `텃밭 ${PLOT.BIG_YIELD}칸만큼 거두는 2×2 밭을 만들어요`)],
  smith: [u(1, '돌 도구', '곡괭이·벌목 도끼·칼·삽·렌치를 만들어요'), u(CRAFT_FX.KEEN_AT, '특성 살리기', `만든 무기·도구·옷·화살의 특성이 ${pct(CRAFT_FX.KEEN - 1)}% 더 세요`), u(CRAFT_FX.SLOT_AT, '특성 칸 추가', '골라 만들 때 특성만 얹는 재료를 하나 더 넣어요 (무기·도구·옷)'), u(55, '보스 무기', '보스의 부위로 괴수검을 만들어요. 부위마다 다른 힘이 깃들어요'), u(CRAFT_FX.MASTER_AT, '걸작', `무기·도구·옷을 다 만들면 ${pct(MASTERWORK.CHANCE)}% 확률로 더 세고 오래가는 걸작이 돼요`)],
  process: [u(5, '나무·끈 손질', '나무를 다듬고 끈을 꼬아요'), u(10, '돌 갈기·청동', '돌을 갈고 청동을 녹여요'), u(15, '무두질·강철', '가죽을 무두질하고 강철을 두드려요'), u(45, '흑철 벼리기', '흑철을 석탄과 벼려 더 강한 흑철판을 만들어요')],
  tailor: [u(1, '가죽옷', '가죽옷을 만들어요'), u(10, '배낭', '원정 배낭을 만들어요'), u(15, '갑옷', '갑옷을 만들어요'), u(25, '핵 갑옷', '핵 갑옷을 만들어요'), u(35, '모자·장갑', '모자는 덜 다치고, 장갑은 빨리 캐요'), u(40, '신발', '더 빨리 걸어요'), u(50, '탐험복', '두 날씨를 함께 막는 옷이에요')],
  build: [u(1, '수리', '다친 건물을 고쳐요'), u(BUILD_FX.QUICK, '빠른 수리', `고치는 양 +${pct(BUILD_FX.REPAIR - 1)}%`), u(BUILD_FX.TRAP, '함정 손보기', '가시 피해 2배, 늪은 더 느리게. 놓을 때 저절로, 있던 것은 우클릭'), u(BUILD_FX.STRONG, '튼튼한 건물', `내가 지은 건물 체력 +${pct(BUILD_FX.STURDY - 1)}%`), u(BUILD_FX.SAVE, '재료 덜 듦', `건물을 만들 때 재료 −${pct(1 - BUILD_FX.THRIFT)}%`), u(BUILD_FX.TUNE, '포탑 손보기', `포탑 피해 +${pct(BUILD_FX.TURRET - 1)}%. 놓을 때 저절로, 있던 것은 우클릭`), u(BUILD_FX.FORTIFY, '코어 강화', `코어 창에서 코어 체력 +${pct(BUILD_FX.CORE - 1)}% (한 번)`), u(BUILD_FX.THROWER, '투석 함정', '연결기 없이 가까운 떼에 돌을 던지는 함정을 만들어요'), u(BUILD_FX.STEEL, '강철 벽', '강화 벽보다 두 배 가까이 튼튼한 벽을 만들고, 있던 벽도 바꿔요'), u(BUILD_FX.STEAM, '증기 포탑', '가까운 적을 한꺼번에 밀쳐 내는 포탑을 만들어요'), u(BUILD_FX.OUTPOST, '전초기지 강화', '전초기지 창에서 채굴형과 요새형을 함께 갖춰요'), u(BUILD_FX.SPECIAL, '포탑 특화', '포탑마다 연사·강타·장거리 가운데 하나를 골라요. 포탑을 우클릭'), u(BUILD_FX.GREAT_WALL, '거대 방벽', '네 칸을 한 덩어리로 막는 가장 튼튼한 벽을 만들어요')],
  cook: [u(1, '기본 요리', '빵·스튜를 만들고 고기를 구워요'), u(10, '말린 고기', '고기를 말려요. 요리에 넣으면 효과가 오래가요'), u(20, '도시락', '원정 도시락을 만들어요. 금방 먹고 빨리 걸어요'), u(35, '팀 냄비', '곁의 동료도 함께 먹는 냄비 요리를 만들어요'), u(50, '특식', '여러 효과가 한꺼번에 듣는 가장 좋은 음식을 만들어요')],
};

/** 강화 두 갈래: 한 단계마다의 크기와 설명. 다섯 단계를 다 찍은 값이 기획서의 표다. */
export const ENH: Record<CatId, readonly [EnhSpec, EnhSpec]> = (() => {
  const e = (name: string, each: number, text: (v: number) => string): EnhSpec => ({ name, each, text: (n) => text(Math.round(each * n * 1000) / 1000) });
  const up = (label: string) => (v: number) => `${label} +${pct(v)}%`;
  const down = (label: string) => (v: number) => `${label} −${pct(v)}%`;
  return {
    melee: [e('근접 피해', 0.04, up('근접 무기 피해')), e('기술 대기', 0.04, down('기술 대기'))],
    ranged: [e('원거리 피해', 0.04, up('활·석궁 피해')), e('화살 아낌', 0.05, (v) => `${pct(v)}% 확률로 화살을 안 써요`)],
    defense: [e('체력', 5, (v) => `최대 체력 +${v}`), e('받는 피해', 0.02, down('받는 피해'))],
    survival: [e('기지 밖 이동', 0.02, up('기지 밖에서 이동')), e('날씨 버티기', 0.1, up('날씨에 버티는 시간'))],
    gather: [e('캐는 속도', 0.06, down('캐는 시간')), e('좋은 재료', 0.02, (v) => `좋은 재료 확률 +${pct(v)}%p`)],
    butcher: [e('손질 속도', 0.06, down('사체 채집 시간')), e('하나 더', 0.04, (v) => `${pct(v)}% 확률로 하나 더`)],
    farm: [e('자라는 속도', 0.06, up('내 작물이 자라는 속도')), e('수확', 0.05, up('내 작물의 수확'))],
    smith: [e('내구', 0.08, up('만든 무기·도구의 내구')), e('만드는 시간', 0.06, down('무기·도구 만드는 시간'))],
    process: [e('손질 시간', 0.06, down('손질 시간')), e('재료 아낌', 0.04, down('손질 재료'))],
    tailor: [e('옷 내구', 0.08, up('만든 옷의 내구')), e('옷 효과', 0.03, up('만든 옷의 효과'))],
    build: [e('건물 체력', 0.05, up('내가 지은 건물 체력')), e('짓는 시간', 0.06, down('건물 만드는 시간'))],
    cook: [e('효과 시간', 0.1, up('만든 요리의 효과 시간')), e('효과 세기', 0.05, up('만든 요리의 회복'))],
  };
})();
export interface EnhSpec { readonly name: string; readonly each: number; readonly text: (steps: number) => string }

export interface SkillNode {
  readonly id: string; readonly cat: CatId; readonly kind: 'unlock' | 'a' | 'b'; /** 필요한 분류 레벨이자 창의 줄. */ readonly level: number;
  readonly step: number; readonly cost: number; readonly minutes: number; readonly name: string; readonly desc: string; readonly key?: string; /** 먼저 배워야 하는 칸. */ readonly prev?: string;
}
/** 강화가 놓이는 줄: 첫째는 5·15 …, 둘째는 10·20 …. */
const ENH_ROWS = { a: [5, 15, 25, 35, 45], b: [10, 20, 30, 40, 50] } as const;

export const NODES: readonly SkillNode[] = CAT_IDS.flatMap((cat) => {
  let prev: string | undefined;
  const unlocks = TABLE[cat].map((plain): SkillNode => {
    const x = withMods(cat, plain), id = `${cat}:${x.level}`, row = x.level / 5 - 1;
    const made: SkillNode = { id, cat, kind: 'unlock', level: x.level, step: 0, cost: unlockCost(x.level), minutes: x.level > 1 ? BIG_TIME[row]! : 0, name: x.name, desc: x.desc, ...(x.key ? { key: x.key } : {}), ...(prev && x.level > 1 ? { prev } : {}) };
    if (x.level > 1) prev = id;
    return made;
  });
  const enh = (['a', 'b'] as const).flatMap((kind, side) => ENH_ROWS[kind].map((level, i): SkillNode => ({
    id: `${cat}:${kind}${i + 1}`, cat, kind, level, step: i + 1, cost: STEP_COST[i]!, minutes: SMALL_TIME[level / 5 - 1]!, name: `${ENH[cat][side]!.name} ${i + 1}`, desc: ENH[cat][side]!.text(i + 1), ...(i ? { prev: `${cat}:${kind}${i}` } : {}),
  })));
  return [...unlocks, ...enh];
});
const BY_ID = new Map(NODES.map((x) => [x.id, x]));
export const skillNode = (id: unknown): SkillNode | undefined => (typeof id === 'string' ? BY_ID.get(id) : undefined);
export const nodesOf = (cat: CatId): SkillNode[] => NODES.filter((x) => x.cat === cat);
/** 그 레벨의 해금 이름. */
export const unlockName = (cat: CatId, level: number): string => skillNode(`${cat}:${level}`)?.name ?? '';
/** ‘분류 레벨 ‘이름’’ 꼴. */
export const unlockText = (cat: CatId, level: number): string => `${CATS[cat].name} ‘${unlockName(cat, level)}’`;
/** 손질에 필요한 것을 글로. */
export const processNeed = (p: ProcessSpec): string => `스킬 창에서 ‘${unlockName(p.skill === 'cook' ? 'cook' : 'process', p.level)}’를 배우면`;

export interface BookState {
  learned: string[];
  /** 연구 줄: [칸, 끝나는 실제 시각(ms)]. */
  queue: [string, number][];
  /** 연구 시간 없이 바로 열리는 포인트(옛 저장이 돌려받은 것). */
  gift?: number;
  /** 최근에 지운 시각들. */
  forgot?: number[];
}
export const newBook = (): BookState => ({ learned: [], queue: [] });
/** 아무것도 안 배운 책. 고치지 않는다. */
export const NO_BOOK: BookState = newBook();
export const cloneBook = (b: BookState): BookState => ({ ...b, learned: [...b.learned], queue: b.queue.map(([n, end]) => [n, end]), ...(b.forgot ? { forgot: [...b.forgot] } : {}) });
export const bookKey = (name: string): string => `book:${name}`;

export const isLearned = (b: BookState, id: string): boolean => b.learned.includes(id);
export const isQueued = (b: BookState, id: string): boolean => b.queue.some(([q]) => q === id);
/** 그 해금을 쓸 수 있는가. 레벨 1은 누구나. */
export const knows = (b: BookState, cat: CatId, level: number): boolean => level <= 1 || isLearned(b, `${cat}:${level}`);
export function enhSteps(b: BookState, cat: CatId, side: 0 | 1): number {
  let n = 0;
  while (n < ENH_STEPS && isLearned(b, `${cat}:${side ? 'b' : 'a'}${n + 1}`)) n++;
  return n;
}
export const perkOf = (b: BookState, cat: CatId, side: 0 | 1): number => Math.round(ENH[cat][side]!.each * enhSteps(b, cat, side) * 1000) / 1000;

export const spentOf = (b: BookState): number => [...b.learned, ...b.queue.map(([n]) => n)].reduce((sum, id) => sum + (BY_ID.get(id)?.cost ?? 0), 0);
export const pointsLeft = (b: BookState, playerLevel: number): number => Math.max(0, BOOK.POINTS * playerLevel - spentOf(b));

export type LearnBlock = 'done' | 'level' | 'order' | 'points' | 'full';
const atOnce = (b: BookState, x: SkillNode): boolean => (!x.minutes || (b.gift ?? 0) >= x.cost) && (!x.prev || isLearned(b, x.prev));
export function learnBlock(b: BookState, catLevel: number, playerLevel: number, id: string): LearnBlock | null {
  const x = skillNode(id);
  if (!x || !x.cost || isLearned(b, id) || isQueued(b, id)) return 'done';
  if (catLevel < x.level) return 'level';
  if (x.prev && !isLearned(b, x.prev) && !isQueued(b, x.prev)) return 'order';
  if (x.cost > pointsLeft(b, playerLevel)) return 'points';
  return b.queue.length >= BOOK.QUEUE && !atOnce(b, x) ? 'full' : null;
}

const span = (id: string): number => BY_ID.get(id)!.minutes * 60_000;
/** from번째부터 끝나는 시각을 다시 잇는다. */
function retime(b: BookState, now: number, from: number): void {
  for (let i = from; i < b.queue.length; i++) b.queue[i]![1] = (i ? b.queue[i - 1]![1] : now) + span(b.queue[i]![0]);
}
/** 배운다. 바로 열렸으면 'open', 연구에 들어갔으면 'queue'. */
export function learn(b: BookState, catLevel: number, playerLevel: number, id: string, now: number): 'open' | 'queue' | null {
  if (learnBlock(b, catLevel, playerLevel, id)) return null;
  const x = BY_ID.get(id)!;
  if (atOnce(b, x)) {
    if (b.gift) b.gift = Math.max(0, b.gift - x.cost);
    b.learned.push(id);
    return 'open';
  }
  b.queue.push([id, 0]);
  retime(b, now, b.queue.length - 1);
  return 'queue';
}
/** 연구를 물린다. 그 칸에 기대는 뒤의 연구도 함께 물러난다. */
export function cancelLearn(b: BookState, id: string, now: number): boolean {
  const at = b.queue.findIndex(([q]) => q === id);
  if (at < 0) return false;
  const kept = b.queue.slice(0, at);
  for (const q of b.queue.slice(at + 1)) {
    const prev = BY_ID.get(q[0])!.prev;
    if (!prev || isLearned(b, prev) || kept.some(([k]) => k === prev)) kept.push(q);
  }
  b.queue = kept;
  retime(b, now, at);
  return true;
}
/** 시각이 지난 연구를 열고 연 칸을 돌려준다. */
export function settleBook(b: BookState, now: number): string[] {
  const done: string[] = [];
  // 기기 시계를 뒤로 돌려 남은 시간이 늘어났으면 처음부터 다시 잰다.
  if (b.queue[0] && b.queue[0][1] - now > span(b.queue[0][0])) retime(b, now, 0);
  while (b.queue[0] && b.queue[0][1] <= now) { const [id] = b.queue.shift()!; b.learned.push(id); done.push(id); }
  return done;
}
const recent = (b: BookState, now: number): number[] => (b.forgot ?? []).filter((t) => now - t >= 0 && now - t < BOOK.DAY_MS);
/** 오늘 더 지울 수 있는 수. */
export const forgetLeft = (b: BookState, now: number): number => Math.max(0, BOOK.FORGET - recent(b, now).length);
/** 뒤 칸이 기대고 있으면 그 칸부터 지워야 한다. */
export const leans = (b: BookState, id: string): boolean => [...b.learned, ...b.queue.map(([n]) => n)].some((n) => BY_ID.get(n)?.prev === id);
export function forget(b: BookState, id: string, now: number): boolean {
  if (!isLearned(b, id) || leans(b, id) || !forgetLeft(b, now)) return false;
  b.learned = b.learned.filter((n) => n !== id);
  b.forgot = [...recent(b, now), now];
  return true;
}

// ── 네 스탯과 트리를 쓰던 저장을 12분류로 옮긴다 ──
const FROM_STAT: Record<StatId, readonly CatId[]> = { combat: ['melee', 'ranged', 'defense'], craft: ['smith', 'process', 'tailor'], gather: ['gather', 'butcher'], build: ['build'] };
const FROM_JOB: Record<StatId, CatId> = { combat: 'melee', craft: 'smith', build: 'build', gather: 'gather' };
/** 요리 숙련 1~5단계가 옮겨 가는 레벨. */
const FROM_COOK = [1, 10, 15, 20, 30] as const;

export interface OldBook {
  stats?: Record<string, number>; skills?: Record<string, number>; jobs?: Record<string, CatId | StatId>; levels?: Record<string, number>;
  trees?: Record<string, unknown>; disciplines?: Record<string, number>; books?: Record<string, BookState>; mastery?: Record<string, number>;
}
/** 한 번만 옮긴다. 찍은 것은 모두 돌려주고, 그만큼은 연구 시간 없이 다시 배운다. 옮겼으면 true. */
export function adoptBooks(n: OldBook): boolean {
  if (n.books) return false;
  const xp: Record<string, number> = { ...n.disciplines }, names = new Set<string>();
  const raise = (cat: CatId, name: string, amount: number): void => { if (amount > 0) xp[`${cat}:${name}`] = Math.max(xp[`${cat}:${name}`] ?? 0, amount); };
  const split = (key: string): [string, string] => [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  for (const [key, amount] of Object.entries(n.stats ?? {})) {
    const [stat, name] = split(key);
    names.add(name);
    for (const cat of Object.hasOwn(FROM_STAT, stat) ? FROM_STAT[stat as StatId] : []) raise(cat, name, amount);
  }
  for (const [key, amount] of Object.entries(n.skills ?? {})) {
    const [kind, name] = split(key);
    if (kind !== 'cook') continue;
    names.add(name);
    raise('cook', name, catXpFor(FROM_COOK[cookLevelOf(amount) - 1]!));
  }
  for (const [key, job] of Object.entries(n.jobs ?? {})) {
    names.add(split(key)[1]);
    if (Object.hasOwn(FROM_JOB, job)) n.jobs![key] = FROM_JOB[job as StatId];
  }
  n.disciplines = xp;
  n.books = {};
  for (const name of names) n.books[bookKey(name)] = { ...newBook(), gift: BOOK.POINTS * playerLevelOf(n.levels?.[`level:${name}`] ?? 0) };
  delete n.stats; delete n.trees; delete n.skills; delete n.mastery;
  return true;
}
